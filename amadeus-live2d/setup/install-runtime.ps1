<#
  Installs the shared runtime used by amadeus-live2d and amadeus-live3d.
  Qwen3-TTS is local; model files are stored under models\qwen3-tts.

  Usage:
    .\install-runtime.ps1 -Check
    .\install-runtime.ps1
    .\install-runtime.ps1 -Parts electron,qwen,stt,models
    .\install-runtime.ps1 -Runtime D:\amadeus

  Needs uv (winget install astral-sh.uv). Initial Qwen setup downloads several GB.
#>
param(
  [string]$Runtime = $(if ($env:AMADEUS_RUNTIME) { $env:AMADEUS_RUNTIME } else { 'W:\amadeus-runtime' }),
  [ValidateSet('electron', 'qwen', 'stt', 'models')]
  [string[]]$Parts = @('electron', 'qwen', 'stt', 'models'),
  [switch]$Check
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$ElectronVersion = '44.7.0'
$PythonVersion = '3.12'
$QwenModel = 'Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice'

$Envs = @{
  qwen = @{ Packages = @('qwen-tts', 'soundfile'); Probe = 'import importlib.metadata as m; m.version("torch"); m.version("qwen-tts"); m.version("soundfile")' }
  stt  = @{ Packages = @('faster-whisper==1.2.1', 'numpy'); Probe = 'import faster_whisper' }
}
function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }
function Test-Env($name) {
  $py = Join-Path $Runtime "python\$name\Scripts\python.exe"
  if (-not (Test-Path $py)) { return $false }
  if ($name -eq 'qwen') {
    $site = Join-Path $Runtime 'python\qwen\Lib\site-packages'
    return (Test-Path (Join-Path $site 'torch')) -and (Test-Path (Join-Path $site 'qwen_tts')) -and (Test-Path (Join-Path $site 'soundfile.py'))
  }
  $probe = $Envs[$name].Probe
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { & $py -c $probe 2>&1 | Out-Null; $ok = ($LASTEXITCODE -eq 0) } finally { $ErrorActionPreference = $old }
  return $ok
}
function Install-Electron {
  $exe = Join-Path $Runtime 'electron\electron.exe'
  if (Test-Path $exe) { Say "  [есть] Electron ($exe)" 'Green'; return }
  Say "  [нет] Electron $ElectronVersion" 'Yellow'
  if ($Check) { return }
  $zip = Join-Path $env:TEMP "electron-v$ElectronVersion-win32-x64.zip"
  Invoke-WebRequest "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip" -OutFile $zip -UseBasicParsing
  Expand-Archive $zip (Join-Path $Runtime 'electron') -Force
  Remove-Item $zip -Force
}
function Install-Env($name) {
  $ready = Test-Env $name
  if ($ready -and $name -ne 'qwen') { Say "  [есть] Python-окружение $name" 'Green'; return }
  if ($ready -and $name -eq 'qwen') {
    $existingPy = Join-Path $Runtime 'python\qwen\Scripts\python.exe'
    $cuda = (& $existingPy -c 'import torch; print(torch.cuda.is_available())' 2>$null | Select-Object -Last 1)
    if ([string]$cuda -match 'True') { Say '  [есть] Qwen + CUDA PyTorch' 'Green'; return }
    Say '  [нет] PyTorch видит только процессор; для Qwen устанавливаю CUDA-сборку' 'Yellow'
    if ($Check) { return }
  } else {
    Say "  [нет] Python-окружение $name" 'Yellow'
    if ($Check) { return }
  }
  if (-not (Get-Command uv -ErrorAction SilentlyContinue)) { throw 'Нужен uv: winget install astral-sh.uv (https://docs.astral.sh/uv/)' }
  $dir = Join-Path $Runtime "python\$name"
  $py = Join-Path $dir 'Scripts\python.exe'
  $env:UV_CACHE_DIR = Join-Path $Runtime '.uv-cache'
  if (-not (Test-Path $py)) { & uv venv --python $PythonVersion $dir; if ($LASTEXITCODE) { throw "uv venv $name" } }
  if ($name -eq 'qwen') {
    # CUDA-enabled PyTorch for NVIDIA GPUs; Qwen server uses SDPA and needs no FlashAttention.
    & uv pip install --python $py --reinstall torch --index-url https://download.pytorch.org/whl/cu128
    if ($LASTEXITCODE) { throw 'CUDA PyTorch для Qwen' }
  }
  & uv pip install --python $py @($Envs[$name].Packages)
  if ($LASTEXITCODE) { throw "пакеты для $name" }
  if (-not (Test-Env $name)) { throw "окружение $name не проходит проверку" }
  if ($name -eq 'qwen') {
    $gpu = (& $py -c 'import torch; print(torch.cuda.is_available())' 2>$null | Select-Object -Last 1)
    Say "  CUDA доступна: $gpu" 'Cyan'
    if ([string]$gpu -notmatch 'True') { throw 'PyTorch установлен, но CUDA не видит видеокарту.' }
  }
}
function Install-Models {
  $ready = Join-Path $Runtime 'models\qwen3-tts\customvoice-1.7b.ready'
  if (Test-Path $ready) { Say "  [есть] веса Qwen3-TTS ($QwenModel); проверяю модель в текущем окружении" 'Green' }
  else { Say "  [нет] Qwen3-TTS: потребуется скачать несколько ГБ и загрузить модель для проверки" 'Yellow' }
  if ($Check) { return }
  $py = Join-Path $Runtime 'python\qwen\Scripts\python.exe'
  if (-not (Test-Path $py)) { throw 'Сначала установите окружение Qwen: -Parts qwen' }
  $server = Join-Path $PSScriptRoot '..\companion\tts_qwen_server.py'
  $env:AMADEUS_RUNTIME = $Runtime
  $env:HF_HOME = Join-Path $Runtime 'models\qwen3-tts\cache'
  & $py $server --download --smoke
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $ready)) { throw 'Не удалось скачать или загрузить Qwen3-TTS. Проверьте сеть, свободное место и CUDA.' }
  Say '  Qwen3-TTS скачан и проверен' 'Green'
}

Say "Папка runtime: $Runtime" 'White'
if (-not $Check) { New-Item -ItemType Directory -Force $Runtime | Out-Null }
foreach ($part in $Parts) {
  switch ($part) {
    'electron' { Install-Electron }
    'qwen' { Install-Env 'qwen' }
    'stt' { Install-Env 'stt' }
    'models' { Install-Models }
  }
}
if ($Runtime -ne 'W:\amadeus-runtime' -and -not $env:AMADEUS_RUNTIME) {
  Say "Задайте AMADEUS_RUNTIME=$Runtime и перезапустите DSH." 'Cyan'
}
