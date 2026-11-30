import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineTool } from '@deepseek-ai/dsh-tools';

const name = 'amadeus-desktop-use';
const inject = ['tools'];
const root = fileURLToPath(new URL('..', import.meta.url));
const helper = join(root, 'agent_pointer.ps1');
const automationHelper = join(root, 'desktop_automation.ps1');
const port = 43187;
const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh');
const dataDir = join(dshHome, 'amadeus-desktop-use');
const settingsPath = join(dataDir, 'settings.json');
const statePath = join(dataDir, 'state.json');
const cursorPath = join(dataDir, 'cursor.png');
const desktopTools = [
  'desktop_agent_pointer', 'desktop_agent_move', 'desktop_agent_click',
  'desktop_agent_drag', 'desktop_agent_scroll', 'desktop_agent_type', 'desktop_agent_screenshot',
  'desktop_agent_displays', 'desktop_agent_snapshot', 'desktop_agent_element',
  'desktop_agent_wait', 'desktop_agent_shortcut', 'desktop_agent_clipboard', 'desktop_agent_process',
  'desktop_agent_multi', 'desktop_agent_app', 'desktop_agent_notify', 'desktop_agent_registry',
  'desktop_agent_status',
];
const looseOutput = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
};
let child = null;
let starting = null;

function computerUseEnabled() {
  try { return JSON.parse(readFileSync(statePath, 'utf8')).enabled === true; } catch { return false; }
}

function denied() {
  return { ok: false, error: 'Desktop Use выключен. Включите его кнопкой в чате или в настройках DSH → Desktop Use.' };
}

const defaultSettings = Object.freeze({ mode: 'mouse', showInChat: true, cursorSize: 42 });

function normalizeSettings(value = {}) {
  return {
    mode: value.mode === 'stylus' ? 'stylus' : 'mouse',
    showInChat: value.showInChat !== false,
    cursorSize: Math.max(24, Math.min(80, Math.round(Number(value.cursorSize) || defaultSettings.cursorSize))),
  };
}

function desktopSettings() {
  try { return normalizeSettings(JSON.parse(readFileSync(settingsPath, 'utf8'))); }
  catch { return { ...defaultSettings }; }
}

function storeSettings(value) {
  mkdirSync(dataDir, { recursive: true });
  const settings = normalizeSettings(value);
  const temporary = settingsPath + '.tmp';
  writeFileSync(temporary, JSON.stringify(settings, null, 2), 'utf8');
  renameSync(temporary, settingsPath);
  return settings;
}

function storeEnabled(enabled) {
  mkdirSync(dataDir, { recursive: true });
  const temporary = statePath + '.tmp';
  writeFileSync(temporary, JSON.stringify({ enabled: enabled === true, updatedAt: new Date().toISOString() }, null, 2), 'utf8');
  renameSync(temporary, statePath);
  return enabled === true;
}

function sendJson(res, status, body) {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': data.length, 'cache-control': 'no-store' });
  res.end(data);
}

function readJson(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (chunk) => { size += chunk.length; if (size > limit) { reject(new Error('Request body too large.')); req.destroy(); return; } chunks.push(chunk); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (error) { reject(error); } });
    req.on('error', reject);
  });
}

function readRaw(req, limit = 512 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (chunk) => { size += chunk.length; if (size > limit) { reject(new Error('PNG must be 512 KB or smaller.')); req.destroy(); return; } chunks.push(chunk); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function validCursorPng(data) {
  if (!Buffer.isBuffer(data) || data.length < 24 || data.length > 512 * 1024) return false;
  if (!data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return false;
  const width = data.readUInt32BE(16); const height = data.readUInt32BE(20);
  return width > 0 && height > 0 && width <= 128 && height <= 128;
}

async function notifyOverlayStyle() {
  return request('/style', { settings: desktopSettings(), cursorPath: existsSync(cursorPath) ? cursorPath : '' });
}

function registerSettingsRoutes(ctx, onStateChange) {
  ctx.inject(['webServer'], (hostCtx) => {
    const host = hostCtx.webServer;
    if (!host || typeof host.register !== 'function') return;
    const register = ({ path, raw = false, handler }) => host.register({
      kind: 'exact', path,
      handler: async (req, res) => {
        const crossSite = String(req.headers['sec-fetch-site'] || '') === 'cross-site';
        const plainPost = req.method === 'POST' && !raw && !/^application\/json\b/i.test(String(req.headers['content-type'] || ''));
        if (crossSite || plainPost) { req.resume(); sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
        try { await handler(req, res); }
        catch (error) { if (!res.headersSent) sendJson(res, 400, { ok: false, error: String(error?.message || error) }); else res.destroy(); }
      },
    });

    register({ path: '/amadeus-desktop-use/settings', handler: async (req, res) => {
      if (req.method === 'GET') {
        const cursorStat = existsSync(cursorPath) ? (await import('node:fs')).statSync(cursorPath) : null;
        sendJson(res, 200, { ok: true, settings: desktopSettings(), enabled: computerUseEnabled(), hasCustomCursor: Boolean(cursorStat), cursorVersion: cursorStat ? cursorStat.mtimeMs : 0 });
        return;
      }
      if (req.method === 'POST') {
        const body = await readJson(req);
        const wasVisible = desktopSettings().showInChat;
        const settings = storeSettings(body);
        if (wasVisible && !settings.showInChat && computerUseEnabled()) {
          storeEnabled(false);
          try { onStateChange?.(); } catch {}
        }
        await notifyOverlayStyle();
        const cursorStat = existsSync(cursorPath) ? (await import('node:fs')).statSync(cursorPath) : null;
        sendJson(res, 200, { ok: true, settings, enabled: computerUseEnabled(), hasCustomCursor: Boolean(cursorStat), cursorVersion: cursorStat ? cursorStat.mtimeMs : 0 });
        return;
      }
      res.writeHead(405, { allow: 'GET, POST' }); res.end();
    } });

    register({ path: '/amadeus-desktop-use/state', handler: async (req, res) => {
      if (req.method === 'GET') {
        sendJson(res, 200, { ok: true, enabled: computerUseEnabled(), showInChat: desktopSettings().showInChat, mode: desktopSettings().mode });
        return;
      }
      if (req.method === 'POST') {
        const body = await readJson(req);
        if (typeof body.enabled !== 'boolean') { sendJson(res, 400, { ok: false, error: 'enabled должен быть boolean.' }); return; }
        const enabled = storeEnabled(body.enabled);
        try { onStateChange?.(); } catch {}
        sendJson(res, 200, { ok: true, enabled, showInChat: desktopSettings().showInChat, mode: desktopSettings().mode });
        return;
      }
      res.writeHead(405, { allow: 'GET, POST' }); res.end();
    } });

    register({ path: '/amadeus-desktop-use/cursor-upload', raw: true, handler: async (req, res) => {
      if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
      if (!/^image\/png\b/i.test(String(req.headers['content-type'] || ''))) { req.resume(); sendJson(res, 415, { ok: false, error: 'Загрузите PNG-файл.' }); return; }
      const image = await readRaw(req);
      if (!validCursorPng(image)) { sendJson(res, 400, { ok: false, error: 'Нужен прозрачный PNG размером до 128 × 128 px и 512 КБ.' }); return; }
      mkdirSync(dataDir, { recursive: true });
      const temporary = cursorPath + '.tmp';
      writeFileSync(temporary, image);
      renameSync(temporary, cursorPath);
      await notifyOverlayStyle();
      sendJson(res, 200, { ok: true, cursorVersion: Date.now() });
    } });

    register({ path: '/amadeus-desktop-use/cursor-remove', handler: async (req, res) => {
      if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
      await readJson(req);
      try { rmSync(cursorPath, { force: true }); } catch {}
      await notifyOverlayStyle();
      sendJson(res, 200, { ok: true });
    } });

    register({ path: '/amadeus-desktop-use/cursor', handler: (req, res) => {
      if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }); res.end(); return; }
      if (!existsSync(cursorPath)) { res.writeHead(404); res.end(); return; }
      const image = readFileSync(cursorPath);
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': image.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(image);
    } });
  });
}

function registerToolGate(ctx) {
  const live = new Set();
  const applied = new WeakMap();
  let applying = false;
  function release(agent) {
    try {
      const entry = applied.get(agent);
      if (typeof entry === 'function') entry();
      else entry?.dispose?.();
    } catch {}
    applied.delete(agent);
  }
  function applyAgent(agent) {
    if (applying || !agent || typeof agent !== 'object') return;
    const scoped = agent?.ctx?.get?.('tools') ?? agent?.ctx?.tools;
    if (typeof scoped?.restrict !== 'function') return;
    live.add(agent);
    applying = true;
    try {
      const previous = applied.get(agent);
      if (computerUseEnabled()) { if (previous) release(agent); return; }
      if (previous) return;
      applied.set(agent, scoped.restrict({ deny: desktopTools }));
    } catch (error) {
      ctx.logger?.warn?.(`[amadeus-desktop-use] could not gate desktop tools: ${String(error)}`);
    } finally { applying = false; }
  }
  function reapply() { for (const agent of live) applyAgent(agent); }
  try {
    ctx.on('agent/created', ({ agent }) => applyAgent(agent));
    ctx.on('agent/disposed', ({ agent }) => { release(agent); live.delete(agent); });
    ctx.on('agent/pre-step', async (payload, next) => {
      applyAgent(payload?.agent);
      return typeof next === 'function' ? next() : undefined;
    });
    ctx.on('tools/change', reapply);
  } catch (error) {
    ctx.logger?.warn?.(`[amadeus-desktop-use] could not install desktop tool gate: ${String(error)}`);
  }
  return reapply;
}

async function request(path, data = {}) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(2500),
    });
    return await response.json();
  } catch {
    return { ok: false, error: 'Оверлей указателя не запущен. Проверьте запуск встроенного Windows overlay.' };
  }
}

async function ensureOverlay(ctx) {
  if (starting) return starting;
  starting = (async () => {
    const alive = await request('/health');
    if (alive.ok) return true;
    const powershell = process.env.SystemRoot ? join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'powershell.exe';
    if (!existsSync(helper)) { ctx.logger?.warn?.(`[amadeus-desktop-use] overlay helper was not found: ${helper}`); return false; }
    child = spawn(powershell, ['-NoProfile', '-NonInteractive', '-STA', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', helper], { windowsHide: true, stdio: 'ignore' });
    child.once('exit', () => { child = null; starting = null; });
    for (let attempt = 0; attempt < 24; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 125));
      if ((await request('/health')).ok) { await notifyOverlayStyle(); return true; }
      if (!child) return false;
    }
    return false;
  })();
  try { return await starting; } finally { if (!child) starting = null; }
}

function runPowerShell(script) {
  return new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    ps.stdout.setEncoding('utf8').on('data', (chunk) => { out += chunk; });
    ps.stderr.setEncoding('utf8').on('data', (chunk) => { err += chunk; });
    ps.once('error', reject);
    ps.once('close', (code) => code === 0 ? resolve(out.trim()) : reject(new Error(err.trim() || `PowerShell exited ${code}`)));
  });
}

function addType(source) {
  const b64 = Buffer.from(source, 'utf8').toString('base64');
  return `Add-Type -TypeDefinition ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')))`;
}

const mouseType = `using System; using System.Runtime.InteropServices; public static class AgentMouse { [DllImport("user32.dll")] public static extern bool SetCursorPos(int X,int Y); [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint dx,uint dy,uint d,UIntPtr e); }`;
const moveType = `using System; using System.Runtime.InteropServices; public static class AgentMove { [DllImport("user32.dll")] public static extern bool SetCursorPos(int X,int Y); }`;
const penType = `using System; using System.Runtime.InteropServices; [StructLayout(LayoutKind.Sequential)] public struct AgentPoint { public int X; public int Y; } [StructLayout(LayoutKind.Sequential)] public struct AgentPointerInfo { public uint pointerType; public uint pointerId; public uint frameId; public uint pointerFlags; public IntPtr sourceDevice; public IntPtr hwndTarget; public AgentPoint ptPixelLocation; public AgentPoint ptHimetricLocation; public AgentPoint ptPixelLocationRaw; public AgentPoint ptHimetricLocationRaw; public uint dwTime; public uint historyCount; public int inputData; public uint dwKeyStates; public ulong PerformanceCount; } [StructLayout(LayoutKind.Sequential)] public struct AgentPenInfo { public AgentPointerInfo pointerInfo; public uint penFlags; public uint penMask; public uint pressure; public uint rotation; public int tiltX; public int tiltY; } [StructLayout(LayoutKind.Explicit)] public struct AgentPointerUnion { [FieldOffset(0)] public AgentPointerInfo pointerInfo; [FieldOffset(0)] public AgentPenInfo penInfo; } [StructLayout(LayoutKind.Sequential)] public struct AgentPointerTypeInfo { public uint type; public AgentPointerUnion data; } public static class AgentPen { [DllImport("user32.dll", SetLastError=true)] public static extern IntPtr CreateSyntheticPointerDevice(uint type,uint maxCount,uint feedback); [DllImport("user32.dll", SetLastError=true)] public static extern bool InjectSyntheticPointerInput(IntPtr device, ref AgentPointerTypeInfo input, uint count); [DllImport("user32.dll", SetLastError=true)] public static extern bool DestroySyntheticPointerDevice(IntPtr device); static void Emit(IntPtr device,int x,int y,uint flags) { AgentPointerTypeInfo value=new AgentPointerTypeInfo(); value.type=3; value.data.penInfo.pointerInfo.pointerType=3; value.data.penInfo.pointerId=1; value.data.penInfo.pointerFlags=flags; value.data.penInfo.pointerInfo.ptPixelLocation.X=x; value.data.penInfo.pointerInfo.ptPixelLocation.Y=y; value.data.penInfo.pointerInfo.ptPixelLocationRaw.X=x; value.data.penInfo.pointerInfo.ptPixelLocationRaw.Y=y; value.data.penInfo.pressure=(flags & 4)!=0 ? 512u : 0u; value.data.penInfo.penMask=1; if(!InjectSyntheticPointerInput(device,ref value,1)) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()); } static IntPtr Start() { IntPtr d=CreateSyntheticPointerDevice(3,1,1); if(d==IntPtr.Zero) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()); return d; } public static void Move(int x,int y) { IntPtr d=Start(); try { Emit(d,x,y,0x20002); } finally { DestroySyntheticPointerDevice(d); } } public static void Tap(int x,int y) { IntPtr d=Start(); try { Emit(d,x,y,0x10006); System.Threading.Thread.Sleep(70); Emit(d,x,y,0x40002); } finally { DestroySyntheticPointerDevice(d); } } public static void Drag(int x,int y,int x2,int y2) { IntPtr d=Start(); try { Emit(d,x,y,0x10006); for(int i=1;i<=20;i++){ int px=x+(x2-x)*i/20; int py=y+(y2-y)*i/20; Emit(d,px,py,0x20006); System.Threading.Thread.Sleep(20); } Emit(d,x2,y2,0x40002); } finally { DestroySyntheticPointerDevice(d); } } }`;
const keyboardType = `using System; using System.Runtime.InteropServices; [StructLayout(LayoutKind.Sequential)] public struct AgentKey { public ushort vk; public ushort scan; public uint flags; public uint time; public UIntPtr extra; } [StructLayout(LayoutKind.Explicit)] public struct AgentInputUnion { [FieldOffset(0)] public AgentKey key; } [StructLayout(LayoutKind.Sequential)] public struct AgentInput { public uint type; public AgentInputUnion data; } public static class AgentKeyboard { [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint n, AgentInput[] inputs, int size); }`;

async function automation(action, options = {}) {
  if (!existsSync(automationHelper)) throw new Error('Не найден системный helper desktop_automation.ps1.');
  const request = Buffer.from(JSON.stringify({ action, ...options }), 'utf8').toString('base64');
  const powershell = process.env.SystemRoot ? join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'powershell.exe';
  const ps = spawn(powershell, ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', automationHelper, '-RequestBase64', request], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; let err = '';
  ps.stdout.setEncoding('utf8').on('data', (chunk) => { out += chunk; });
  ps.stderr.setEncoding('utf8').on('data', (chunk) => { err += chunk; });
  await new Promise((resolve, reject) => { ps.once('error', reject); ps.once('close', (code) => code === 0 ? resolve() : reject(new Error(err.trim() || `PowerShell exited ${code}`))); });
  try { return JSON.parse(out.trim()); }
  catch { throw new Error('Windows automation вернул некорректный ответ.'); }
}

function penScript(action, x, y) {
  const method = action === 'tap' ? `Tap(${x},${y})` : `Move(${x},${y})`;
  return `$ErrorActionPreference='Stop'; ${addType(penType)}; [AgentPen]::${method};`;
}

async function moveInput(x, y) {
  if (desktopSettings().mode === 'stylus') await runPowerShell(penScript('move', x, y));
  else await runPowerShell(`${addType(moveType)}; [AgentMove]::SetCursorPos(${x},${y}) | Out-Null`);
}

async function clickInput(x, y, button = 'left', double = false) {
  if (desktopSettings().mode === 'stylus') {
    if (button !== 'left') throw new Error('В режиме стилуса поддерживается только касание пером (левая кнопка).');
    const click = penScript('tap', x, y);
    await runPowerShell(click);
    if (double) { await new Promise((resolve) => setTimeout(resolve, 120)); await runPowerShell(click); }
    return;
  }
  const script = `$ErrorActionPreference='Stop'; ${addType(mouseType)}; [AgentMouse]::SetCursorPos(${x},${y}) | Out-Null; Start-Sleep -Milliseconds 80; $f=@{left=0x0002;right=0x0008;middle=0x0020}['${button}']; $u=@{left=0x0004;right=0x0010;middle=0x0040}['${button}']; [AgentMouse]::mouse_event($f,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [AgentMouse]::mouse_event($u,0,0,0,[UIntPtr]::Zero);`;
  await runPowerShell(script);
  if (double) { await new Promise((resolve) => setTimeout(resolve, 120)); await runPowerShell(script); }
}

async function animateAgentPointer(x, y, endX, endY, label = 'Перетаскиваю') {
  for (let step = 1; step <= 20; step += 1) {
    await request('/pointer', {
      action: 'move',
      x: Math.round(x + (endX - x) * step / 20),
      y: Math.round(y + (endY - y) * step / 20),
      label,
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const int = (value, label) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < -32768 || n > 32767) throw new Error(`${label} must be an integer in screen coordinates.`);
  return n;
};

function pointerLabel(value, fallback) {
  const label = String(value ?? '').trim();
  if (!label) return fallback;
  const limit = 190;
  return label.length <= limit ? label : `${label.slice(0, limit)}… (+${label.length - limit} знаков)`;
}

function typedTextLabel(text, context = '', completed = false) {
  const prefix = completed ? 'Введено' : 'Ввожу';
  const target = String(context || '').trim();
  const heading = target ? `${prefix} ${target}: ` : `${prefix}: `;
  const visibleLength = Math.max(32, 190 - heading.length);
  const visibleText = text.slice(0, visibleLength);
  const rest = text.length > visibleLength ? `… (+ещё ${text.length - visibleLength} символов)` : '';
  return `${heading}${visibleText}${rest}`;
}

function shortcutLabel(keys, context = '') {
  const target = String(context || '').trim();
  const readableKeys = String(keys)
    .replace(/\^/g, 'Ctrl+')
    .replace(/%/g, 'Alt+')
    .replace(/\+/g, 'Shift+');
  return target ? `${target}: ${readableKeys}` : `Нажимаю ${readableKeys}`;
}

function apply(ctx) {
  const refreshToolGate = registerToolGate(ctx);
  registerSettingsRoutes(ctx, refreshToolGate);
  ctx.tools.register(defineTool({
    name: 'desktop_agent_displays',
    description: 'List connected displays with primary-display status, desktop coordinates, size, and working area. Coordinates include negative origins for displays arranged left or above the primary display.',
    parameters: {}, output: looseOutput,
    async execute() {
      if (!computerUseEnabled()) return denied();
      try { return { ok: true, ...(await automation('displays')) }; }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_snapshot',
    description: 'Read the Windows UI Automation tree for the foreground window. Returns visible element names, automation IDs, control types, and screen bounds so the agent can target controls semantically instead of guessing coordinates.',
    parameters: {
      maxDepth: { type: 'integer', description: 'Maximum tree depth from 1 to 12; defaults to 6.' },
      maxElements: { type: 'integer', description: 'Maximum elements from 1 to 1000; defaults to 300.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      try {
        const maxDepth = Math.max(1, Math.min(12, int(args.maxDepth ?? 6, 'maxDepth')));
        const maxElements = Math.max(1, Math.min(1000, int(args.maxElements ?? 300, 'maxElements')));
        return { ok: true, ...(await automation('snapshot', { maxDepth, maxElements })) };
      } catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_element',
    description: 'Inspect or operate one visible control in the foreground window by exact automationId or exact accessible name. The Miku pointer shows the action and target. Actions: info, invoke, toggle, select, setValue. Prefer automationId when names are duplicated. This uses Windows UI Automation patterns and does not click arbitrary coordinates.',
    parameters: {
      action: { type: 'string', description: 'info, invoke, toggle, select, or setValue.' },
      automationId: { type: 'string', description: 'Exact UI Automation ID from desktop_agent_snapshot.' },
      name: { type: 'string', description: 'Exact accessible name from desktop_agent_snapshot.' },
      value: { type: 'string', description: 'Value to set when action is setValue.' },
      label: { type: 'string', description: 'Optional short purpose shown by the pointer.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const action = String(args.action || '');
      if (!['info', 'invoke', 'toggle', 'select', 'setValue'].includes(action)) return { ok: false, error: 'action должен быть info, invoke, toggle, select или setValue.' };
      const automationId = String(args.automationId || '').slice(0, 256);
      const name = String(args.name || '').slice(0, 512);
      if (!automationId && !name) return { ok: false, error: 'Укажите automationId или name из desktop_agent_snapshot.' };
      const value = String(args.value ?? '').slice(0, 12000);
      const target = name || automationId;
      const verbs = { info: 'Проверяю', invoke: 'Нажимаю', toggle: 'Переключаю', select: 'Выбираю', setValue: 'Устанавливаю значение в' };
      const intent = action === 'setValue'
        ? typedTextLabel(value, `в поле ${target}`)
        : pointerLabel(args.label, `${verbs[action]}: ${target}`);
      try {
        const info = await automation('element', { elementAction: 'info', automationId, name });
        const bounds = info?.bounds || {};
        const x = Math.round(Number(bounds.x || 0) + Math.max(0, Number(bounds.width || 0)) / 2);
        const y = Math.round(Number(bounds.y || 0) + Math.max(0, Number(bounds.height || 0)) / 2);
        if (!(await ensureOverlay(ctx))) return { ok: false, error: 'Не удалось запустить overlay указателя.' };
        await request('/pointer', { action: 'move', x, y, label: intent });
        const result = action === 'info' ? info : await automation('element', { elementAction: action, automationId, name, value });
        const completed = action === 'setValue' ? typedTextLabel(value, `в поле ${target}`, true) : `${action === 'info' ? 'Проверено' : action === 'invoke' ? 'Выполнено' : action === 'toggle' ? 'Переключено' : 'Выбрано'}: ${target}`;
        await request('/pointer', { action: 'show', label: pointerLabel(completed, 'Готово') });
        return { ok: true, result };
      }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_wait',
    description: 'Wait for a short duration or until a visible UI Automation element appears in the foreground window. Maximum wait is 30 seconds.',
    parameters: {
      seconds: { type: 'number', description: 'Wait duration from 0 to 30 seconds. Use alone for a simple delay.' },
      automationId: { type: 'string', description: 'Exact element ID to wait for; use desktop_agent_snapshot to discover it.' },
      name: { type: 'string', description: 'Exact accessible element name to wait for.' },
      timeoutMs: { type: 'integer', description: 'Maximum time to wait for an element; defaults to 10000.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const automationId = String(args.automationId || '').slice(0, 256);
      const name = String(args.name || '').slice(0, 512);
      try {
        if (automationId || name) {
          const timeoutMs = Math.max(100, Math.min(30000, int(args.timeoutMs ?? 10000, 'timeoutMs')));
          return { ok: true, ...(await automation('waitFor', { automationId, name, timeoutMs })) };
        }
        const seconds = Math.max(0, Math.min(30, Number(args.seconds ?? 1)));
        if (!Number.isFinite(seconds)) return { ok: false, error: 'seconds должен быть числом.' };
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
        return { ok: true, waitedSeconds: seconds };
      } catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_shortcut',
    description: 'Send a Windows keyboard shortcut or key sequence to the foreground application using SendKeys syntax: ^ for Ctrl, + for Shift, % for Alt, {ENTER}, {TAB}, {ESC}, {F5}, etc. Example: ^l focuses the browser address bar.',
    parameters: {
      keys: { type: 'string', description: 'Windows Forms SendKeys sequence, up to 100 characters.' },
      label: { type: 'string', description: 'Optional plain-language intent shown next to the pointer.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const keys = String(args.keys || '').slice(0, 100);
      if (!keys) return { ok: false, error: 'Укажите keys.' };
      const intent = pointerLabel(args.label, shortcutLabel(keys));
      if (!(await ensureOverlay(ctx))) return { ok: false, error: 'Не удалось запустить overlay указателя.' };
      await request('/pointer', { action: 'show', label: intent });
      try {
        const result = await automation('shortcut', { keys });
        await request('/pointer', { action: 'show', label: `Выполнено: ${intent}` });
        return { ok: true, ...result };
      }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_clipboard',
    description: 'Read or write plain text in the Windows clipboard. Clipboard access is shared with the active desktop session.',
    parameters: {
      action: { type: 'string', description: 'read or write.' },
      text: { type: 'string', description: 'Text to place on the clipboard for write; maximum 50000 characters.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const action = String(args.action || '');
      if (action === 'read') {
        try { return { ok: true, ...(await automation('clipboardRead')) }; }
        catch (error) { return { ok: false, error: String(error?.message || error) }; }
      }
      if (action === 'write') {
        const text = String(args.text ?? '').slice(0, 50000);
        try { return { ok: true, ...(await automation('clipboardWrite', { text })) }; }
        catch (error) { return { ok: false, error: String(error?.message || error) }; }
      }
      return { ok: false, error: 'action должен быть read или write.' };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_process',
    description: 'List desktop processes, start an application by executable path, or request an application to close by process ID. Force termination is an explicit opt-in and critical Windows system processes are blocked.',
    parameters: {
      action: { type: 'string', description: 'list, start, or stop.' },
      name: { type: 'string', description: 'Optional substring filter for list.' },
      path: { type: 'string', description: 'Full executable path for start.' },
      arguments: { type: 'string', description: 'Optional command-line arguments for start.' },
      processId: { type: 'integer', description: 'Exact process ID for stop.' },
      force: { type: 'boolean', description: 'If true, terminate the process only when it has no window or refuses a normal close request.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const action = String(args.action || '');
      if (!['list', 'start', 'stop'].includes(action)) return { ok: false, error: 'action должен быть list, start или stop.' };
      if (action === 'start' && !String(args.path || '')) return { ok: false, error: 'Для запуска укажите полный path к приложению.' };
      if (action === 'stop' && !Number.isInteger(Number(args.processId))) return { ok: false, error: 'Для остановки укажите целочисленный processId.' };
      try {
        const result = await automation('process', {
          processAction: action,
          name: String(args.name || '').slice(0, 128),
          path: String(args.path || '').slice(0, 2048),
          arguments: String(args.arguments || '').slice(0, 4096),
          processId: Number(args.processId) || 0,
          force: args.force === true,
        });
        return { ok: true, ...result };
      } catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_multi',
    description: 'Apply up to 20 UI Automation operations in sequence to controls in the foreground window. Supply operationsJson as a JSON array of {action, automationId or name, value?}; actions are invoke, toggle, select, and setValue. Results report per-operation successes and failures.',
    parameters: { operationsJson: { type: 'string', description: 'JSON array with 1–20 operation objects; each needs action and an exact automationId or accessible name.' } }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      let targets;
      try { targets = JSON.parse(String(args.operationsJson || '')); } catch { return { ok: false, error: 'operationsJson должен быть корректным JSON-массивом.' }; }
      if (!Array.isArray(targets) || targets.length < 1 || targets.length > 20) return { ok: false, error: 'Нужно от 1 до 20 операций.' };
      const allowed = new Set(['invoke', 'toggle', 'select', 'setValue']);
      const normalized = targets.map((target) => ({
        action: String(target?.action || ''),
        automationId: String(target?.automationId || '').slice(0, 256),
        name: String(target?.name || '').slice(0, 512),
        value: String(target?.value ?? '').slice(0, 12000),
      }));
      if (normalized.some((target) => !allowed.has(target.action) || (!target.automationId && !target.name))) return { ok: false, error: 'У каждой операции должно быть разрешённое action и automationId или name.' };
      try { return { ok: true, ...(await automation('multi', { targets: normalized })) }; }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_app',
    description: 'List installed Windows apps, launch one by AppID or executable path, or bring one matching foreground window to the front. Activation requires exactly one matching window.',
    parameters: {
      action: { type: 'string', description: 'list, launch, or activate.' },
      appId: { type: 'string', description: 'AppID from list; used by launch.' },
      path: { type: 'string', description: 'Executable path for launch when appId is not used.' },
      arguments: { type: 'string', description: 'Optional arguments for executable launch.' },
      query: { type: 'string', description: 'Unique window-title or process-name substring for activate.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const action = String(args.action || '');
      if (!['list', 'launch', 'activate'].includes(action)) return { ok: false, error: 'action должен быть list, launch или activate.' };
      try { return { ok: true, ...(await automation('app', {
        appAction: action,
        appId: String(args.appId || '').slice(0, 256),
        path: String(args.path || '').slice(0, 2048),
        arguments: String(args.arguments || '').slice(0, 4096),
        query: String(args.query || '').slice(0, 256),
      })) }; }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_notify',
    description: 'Show a short Windows desktop notification with a title and message.',
    parameters: {
      title: { type: 'string', description: 'Notification title, up to 63 characters.' },
      message: { type: 'string', description: 'Notification text, up to 255 characters.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const message = String(args.message || '').slice(0, 255);
      if (!message) return { ok: false, error: 'Укажите message.' };
      try { return { ok: true, ...(await automation('notify', { title: String(args.title || 'Desktop Use').slice(0, 63), message })) }; }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_registry',
    description: 'Read registry keys and values under HKCU/HKLM Software, or set a value under HKCU Software. HKLM is read-only and registry deletion is not exposed.',
    parameters: {
      action: { type: 'string', description: 'get or set.' },
      path: { type: 'string', description: 'Registry path beginning HKCU:\\Software or HKLM:\\Software.' },
      valueName: { type: 'string', description: 'Value name; omit for get to list values and subkeys.' },
      kind: { type: 'string', description: 'String, ExpandString, DWord, or QWord for set.' },
      value: { type: 'string', description: 'Value to write for set.' },
    }, output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const action = String(args.action || '');
      const path = String(args.path || '').slice(0, 1024);
      if (!['get', 'set'].includes(action)) return { ok: false, error: 'action должен быть get или set.' };
      if (!/^(HKCU|HKLM):\\Software(?:\\|$)/i.test(path)) return { ok: false, error: 'Разрешены только ветки HKCU:\\Software и HKLM:\\Software.' };
      if (action === 'set' && /^HKLM:/i.test(path)) return { ok: false, error: 'HKLM доступен только для чтения.' };
      const kind = ['String', 'ExpandString', 'DWord', 'QWord'].includes(args.kind) ? args.kind : 'String';
      try { return { ok: true, ...(await automation('registry', { registryAction: action, path, valueName: String(args.valueName || '').slice(0, 255), kind, value: String(args.value ?? '').slice(0, 12000) })) }; }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_status',
    description: 'Report whether Desktop Use is enabled, the input mode, overlay health, and active display geometry.',
    parameters: {}, output: looseOutput,
    async execute() {
      if (!computerUseEnabled()) return denied();
      try {
        const overlay = await request('/health');
        const displayInfo = await automation('displays');
        return { ok: true, enabled: true, mode: desktopSettings().mode, overlayRunning: overlay.ok === true, displays: displayInfo.displays };
      } catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_pointer',
    description: 'Show and move the separate visible agent pointer overlay, or hide it. Coordinates are desktop pixels from the top-left of the primary display.',
    parameters: {
      action: { type: 'string', description: 'show, move, or hide.' },
      x: { type: 'integer', description: 'Horizontal desktop coordinate; required for move.' },
      y: { type: 'integer', description: 'Vertical desktop coordinate; required for move.' },
      label: { type: 'string', description: 'Short action or target shown next to the pointer.' },
    },
    output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      if (!(await ensureOverlay(ctx))) return { ok: false, error: 'Не удалось запустить overlay указателя.' };
      const body = { action: args.action, label: args.action === 'hide' ? undefined : pointerLabel(args.label, args.action === 'show' ? 'Готов к следующему действию' : 'Навожу указатель') };
      if (!['show', 'move', 'hide'].includes(body.action)) return { ok: false, error: 'action должен быть show, move или hide.' };
      if (args.action === 'move') { body.x = int(args.x, 'x'); body.y = int(args.y, 'y'); }
      return request('/pointer', body);
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_click',
    description: 'Click at desktop coordinates using the selected input mode (Windows mouse or synthetic Windows Pen). The visible Miku pointer shows the action and target.',
    parameters: {
      x: { type: 'integer', description: 'Horizontal desktop pixel coordinate.' },
      y: { type: 'integer', description: 'Vertical desktop pixel coordinate.' },
      button: { type: 'string', description: 'left, right, or middle; defaults to left.' },
      double: { type: 'boolean', description: 'Double-click when true.' },
      label: { type: 'string', description: 'Optional action or target shown beside the pointer.' },
    },
    output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const x = int(args.x, 'x'); const y = int(args.y, 'y');
      const button = ['left', 'right', 'middle'].includes(args.button) ? args.button : 'left';
      const intent = pointerLabel(args.label, Boolean(args.double) ? 'Дважды нажимаю' : button === 'right' ? 'Открываю контекстное меню' : button === 'middle' ? 'Нажимаю среднюю кнопку' : 'Нажимаю');
      if (!(await ensureOverlay(ctx))) return { ok: false, error: 'Не удалось запустить overlay указателя.' };
      await request('/pointer', { action: 'move', x, y, label: intent });
      try { await clickInput(x, y, button, Boolean(args.double)); }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
      await request('/pointer', { action: 'show', label: `Готово: ${intent}` });
      return { ok: true, x, y, button, double: Boolean(args.double), mode: desktopSettings().mode };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_move',
    description: 'Move the selected Windows mouse or synthetic Pen input and show the target beside the Miku pointer.',
    parameters: { x: { type: 'integer' }, y: { type: 'integer' }, label: { type: 'string', description: 'Optional target shown beside the pointer.' } },
    output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const x = int(args.x, 'x'); const y = int(args.y, 'y');
      const intent = pointerLabel(args.label, 'Навожу указатель');
      if (!(await ensureOverlay(ctx))) return { ok: false, error: 'Не удалось запустить overlay указателя.' };
      await request('/pointer', { action: 'move', x, y, label: intent });
      await moveInput(x, y);
      await request('/pointer', { action: 'show', label: `Навёл: ${intent}` });
      return { ok: true, x, y, mode: desktopSettings().mode };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_drag',
    description: 'Press and drag between desktop coordinates using the selected Windows mouse or synthetic Pen mode. The Miku pointer shows the drag action.',
    parameters: {
      startX: { type: 'integer' }, startY: { type: 'integer' },
      endX: { type: 'integer' }, endY: { type: 'integer' },
      button: { type: 'string', description: 'left, right, or middle; stylus mode supports left only.' },
      label: { type: 'string', description: 'Optional drag action and target shown beside the pointer.' },
    },
    output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const x = int(args.startX, 'startX'); const y = int(args.startY, 'startY');
      const endX = int(args.endX, 'endX'); const endY = int(args.endY, 'endY');
      const button = ['left', 'right', 'middle'].includes(args.button) ? args.button : 'left';
      const intent = pointerLabel(args.label, 'Перетаскиваю');
      if (desktopSettings().mode === 'stylus') {
        if (button !== 'left') return { ok: false, error: 'В режиме стилуса поддерживается только касание пером (левая кнопка).' };
      }
      if (!(await ensureOverlay(ctx))) return { ok: false, error: 'Не удалось запустить overlay указателя.' };
      await request('/pointer', { action: 'move', x, y, label: intent });
      if (desktopSettings().mode === 'stylus') {
        await Promise.all([runPowerShell(`$ErrorActionPreference='Stop'; ${addType(penType)}; [AgentPen]::Drag(${x},${y},${endX},${endY});`), animateAgentPointer(x, y, endX, endY, intent)]);
      } else {
        const script = `$ErrorActionPreference='Stop'; ${addType(mouseType)}; [AgentMouse]::SetCursorPos(${x},${y}) | Out-Null; $f=@{left=0x0002;right=0x0008;middle=0x0020}['${button}']; $u=@{left=0x0004;right=0x0010;middle=0x0040}['${button}']; [AgentMouse]::mouse_event($f,0,0,0,[UIntPtr]::Zero); for($i=1;$i -le 20;$i++){ $px=${x}+(${endX}-${x})*$i/20; $py=${y}+(${endY}-${y})*$i/20; [AgentMouse]::SetCursorPos($px,$py) | Out-Null; Start-Sleep -Milliseconds 20 }; [AgentMouse]::mouse_event($u,0,0,0,[UIntPtr]::Zero);`;
        await Promise.all([runPowerShell(script), animateAgentPointer(x, y, endX, endY, intent)]);
      }
      await request('/pointer', { action: 'move', x: endX, y: endY, label: `Перемещено: ${intent}` });
      return { ok: true, startX: x, startY: y, endX, endY, button, mode: desktopSettings().mode };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_scroll',
    description: 'Scroll at a screen coordinate using the Windows wheel (wheel scrolling remains mouse input in both modes). The Miku pointer shows the scroll target.',
    parameters: {
      x: { type: 'integer' }, y: { type: 'integer' },
      amount: { type: 'integer', description: 'Wheel delta in standard units: positive scrolls up, negative down.' },
      label: { type: 'string', description: 'Optional scroll target shown beside the pointer.' },
    },
    output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const x = int(args.x, 'x'); const y = int(args.y, 'y'); const amount = Math.max(-1200, Math.min(1200, int(args.amount, 'amount')));
      const direction = amount > 0 ? 'Прокручиваю вверх' : amount < 0 ? 'Прокручиваю вниз' : 'Прокрутка не требуется';
      const intent = pointerLabel(args.label, direction);
      if (!(await ensureOverlay(ctx))) return { ok: false, error: 'Не удалось запустить overlay указателя.' };
      await request('/pointer', { action: 'move', x, y, label: intent });
      await runPowerShell(`$ErrorActionPreference='Stop'; ${addType(mouseType)}; [AgentMouse]::SetCursorPos(${x},${y}) | Out-Null; $delta=[BitConverter]::ToUInt32([BitConverter]::GetBytes([int]${amount}),0); [AgentMouse]::mouse_event(0x0800,0,0,$delta,[UIntPtr]::Zero);`);
      await request('/pointer', { action: 'show', label: `Прокручено: ${intent}` });
      return { ok: true, x, y, amount };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_type',
    description: 'Type text into the currently focused desktop application using Unicode keyboard input. The visible pointer shows the text and target while typing.',
    parameters: {
      text: { type: 'string', description: 'Text to type; a shortened preview appears beside the pointer.' },
      label: { type: 'string', description: 'Optional target or purpose shown with the typed text.' },
    },
    output: looseOutput,
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const text = String(args.text ?? '').slice(0, 12000);
      const context = String(args.label || '').trim().slice(0, 48);
      const b64 = Buffer.from(text, 'utf16le').toString('base64');
      const script = `$ErrorActionPreference='Stop'; $bytes=[Convert]::FromBase64String('${b64}'); $s=[Text.Encoding]::Unicode.GetString($bytes); ${addType(keyboardType)}; $inputs=[Collections.Generic.List[AgentInput]]::new(); foreach($c in $s.ToCharArray()){ $down=New-Object AgentInput; $down.type=1; $down.data=[AgentInputUnion]@{key=[AgentKey]@{vk=0;scan=[uint16][char]$c;flags=4;time=0;extra=[UIntPtr]::Zero}}; $up=New-Object AgentInput; $up.type=1; $up.data=[AgentInputUnion]@{key=[AgentKey]@{vk=0;scan=[uint16][char]$c;flags=6;time=0;extra=[UIntPtr]::Zero}}; $inputs.Add($down); $inputs.Add($up) }; if($inputs.Count -gt 0){ $a=$inputs.ToArray(); $sent=[AgentKeyboard]::SendInput($a.Length,$a,[Runtime.InteropServices.Marshal]::SizeOf([type][AgentInput])); if($sent -ne $a.Length){ throw 'Windows accepted only part of the Unicode keyboard input.' } }`;
      if (!(await ensureOverlay(ctx))) return { ok: false, error: 'Не удалось запустить overlay указателя.' };
      await request('/pointer', { action: 'show', label: typedTextLabel(text, context) });
      await runPowerShell(script);
      await request('/pointer', { action: 'show', label: typedTextLabel(text, context, true) });
      return { ok: true, characters: [...text].length };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'desktop_agent_screenshot',
    description: 'Capture the primary display, or a display selected by device name from desktop_agent_displays, and return its PNG as a visual attachment.',
    parameters: { displayName: { type: 'string', description: 'Optional exact display device name, for example \\.\\DISPLAY2; defaults to the primary display.' } },
    output: {
      schema: { type: 'object', properties: { data: { type: 'string' }, mimeType: { type: 'string' }, displayName: { type: 'string' }, x: { type: 'integer' }, y: { type: 'integer' }, width: { type: 'integer' }, height: { type: 'integer' } }, additionalProperties: false },
      render: (_args, value) => value?.data ? [
        { type: 'text', text: `Display ${value.displayName}: desktop origin (${value.x}, ${value.y}), size ${value.width} × ${value.height}. Add this origin to screenshot-local coordinates before moving or clicking.` },
        { type: 'image', data: value.data, mimeType: value.mimeType },
      ] : [{ type: 'text', text: String(value?.error || 'Could not capture the display.') }],
    },
    async execute(args) {
      if (!computerUseEnabled()) return denied();
      const displayB64 = Buffer.from(String(args.displayName || ''), 'utf8').toString('base64');
      const script = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Drawing; Add-Type -AssemblyName System.Windows.Forms; $name=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${displayB64}')); $screens=[Windows.Forms.Screen]::AllScreens; if($name){ $screen=$screens | Where-Object { $_.DeviceName -eq $name } | Select-Object -First 1; if(-not $screen){ throw 'Display name was not found; use desktop_agent_displays.' } } else { $screen=[Windows.Forms.Screen]::PrimaryScreen }; $b=$screen.Bounds; $bmp=New-Object Drawing.Bitmap($b.Width,$b.Height); $g=[Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size); $m=New-Object IO.MemoryStream; $bmp.Save($m,[Drawing.Imaging.ImageFormat]::Png); $result=@{data=[Convert]::ToBase64String($m.ToArray());displayName=$screen.DeviceName;x=$b.X;y=$b.Y;width=$b.Width;height=$b.Height}; $result | ConvertTo-Json -Compress; $g.Dispose(); $bmp.Dispose(); $m.Dispose();`;
      try { return { ...JSON.parse(await runPowerShell(script)), mimeType: 'image/png' }; }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    },
  }));
}

export { apply, inject, name };
