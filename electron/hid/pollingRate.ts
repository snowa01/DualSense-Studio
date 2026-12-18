import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { PollingRateStatus, PollingRateTarget } from './types';

const execFileAsync = promisify(execFile);

function getBundledDriverPath(): string {
  const devPath = path.join(__dirname, '..', '..', 'resources', 'hidusbf', 'hidusbf.sys');
  if (fs.existsSync(devPath)) return devPath;
  const prodPath = path.join(process.resourcesPath, 'hidusbf', 'hidusbf.sys');
  if (fs.existsSync(prodPath)) return prodPath;
  return devPath;
}

// USB 2.0 High-Speed (480Mbps) bInterval mapping for DualSense:
// interval = 2^(bInterval - 1) * 0.125ms
// bInterval 4 -> 1ms (1000Hz), 5 -> 2ms (500Hz), 6 -> 4ms (250Hz), 7 -> 8ms (125Hz)
function targetToBInterval(target: PollingRateTarget): number {
  switch (target) {
    case 1000:
      return 4;
    case 500:
      return 5;
    case 250:
      return 6;
    case 125:
      return 7;
    default:
      return 0;
  }
}

function bIntervalToHz(bInterval: number | null): number | null {
  switch (bInterval) {
    case 4:
      return 1000;
    case 5:
      return 500;
    case 6:
      return 250;
    case 7:
      return 125;
    default:
      return null;
  }
}

async function runPowerShell(script: string): Promise<string> {
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script],
    { timeout: 30000, windowsHide: true }
  );
  return stdout.trim();
}

async function runElevatedPowerShell(scriptContent: string): Promise<{ ok: boolean; error?: string }> {
  const tmpScript = path.join(os.tmpdir(), `ds_studio_poll_${Date.now()}.ps1`);
  const tmpOut = path.join(os.tmpdir(), `ds_studio_poll_${Date.now()}.log`);
  const wrapped = `
$ErrorActionPreference = 'Stop'
try {
${scriptContent}
  'OK' | Out-File -FilePath '${tmpOut.replace(/'/g, "''")}' -Encoding utf8
} catch {
  ('ERR: ' + $_.Exception.Message) | Out-File -FilePath '${tmpOut.replace(/'/g, "''")}' -Encoding utf8
  exit 1
}
`;
  fs.writeFileSync(tmpScript, '\uFEFF' + wrapped, 'utf-8');

  try {
    // Check if current process is already Administrator
    const isAdminOut = await runPowerShell(
      `([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)`
    );
    const isAdmin = isAdminOut.toLowerCase() === 'true';

    if (isAdmin) {
      await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tmpScript],
        { timeout: 30000, windowsHide: true }
      );
    } else {
      // Request clean Windows UAC elevation
      await runPowerShell(
        `$p = Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File','${tmpScript.replace(/'/g, "''")}') -Verb RunAs -Wait -PassThru; if ($p.ExitCode -ne 0) { exit $p.ExitCode }`
      );
    }

    const log = fs.existsSync(tmpOut) ? fs.readFileSync(tmpOut, 'utf-8').replace(/^\uFEFF/, '').trim() : 'OK';
    if (log.startsWith('ERR:')) {
      const errText = log.slice(4).trim();
      if (errText.includes('NO_USB_DUALSENSE')) {
        return { ok: false, error: '未检测到有线连接的 DualSense USB 设备，请先用 USB 线连接手柄' };
      }
      return { ok: false, error: errText };
    }
    return { ok: true };
  } catch (err) {
    if (fs.existsSync(tmpOut)) {
      const log = fs.readFileSync(tmpOut, 'utf-8').replace(/^\uFEFF/, '').trim();
      if (log.startsWith('ERR:')) {
        const errText = log.slice(4).trim();
        if (errText.includes('NO_USB_DUALSENSE')) {
          return { ok: false, error: '未检测到有线连接的 DualSense USB 设备，请先用 USB 线连接手柄' };
        }
        return { ok: false, error: errText };
      }
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (/canceled by the user|被用户取消/i.test(msg)) {
      return { ok: false, error: '已取消管理员权限授权（UAC）' };
    }
    return { ok: false, error: msg };
  } finally {
    try {
      if (fs.existsSync(tmpScript)) fs.unlinkSync(tmpScript);
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    } catch {
      // ignore cleanup errors
    }
  }
}

export async function getPollingRateStatus(): Promise<PollingRateStatus> {
  try {
    const ps = `
$svc = Get-Service -Name 'hidusbf' -ErrorAction SilentlyContinue
$sysExists = Test-Path "$env:SystemRoot\\System32\\drivers\\hidusbf.sys"
$dev = Get-PnpDevice -Status OK -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^USB\\\\VID_054C&PID_(0CE6|0DF2)\\\\' } | Select-Object -First 1
$filterActive = $false
$bInterval = $null
$instanceId = $null
if ($dev) {
  $instanceId = $dev.InstanceId
  $regPath = "HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\$instanceId"
  $lf = (Get-ItemProperty -Path $regPath -Name 'LowerFilters' -ErrorAction SilentlyContinue).LowerFilters
  if ($lf -and ($lf -contains 'hidusbf')) { $filterActive = $true }
  $dpPath = "$regPath\\Device Parameters"
  $bi = (Get-ItemProperty -Path $dpPath -Name 'bInterval' -ErrorAction SilentlyContinue).bInterval
  if ($null -ne $bi) { $bInterval = [int]$bi }
}
@{
  driverInstalled = [bool]($svc -and $sysExists)
  driverRunning = [bool]($svc -and $svc.Status -eq 'Running')
  usbCompositeInstanceId = $instanceId
  filterActive = $filterActive
  bInterval = $bInterval
} | ConvertTo-Json -Compress
`;
    const out = await runPowerShell(ps);
    const parsed = JSON.parse(out) as {
      driverInstalled: boolean;
      driverRunning: boolean;
      usbCompositeInstanceId: string | null;
      filterActive: boolean;
      bInterval: number | null;
    };

    return {
      driverInstalled: parsed.driverInstalled,
      driverRunning: parsed.driverRunning,
      usbCompositeInstanceId: parsed.usbCompositeInstanceId,
      filterActive: parsed.filterActive,
      bInterval: parsed.bInterval,
      configuredHz: parsed.filterActive ? bIntervalToHz(parsed.bInterval) : null,
      bundledDriverAvailable: fs.existsSync(getBundledDriverPath()),
    };
  } catch {
    return {
      driverInstalled: false,
      driverRunning: false,
      usbCompositeInstanceId: null,
      filterActive: false,
      bInterval: null,
      configuredHz: null,
      bundledDriverAvailable: fs.existsSync(getBundledDriverPath()),
    };
  }
}

export async function applyUsbPollingRate(
  target: PollingRateTarget
): Promise<{ ok: boolean; status: PollingRateStatus; error?: string }> {
  const driverSrc = getBundledDriverPath();
  if (target !== 'default' && !fs.existsSync(driverSrc)) {
    return {
      ok: false,
      status: await getPollingRateStatus(),
      error: '未找到内置的微软签名 hidusbf.sys 驱动文件',
    };
  }

  const bInterval = targetToBInterval(target);
  const safeSrc = driverSrc.replace(/'/g, "''");

  const script =
    target === 'default'
      ? `
$devs = Get-PnpDevice -Status OK -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^USB\\\\VID_054C&PID_(0CE6|0DF2)\\\\' }
if (-not $devs) { throw 'NO_USB_DUALSENSE' }
foreach ($d in $devs) {
  $regPath = "HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\$($d.InstanceId)"
  $dpPath = "$regPath\\Device Parameters"
  $lf = (Get-ItemProperty -Path $regPath -Name 'LowerFilters' -ErrorAction SilentlyContinue).LowerFilters
  if ($lf) {
    $filtered = @($lf | Where-Object { $_ -ne 'hidusbf' })
    if ($filtered.Count -eq 0) {
      Remove-ItemProperty -Path $regPath -Name 'LowerFilters' -ErrorAction SilentlyContinue
    } else {
      New-ItemProperty -Path $regPath -Name 'LowerFilters' -PropertyType MultiString -Value ([string[]]$filtered) -Force | Out-Null
    }
  }
  Remove-ItemProperty -Path $dpPath -Name 'bInterval' -ErrorAction SilentlyContinue
  $drvKey = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName 'DEVPKEY_Device_Driver' -ErrorAction SilentlyContinue).Data
  if ($drvKey) {
    Remove-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\$drvKey" -Name 'bInterval' -ErrorAction SilentlyContinue
  }
  Disable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false
  Start-Sleep -Milliseconds 500
  Enable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false
  Start-Sleep -Milliseconds 1200
}
`
      : `
$sysDst = "$env:SystemRoot\\System32\\drivers\\hidusbf.sys"
if (-not (Test-Path $sysDst)) {
  Copy-Item -Path '${safeSrc}' -Destination $sysDst -Force
}
$svc = Get-Service -Name 'hidusbf' -ErrorAction SilentlyContinue
if (-not $svc) {
  sc.exe create hidusbf type= kernel start= demand error= normal binPath= "system32\\drivers\\hidusbf.sys" DisplayName= "USB Rate Adjuster Lower Filter" | Out-Null
}
$devs = Get-PnpDevice -Status OK -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^USB\\\\VID_054C&PID_(0CE6|0DF2)\\\\' }
if (-not $devs) { throw 'NO_USB_DUALSENSE' }
foreach ($d in $devs) {
  $regPath = "HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\$($d.InstanceId)"
  $dpPath = "$regPath\\Device Parameters"
  $lf = (Get-ItemProperty -Path $regPath -Name 'LowerFilters' -ErrorAction SilentlyContinue).LowerFilters
  $list = @()
  if ($lf) { $list += $lf }
  if ($list -notcontains 'hidusbf') { $list += 'hidusbf' }
  New-ItemProperty -Path $regPath -Name 'LowerFilters' -PropertyType MultiString -Value ([string[]]$list) -Force | Out-Null
  if (-not (Test-Path $dpPath)) { New-Item -Path $dpPath -Force | Out-Null }
  New-ItemProperty -Path $dpPath -Name 'bInterval' -PropertyType DWord -Value ${bInterval} -Force | Out-Null
  $drvKey = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName 'DEVPKEY_Device_Driver' -ErrorAction SilentlyContinue).Data
  if ($drvKey) {
    New-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\$drvKey" -Name 'bInterval' -PropertyType DWord -Value ${bInterval} -Force | Out-Null
  }
  Disable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false
  Start-Sleep -Milliseconds 500
  Enable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false
  Start-Sleep -Milliseconds 1200
}
`;

  const result = await runElevatedPowerShell(script);
  const status = await getPollingRateStatus();
  return { ok: result.ok, status, error: result.error };
}

export async function uninstallPollingDriver(): Promise<{
  ok: boolean;
  status: PollingRateStatus;
  error?: string;
}> {
  const script = `
# Detach from all DualSense USB instances first so controller never loses input!
$usbRoot = "HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\USB"
Get-ChildItem $usbRoot -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -match '^VID_054C&PID_(0CE6|0DF2)' } | ForEach-Object {
  Get-ChildItem $_.PSPath -ErrorAction SilentlyContinue | ForEach-Object {
    $lf = (Get-ItemProperty -Path $_.PSPath -Name 'LowerFilters' -ErrorAction SilentlyContinue).LowerFilters
    if ($lf -and ($lf -contains 'hidusbf')) {
      $filtered = @($lf | Where-Object { $_ -ne 'hidusbf' })
      if ($filtered.Count -eq 0) {
        Remove-ItemProperty -Path $_.PSPath -Name 'LowerFilters' -ErrorAction SilentlyContinue
      } else {
        New-ItemProperty -Path $_.PSPath -Name 'LowerFilters' -PropertyType MultiString -Value ([string[]]$filtered) -Force | Out-Null
      }
    }
    Remove-ItemProperty -Path "$($_.PSPath)\\Device Parameters" -Name 'bInterval' -ErrorAction SilentlyContinue
  }
}
$activeDevs = Get-PnpDevice -Status OK -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^USB\\\\VID_054C&PID_(0CE6|0DF2)\\\\' }
foreach ($d in $activeDevs) {
  Disable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false
  Start-Sleep -Milliseconds 500
  Enable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false
  Start-Sleep -Milliseconds 1000
}
sc.exe stop hidusbf 2>$null | Out-Null
sc.exe delete hidusbf 2>$null | Out-Null
Start-Sleep -Milliseconds 300
Remove-Item "$env:SystemRoot\\System32\\drivers\\hidusbf.sys" -Force -ErrorAction SilentlyContinue
`;
  const result = await runElevatedPowerShell(script);
  const status = await getPollingRateStatus();
  return { ok: result.ok, status, error: result.error };
}
