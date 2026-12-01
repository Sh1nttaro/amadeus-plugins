param([Parameter(Mandatory=$true)][string]$RequestBase64)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class DesktopUseNative { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow); }'
$request = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($RequestBase64)) | ConvertFrom-Json

function Get-ElementInfo($element) {
  $current = $element.Current
  $rect = $current.BoundingRectangle
  [pscustomobject]@{
    name = $current.Name
    automationId = $current.AutomationId
    controlType = $current.ControlType.ProgrammaticName -replace '^ControlType\.', ''
    className = $current.ClassName
    processId = $current.ProcessId
    isEnabled = $current.IsEnabled
    isOffscreen = $current.IsOffscreen
    bounds = [pscustomobject]@{ x = [int]$rect.X; y = [int]$rect.Y; width = [int]$rect.Width; height = [int]$rect.Height }
  }
}

function Get-ActiveElement {
  $handle = [DesktopUseNative]::GetForegroundWindow()
  if ($handle -eq [IntPtr]::Zero) { return [Windows.Automation.AutomationElement]::RootElement }
  return [Windows.Automation.AutomationElement]::FromHandle($handle)
}

switch ($request.action) {
  'displays' {
    $displays = @([Windows.Forms.Screen]::AllScreens | ForEach-Object {
      [pscustomobject]@{ name = $_.DeviceName; primary = $_.Primary; bounds = [pscustomobject]@{ x = $_.Bounds.X; y = $_.Bounds.Y; width = $_.Bounds.Width; height = $_.Bounds.Height }; workingArea = [pscustomobject]@{ x = $_.WorkingArea.X; y = $_.WorkingArea.Y; width = $_.WorkingArea.Width; height = $_.WorkingArea.Height } }
    })
    $result = [pscustomobject]@{ displays = $displays }
    break
  }
  'snapshot' {
    $root = Get-ActiveElement
    $elements = [Collections.Generic.List[object]]::new()
    $max = [Math]::Max(1, [Math]::Min(1000, [int]$request.maxElements))
    $maxDepth = [Math]::Max(1, [Math]::Min(12, [int]$request.maxDepth))
    $queue = [Collections.Generic.Queue[object]]::new()
    $queue.Enqueue(@($root, 0))
    while ($queue.Count -gt 0 -and $elements.Count -lt $max) {
      $entry = $queue.Dequeue(); $parent = $entry[0]; $depth = [int]$entry[1]
      if ($depth -ge $maxDepth) { continue }
      try { $children = $parent.FindAll([Windows.Automation.TreeScope]::Children, [Windows.Automation.Condition]::TrueCondition) } catch { continue }
      foreach ($child in $children) {
        if ($elements.Count -ge $max) { break }
        try {
          $info = Get-ElementInfo $child
          $elements.Add([pscustomobject]@{ depth = $depth + 1; element = $info })
          if (-not $child.Current.IsOffscreen) { $queue.Enqueue(@($child, $depth + 1)) }
        } catch {}
      }
    }
    $result = [pscustomobject]@{ window = (Get-ElementInfo $root); elements = @($elements); truncated = ($elements.Count -ge $max) }
    break
  }
  'element' {
    $root = Get-ActiveElement
    $all = $root.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
    $matches = @($all | Where-Object {
      try {
        $c = $_.Current
        (($request.automationId -and $c.AutomationId -eq $request.automationId) -or ($request.name -and $c.Name -eq $request.name)) -and $c.IsEnabled -and -not $c.IsOffscreen
      } catch { $false }
    })
    if ($matches.Count -eq 0) { throw 'В активном окне не найден видимый элемент с таким automationId или именем.' }
    if ($matches.Count -gt 1) { throw "Найдено несколько элементов ($($matches.Count)); укажите automationId." }
    $target = $matches[0]
    $action = [string]$request.elementAction
    switch ($action) {
      'info' { $result = Get-ElementInfo $target }
      'invoke' { $target.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); $result = [pscustomobject]@{ ok = $true; action = $action; element = (Get-ElementInfo $target) } }
      'toggle' { $target.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern).Toggle(); $result = [pscustomobject]@{ ok = $true; action = $action; element = (Get-ElementInfo $target) } }
      'select' { $target.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Select(); $result = [pscustomobject]@{ ok = $true; action = $action; element = (Get-ElementInfo $target) } }
      'setValue' {
        $pattern = $target.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)
        if ($pattern.Current.IsReadOnly) { throw 'Поле доступно только для чтения.' }
        $pattern.SetValue([string]$request.value)
        $result = [pscustomobject]@{ ok = $true; action = $action; element = (Get-ElementInfo $target) }
      }
      default { throw 'action должен быть info, invoke, toggle, select или setValue.' }
    }
    break
  }
  'multi' {
    $root = Get-ActiveElement
    $items = @($request.targets)
    if ($items.Count -lt 1 -or $items.Count -gt 20) { throw 'Нужно от 1 до 20 элементов.' }
    $results = [Collections.Generic.List[object]]::new()
    foreach ($item in $items) {
      $all = $root.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
      $matches = @($all | Where-Object {
        try { $c = $_.Current; (($item.automationId -and $c.AutomationId -eq $item.automationId) -or ($item.name -and $c.Name -eq $item.name)) -and $c.IsEnabled -and -not $c.IsOffscreen } catch { $false }
      })
      if ($matches.Count -ne 1) { $results.Add([pscustomobject]@{ ok = $false; selector = $item; error = if ($matches.Count -eq 0) { 'Не найден видимый элемент.' } else { 'Совпадений больше одного; задайте automationId.' } }); continue }
      try {
        $target = $matches[0]
        switch ([string]$item.action) {
          'invoke' { $target.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke() }
          'toggle' { $target.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern).Toggle() }
          'select' { $target.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Select() }
          'setValue' { $pattern = $target.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern); if ($pattern.Current.IsReadOnly) { throw 'Поле доступно только для чтения.' }; $pattern.SetValue([string]$item.value) }
          default { throw 'Действие должно быть invoke, toggle, select или setValue.' }
        }
        $results.Add([pscustomobject]@{ ok = $true; action = $item.action; element = (Get-ElementInfo $target) })
      } catch { $results.Add([pscustomobject]@{ ok = $false; selector = $item; error = $_.Exception.Message }) }
    }
    $result = [pscustomobject]@{ results = @($results); succeeded = @($results | Where-Object ok).Count; failed = @($results | Where-Object { -not $_.ok }).Count }
    break
  }
  'waitFor' {
    $until = [DateTime]::UtcNow.AddMilliseconds([Math]::Max(100, [Math]::Min(30000, [int]$request.timeoutMs)))
    $result = $null
    do {
      $root = Get-ActiveElement
      $all = $root.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
      foreach ($item in $all) {
        try {
          $current = $item.Current
          if (-not $current.IsOffscreen -and (($request.automationId -and $current.AutomationId -eq $request.automationId) -or ($request.name -and $current.Name -eq $request.name))) { $result = [pscustomobject]@{ found = $true; element = (Get-ElementInfo $item) }; break }
        } catch {}
      }
      if ($result) { break }
      Start-Sleep -Milliseconds 250
    } while ([DateTime]::UtcNow -lt $until)
    if (-not $result) { $result = [pscustomobject]@{ found = $false; timeoutMs = [int]$request.timeoutMs } }
    break
  }
  'clipboardRead' {
    $text = [Windows.Forms.Clipboard]::GetText()
    $result = [pscustomobject]@{ text = $text; characters = $text.Length }
    break
  }
  'clipboardWrite' {
    $text = [string]$request.text
    [Windows.Forms.Clipboard]::SetText($text)
    $result = [pscustomobject]@{ ok = $true; characters = $text.Length }
    break
  }
  'shortcut' {
    $keys = [string]$request.keys
    if ($keys.Length -lt 1 -or $keys.Length -gt 100) { throw 'keys должен содержать от 1 до 100 символов.' }
    [Windows.Forms.SendKeys]::SendWait($keys)
    $result = [pscustomobject]@{ ok = $true; keys = $keys }
    break
  }
  'process' {
    switch ([string]$request.processAction) {
      'list' {
        $filter = [string]$request.name
        $items = Get-Process -ErrorAction SilentlyContinue | Where-Object { -not $filter -or $_.ProcessName -like "*$filter*" } | Select-Object -First 200 | ForEach-Object {
          [pscustomobject]@{ id = $_.Id; name = $_.ProcessName; title = $_.MainWindowTitle; responding = $_.Responding }
        }
        $result = [pscustomobject]@{ processes = @($items) }
      }
      'start' {
        $path = [string]$request.path
        if (-not $path) { throw 'Для запуска укажите полный путь к приложению.' }
        $process = [Diagnostics.Process]::Start($path, [string]$request.arguments)
        $result = [pscustomobject]@{ ok = $true; id = $process.Id; name = $process.ProcessName }
      }
      'stop' {
        $id = [int]$request.processId
        if ($id -le 0) { throw 'Укажите корректный processId.' }
        $process = Get-Process -Id $id -ErrorAction Stop
        if ($process.ProcessName -in @('csrss','wininit','winlogon','services','lsass','smss','System','Registry')) { throw 'Отказано: это критический системный процесс.' }
        $closeRequested = $false
        if ($process.MainWindowHandle -ne [IntPtr]::Zero) { $closeRequested = $process.CloseMainWindow() }
        $exited = $process.HasExited
        if (-not $exited -and $closeRequested) { $exited = $process.WaitForExit(3000) }
        $forced = $false
        if (-not $exited -and $request.force -eq $true) { $process.Kill(); $exited = $process.WaitForExit(3000); $forced = $true }
        $result = [pscustomobject]@{ ok = $exited -or $closeRequested; id = $id; name = $process.ProcessName; closeRequested = $closeRequested; exited = $exited; forced = $forced }
      }
      default { throw 'process action должен быть list, start или stop.' }
    }
    break
  }
  'app' {
    switch ([string]$request.appAction) {
      'list' { $result = [pscustomobject]@{ apps = @(Get-StartApps | Select-Object -First 200 | ForEach-Object { [pscustomobject]@{ name = $_.Name; appId = $_.AppID } }) } }
      'launch' {
        $appId = [string]$request.appId
        if ($appId) {
          if ($appId -notmatch '^[\w.\-!]+$') { throw 'Некорректный AppID.' }
          $process = [Diagnostics.Process]::Start('explorer.exe', "shell:AppsFolder\$appId")
        } else {
          $path = [string]$request.path
          if (-not $path) { throw 'Укажите appId из списка приложений или полный путь к исполняемому файлу.' }
          $process = [Diagnostics.Process]::Start($path, [string]$request.arguments)
        }
        $result = [pscustomobject]@{ ok = $true; processId = $process.Id }
      }
      'activate' {
        $needle = [string]$request.query
        if (-not $needle) { throw 'Для активации укажите часть заголовка окна или имени процесса.' }
        $matches = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero -and ($_.MainWindowTitle -like "*$needle*" -or $_.ProcessName -like "*$needle*") })
        if ($matches.Count -ne 1) { throw "Найдено окон: $($matches.Count). Уточните запрос, чтобы осталось одно." }
        [DesktopUseNative]::ShowWindow($matches[0].MainWindowHandle, 9) | Out-Null
        [DesktopUseNative]::SetForegroundWindow($matches[0].MainWindowHandle) | Out-Null
        $result = [pscustomobject]@{ ok = $true; processId = $matches[0].Id; process = $matches[0].ProcessName; title = $matches[0].MainWindowTitle }
      }
      default { throw 'app action должен быть list, launch или activate.' }
    }
    break
  }
  'notify' {
    $title = [string]$request.title
    $message = [string]$request.message
    if (-not $message) { throw 'Текст уведомления не может быть пустым.' }
    $icon = New-Object Windows.Forms.NotifyIcon
    try {
      $icon.Icon = [Drawing.SystemIcons]::Information
      $icon.Visible = $true
      $icon.BalloonTipTitle = $title.Substring(0, [Math]::Min(63, $title.Length))
      $icon.BalloonTipText = $message.Substring(0, [Math]::Min(255, $message.Length))
      $icon.BalloonTipIcon = [Windows.Forms.ToolTipIcon]::Info
      $icon.ShowBalloonTip(5000)
      Start-Sleep -Milliseconds 1200
      $result = [pscustomobject]@{ ok = $true; shown = $true }
    } finally { $icon.Visible = $false; $icon.Dispose() }
    break
  }
  'registry' {
    $path = [string]$request.path
    if ($path -notmatch '^(?i:HKCU|HKLM):\\Software(?:\\|$)') { throw 'Разрешены только ветки HKCU:\Software и HKLM:\Software.' }
    switch ([string]$request.registryAction) {
      'get' {
        if (-not (Test-Path -LiteralPath $path)) { throw 'Раздел реестра не найден.' }
        $key = Get-Item -LiteralPath $path
        if ([string]$request.valueName) {
          $value = $key.GetValue([string]$request.valueName, $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
          if ($null -eq $value) { throw 'Значение не найдено.' }
          $result = [pscustomobject]@{ path = $path; name = [string]$request.valueName; kind = $key.GetValueKind([string]$request.valueName).ToString(); value = $value }
        } else {
          $values = @{}; foreach ($valueName in $key.GetValueNames()) { $values[$valueName] = [pscustomobject]@{ kind = $key.GetValueKind($valueName).ToString(); value = $key.GetValue($valueName, $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) } }
          $result = [pscustomobject]@{ path = $path; subkeys = @($key.GetSubKeyNames()); values = $values }
        }
      }
      'set' {
        $name = [string]$request.valueName
        if (-not $name -or $name.Length -gt 255) { throw 'Укажите имя значения длиной до 255 символов.' }
        $kind = [string]$request.kind
        if ($kind -notin @('String','ExpandString','DWord','QWord')) { throw 'Разрешены типы String, ExpandString, DWord и QWord.' }
        if ($path -match '^HKLM:') { throw 'Запись разрешена только в HKCU:\Software; HKLM доступен только для чтения.' }
        New-Item -Path $path -Force | Out-Null
        $value = [string]$request.value
        if ($kind -eq 'DWord') { $value = [int]$value } elseif ($kind -eq 'QWord') { $value = [long]$value }
        New-ItemProperty -LiteralPath $path -Name $name -PropertyType $kind -Value $value -Force | Out-Null
        $result = [pscustomobject]@{ ok = $true; path = $path; name = $name; kind = $kind; value = $value }
      }
      default { throw 'registry action должен быть get или set.' }
    }
    break
  }
  default { throw 'Неизвестное действие desktop_automation.' }
}
$result | ConvertTo-Json -Depth 8 -Compress
