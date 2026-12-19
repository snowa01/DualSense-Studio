import { ChildProcessWithoutNullStreams, spawn } from 'child_process';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AudioEndpointInfo, ForegroundAppInfo, RunningAppInfo } from './types';

const WIN_HELPER_CS = `
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public class DsWinHelper {
  // --- Mouse SendInput ---
  [StructLayout(LayoutKind.Sequential)]
  private struct MOUSEINPUT {
    public int dx;
    public int dy;
    public uint mouseData;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }
  [StructLayout(LayoutKind.Explicit)]
  private struct INPUTUNION {
    [FieldOffset(0)] public MOUSEINPUT mi;
  }
  [StructLayout(LayoutKind.Sequential)]
  private struct INPUT {
    public uint type;
    public INPUTUNION U;
  }
  [DllImport("user32.dll", SetLastError = true)]
  private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  private static void SendMouse(int dx, int dy, uint flags, uint data) {
    INPUT[] inp = new INPUT[1];
    inp[0].type = 0; // INPUT_MOUSE
    inp[0].U.mi.dx = dx;
    inp[0].U.mi.dy = dy;
    inp[0].U.mi.dwFlags = flags;
    inp[0].U.mi.mouseData = data;
    SendInput(1, inp, Marshal.SizeOf(typeof(INPUT)));
  }

  // --- Foreground Window & Fullscreen ---
  [StructLayout(LayoutKind.Sequential)]
  private struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)]
  private struct MONITORINFO {
    public int cbSize;
    public RECT rcMonitor;
    public RECT rcWork;
    public uint dwFlags;
  }
  [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] private static extern IntPtr MonitorFromWindow(IntPtr hWnd, uint dwFlags);
  [DllImport("user32.dll")] private static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);
  [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  private static extern bool QueryFullProcessImageName(IntPtr hProc, uint flags, StringBuilder exeName, ref uint size);
  [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr h);

  private static string GetExeName(uint pid) {
    IntPtr h = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
    if (h == IntPtr.Zero) return "";
    try {
      var sb = new StringBuilder(512);
      uint sz = (uint)sb.Capacity;
      if (QueryFullProcessImageName(h, 0, sb, ref sz)) {
        return Path.GetFileName(sb.ToString());
      }
      return "";
    } finally { CloseHandle(h); }
  }

  private static bool IsFullscreen(IntPtr hwnd, string exe) {
    if (hwnd == IntPtr.Zero) return false;
    string low = (exe ?? "").ToLowerInvariant();
    if (low == "explorer.exe" || low == "shellexperiencehost.exe" || low == "searchhost.exe" || low == "dualsense studio.exe") return false;
    RECT wr;
    if (!GetWindowRect(hwnd, out wr)) return false;
    IntPtr mon = MonitorFromWindow(hwnd, 2);
    if (mon == IntPtr.Zero) return false;
    MONITORINFO mi = new MONITORINFO { cbSize = Marshal.SizeOf(typeof(MONITORINFO)) };
    if (!GetMonitorInfo(mon, ref mi)) return false;
    int mw = mi.rcMonitor.Right - mi.rcMonitor.Left;
    int mh = mi.rcMonitor.Bottom - mi.rcMonitor.Top;
    int ww = wr.Right - wr.Left;
    int wh = wr.Bottom - wr.Top;
    return ww >= mw && wh >= mh && Math.Abs(wr.Left - mi.rcMonitor.Left) <= 2 && Math.Abs(wr.Top - mi.rcMonitor.Top) <= 2;
  }

  // --- Audio IPolicyConfig ---
  [Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"), ComImport] private class MMDeviceEnumerator {}
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IMMDeviceCollection ppDevices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
  }
  [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IMMDeviceCollection { int GetCount(out uint pcDevices); int Item(uint nDevice, out IMMDevice ppDevice); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IMMDevice {
    int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
    int OpenPropertyStore(int stgmAccess, out IPropertyStore ppProperties);
    int GetId([MarshalAs(UnmanagedType.LPWStr)] out string ppstrId);
  }
  [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IPropertyStore {
    int GetCount(out uint cProps); int GetAt(uint iProp, out PROPERTYKEY pkey); int GetValue(ref PROPERTYKEY key, out PROPVARIANT pv);
  }
  [StructLayout(LayoutKind.Sequential)] private struct PROPERTYKEY { public Guid fmtid; public uint pid; }
  [StructLayout(LayoutKind.Explicit)] private struct PROPVARIANT { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr pwszVal; }

  [Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9"), ComImport] private class PolicyConfigClient {}
  [Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IPolicyConfig {
    int f1(string a, IntPtr b); int f2(string a, int b, IntPtr c); int f3(string a); int f4(string a, IntPtr b, IntPtr c);
    int f5(string a, int b, IntPtr c, IntPtr d); int f6(string a, IntPtr b); int f7(string a, IntPtr b); int f8(string a, IntPtr b);
    int f9(string a, IntPtr b, IntPtr c); int f10(string a, IntPtr b, IntPtr c);
    int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
    int f12(string a, int b);
  }

  private static string Esc(string s) {
    if (s == null) return "";
    return s.Replace("\\\\", "\\\\\\\\").Replace("\\"", "\\\\\\"").Replace("\\r", "").Replace("\\n", " ").Replace("\\t", " ");
  }

  private static string BuildAudioListJson() {
    var sb = new StringBuilder();
    sb.Append("[");
    try {
      var en = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
      IMMDevice defDev; string defId = "";
      if (en.GetDefaultAudioEndpoint(0, 0, out defDev) == 0 && defDev != null) defDev.GetId(out defId);
      IMMDeviceCollection col; en.EnumAudioEndpoints(0, 1, out col);
      uint cnt; col.GetCount(out cnt);
      var pk = new PROPERTYKEY { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
      for (uint i = 0; i < cnt; i++) {
        IMMDevice d; col.Item(i, out d);
        string id; d.GetId(out id);
        IPropertyStore st; d.OpenPropertyStore(0, out st);
        PROPVARIANT pv; st.GetValue(ref pk, out pv);
        string name = (pv.vt == 31 && pv.pwszVal != IntPtr.Zero) ? Marshal.PtrToStringUni(pv.pwszVal) : "";
        bool isDef = string.Equals(id, defId, StringComparison.OrdinalIgnoreCase);
        bool isDs = name != null && name.IndexOf("DualSense", StringComparison.OrdinalIgnoreCase) >= 0;
        if (i > 0) sb.Append(",");
        sb.Append("{\\"id\\":\\"").Append(Esc(id))
          .Append("\\",\\"name\\":\\"").Append(Esc(name))
          .Append("\\",\\"isDefault\\":").Append(isDef ? "true" : "false")
          .Append(",\\"isDualSense\\":").Append(isDs ? "true" : "false").Append("}");
      }
    } catch {}
    sb.Append("]");
    return sb.ToString();
  }

  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr pNotify);
    int UnregisterControlChangeNotify(IntPtr pNotify);
    int GetChannelCount(out uint pnChannelCount);
    int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
    int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
    int GetMasterVolumeLevel(out float pfLevelDB);
    int GetMasterVolumeLevelScalar(out float pfLevel);
    int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);
    int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);
    int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
    int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
  }

  private static List<IMMDevice> GetTargetMicDevices() {
    var result = new List<IMMDevice>();
    var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    try {
      var en = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
      IMMDevice defMic;
      if (en.GetDefaultAudioEndpoint(1, 0, out defMic) == 0 && defMic != null) {
        string id;
        if (defMic.GetId(out id) == 0 && !string.IsNullOrEmpty(id) && seen.Add(id)) {
          result.Add(defMic);
        }
      }
      IMMDeviceCollection col;
      if (en.EnumAudioEndpoints(1, 1, out col) == 0 && col != null) {
        uint cnt; col.GetCount(out cnt);
        var pk = new PROPERTYKEY { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
        for (uint i = 0; i < cnt; i++) {
          IMMDevice d; col.Item(i, out d);
          string id; d.GetId(out id);
          if (string.IsNullOrEmpty(id) || seen.Contains(id)) continue;
          IPropertyStore st; d.OpenPropertyStore(0, out st);
          PROPVARIANT pv; st.GetValue(ref pk, out pv);
          string name = (pv.vt == 31 && pv.pwszVal != IntPtr.Zero) ? Marshal.PtrToStringUni(pv.pwszVal) : "";
          if (name != null && name.IndexOf("DualSense", StringComparison.OrdinalIgnoreCase) >= 0) {
            seen.Add(id);
            result.Add(d);
          }
        }
      }
    } catch {}
    return result;
  }

  private static bool TryGetDeviceMute(IMMDevice dev, out bool muted) {
    muted = false;
    try {
      Guid iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
      object obj;
      if (dev.Activate(ref iid, 23, IntPtr.Zero, out obj) == 0 && obj != null) {
        var vol = (IAudioEndpointVolume)obj;
        return vol.GetMute(out muted) == 0;
      }
    } catch {}
    return false;
  }

  private static bool TrySetDeviceMute(IMMDevice dev, bool mute) {
    try {
      Guid iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
      object obj;
      if (dev.Activate(ref iid, 23, IntPtr.Zero, out obj) == 0 && obj != null) {
        var vol = (IAudioEndpointVolume)obj;
        Guid ctx = Guid.Empty;
        return vol.SetMute(mute, ref ctx) == 0;
      }
    } catch {}
    return false;
  }

  private static string GetMicMuteJson() {
    var devs = GetTargetMicDevices();
    foreach (var d in devs) {
      bool m;
      if (TryGetDeviceMute(d, out m)) {
        return "{\\"ok\\":true,\\"muted\\":" + (m ? "true" : "false") + "}";
      }
    }
    return "{\\"ok\\":false,\\"muted\\":false}";
  }

  private static string SetMicMuteJson(bool targetMute) {
    var devs = GetTargetMicDevices();
    bool anyOk = false;
    foreach (var d in devs) {
      if (TrySetDeviceMute(d, targetMute)) anyOk = true;
    }
    return "{\\"ok\\":" + (anyOk ? "true" : "false") + ",\\"muted\\":" + (targetMute ? "true" : "false") + "}";
  }

  private static string ToggleMicMuteJson() {
    var devs = GetTargetMicDevices();
    bool cur = false;
    bool got = false;
    foreach (var d in devs) {
      bool m;
      if (TryGetDeviceMute(d, out m)) { cur = m; got = true; break; }
    }
    if (!got) return "{\\"ok\\":false,\\"muted\\":false}";
    bool next = !cur;
    bool anyOk = false;
    foreach (var d in devs) {
      if (TrySetDeviceMute(d, next)) anyOk = true;
    }
    return "{\\"ok\\":" + (anyOk ? "true" : "false") + ",\\"muted\\":" + (next ? "true" : "false") + "}";
  }

  private static bool SetDefaultAudio(string id) {
    try {
      var pc = (IPolicyConfig)(new PolicyConfigClient());
      int hr0 = pc.SetDefaultEndpoint(id, 0); // eConsole
      pc.SetDefaultEndpoint(id, 1);           // eMultimedia
      pc.SetDefaultEndpoint(id, 2);           // eCommunications
      return hr0 == 0;
    } catch { return false; }
  }

  // --- Bluetooth Disconnect (Power Off DualSense over BT) ---
  [StructLayout(LayoutKind.Sequential)]
  private struct BLUETOOTH_FIND_RADIO_PARAMS { public uint dwSize; }
  [DllImport("BluetoothAPIs.dll", SetLastError = true)]
  private static extern IntPtr BluetoothFindFirstRadio(ref BLUETOOTH_FIND_RADIO_PARAMS pbtfrp, out IntPtr phRadio);
  [DllImport("BluetoothAPIs.dll", SetLastError = true)]
  private static extern bool BluetoothFindNextRadio(IntPtr hFind, out IntPtr phRadio);
  [DllImport("BluetoothAPIs.dll", SetLastError = true)]
  private static extern bool BluetoothFindRadioClose(IntPtr hFind);
  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern bool DeviceIoControl(IntPtr hDevice, uint dwIoControlCode, ref ulong lpInBuffer, uint nInBufferSize, IntPtr lpOutBuffer, uint nOutBufferSize, out uint lpBytesReturned, IntPtr lpOverlapped);

  private static bool DisconnectBluetoothMac(string macHex) {
    try {
      string clean = macHex.Replace(":", "").Replace("-", "").Trim();
      if (clean.Length != 12) return false;
      ulong addr = Convert.ToUInt64(clean, 16);
      var p = new BLUETOOTH_FIND_RADIO_PARAMS { dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_FIND_RADIO_PARAMS)) };
      IntPtr hRadio;
      IntPtr hFind = BluetoothFindFirstRadio(ref p, out hRadio);
      if (hFind == IntPtr.Zero) return false;
      bool anyOk = false;
      try {
        do {
          uint retBytes = 0;
          if (DeviceIoControl(hRadio, 0x41000C, ref addr, 8, IntPtr.Zero, 0, out retBytes, IntPtr.Zero)) {
            anyOk = true;
          }
          CloseHandle(hRadio);
        } while (BluetoothFindNextRadio(hFind, out hRadio));
      } finally {
        BluetoothFindRadioClose(hFind);
      }
      return anyOk;
    } catch { return false; }
  }

  private static string BuildRunningAppsJson() {
    var sb = new StringBuilder();
    sb.Append("[");
    var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    bool first = true;
    try {
      foreach (var proc in Process.GetProcesses()) {
        try {
          if (proc.MainWindowHandle == IntPtr.Zero) continue;
          string title = proc.MainWindowTitle;
          if (string.IsNullOrWhiteSpace(title)) continue;
          string exe = GetExeName((uint)proc.Id);
          if (string.IsNullOrWhiteSpace(exe)) exe = proc.ProcessName + ".exe";
          if (!seen.Add(exe)) continue;
          if (!first) sb.Append(",");
          first = false;
          sb.Append("{\\"exe\\":\\"").Append(Esc(exe))
            .Append("\\",\\"title\\":\\"").Append(Esc(title)).Append("\\"}");
        } catch {}
      }
    } catch {}
    sb.Append("]");
    return sb.ToString();
  }

  private static readonly object OutLock = new object();
  private static void Emit(string line) {
    lock (OutLock) {
      Console.WriteLine(line);
      Console.Out.Flush();
    }
  }

  [DllImport("winmm.dll")]
  private static extern uint timeBeginPeriod(uint period);
  [DllImport("winmm.dll")]
  private static extern uint timeEndPeriod(uint period);

  private static volatile int PaceIntervalMs = 0;

  public static void Run() {
    Console.OutputEncoding = Encoding.UTF8;
    Console.InputEncoding = Encoding.UTF8;
    timeBeginPeriod(1);
    Emit("READY");

    // Precision multimedia-timer pacer thread for Bluetooth -> Virtual Wired USB (250/500/1000Hz)
    var paceThread = new Thread(() => {
      var sw = Stopwatch.StartNew();
      double nextTickMs = 0;
      while (true) {
        int iv = PaceIntervalMs;
        if (iv <= 0) {
          nextTickMs = 0;
          Thread.Sleep(25);
          continue;
        }
        double now = sw.Elapsed.TotalMilliseconds;
        if (nextTickMs <= 0 || now - nextTickMs > 50) nextTickMs = now;
        double wait = nextTickMs - now;
        if (wait >= 1.5) {
          Thread.Sleep((int)Math.Floor(wait - 0.5));
          continue;
        }
        while (sw.Elapsed.TotalMilliseconds < nextTickMs) {
          Thread.SpinWait(40);
        }
        nextTickMs += iv;
        Emit("P");
      }
    });
    paceThread.IsBackground = true;
    paceThread.Priority = ThreadPriority.AboveNormal;
    paceThread.Start();

    // Foreground window monitor thread
    var fgThread = new Thread(() => {
      string lastExe = "";
      bool lastFs = false;
      while (true) {
        try {
          IntPtr hwnd = GetForegroundWindow();
          if (hwnd != IntPtr.Zero) {
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            string exe = GetExeName(pid);
            bool fs = IsFullscreen(hwnd, exe);
            if (!string.IsNullOrEmpty(exe) && (exe != lastExe || fs != lastFs)) {
              lastExe = exe;
              lastFs = fs;
              var tsb = new StringBuilder(256);
              GetWindowText(hwnd, tsb, tsb.Capacity);
              Emit("FG {\\"exe\\":\\"" + Esc(exe) + "\\",\\"title\\":\\"" + Esc(tsb.ToString()) + "\\",\\"fullscreen\\":" + (fs ? "true" : "false") + "}");
            }
          }
        } catch {}
        Thread.Sleep(120);
      }
    });
    fgThread.IsBackground = true;
    fgThread.Start();

    string line;
    while ((line = Console.ReadLine()) != null) {
      if (line.Length == 0) continue;
      if (line.StartsWith("M ")) {
        string[] parts = line.Split(' ');
        if (parts.Length == 3) {
          int dx, dy;
          if (int.TryParse(parts[1], out dx) && int.TryParse(parts[2], out dy)) {
            SendMouse(dx, dy, 0x0001, 0);
          }
        }
      } else if (line == "LD") {
        SendMouse(0, 0, 0x0002, 0);
      } else if (line == "LU") {
        SendMouse(0, 0, 0x0004, 0);
      } else if (line == "RD") {
        SendMouse(0, 0, 0x0008, 0);
      } else if (line == "RU") {
        SendMouse(0, 0, 0x0010, 0);
      } else if (line.StartsWith("W ")) {
        int delta;
        if (int.TryParse(line.Substring(2), out delta)) {
          SendMouse(0, 0, 0x0800, unchecked((uint)delta));
        }
      } else if (line.StartsWith("AUDIOLIST ")) {
        string reqId = line.Substring(10).Trim();
        Emit("RESP " + reqId + " " + BuildAudioListJson());
      } else if (line.StartsWith("AUDIOSET ")) {
        string rest = line.Substring(9);
        int sp = rest.IndexOf(' ');
        if (sp > 0) {
          string reqId = rest.Substring(0, sp);
          string devId = rest.Substring(sp + 1).Trim();
          bool ok = SetDefaultAudio(devId);
          Emit("RESP " + reqId + " {\\"ok\\":" + (ok ? "true" : "false") + "}");
        }
      } else if (line.StartsWith("PROCS ")) {
        string reqId = line.Substring(6).Trim();
        Emit("RESP " + reqId + " " + BuildRunningAppsJson());
      } else if (line.StartsWith("BTDISCONNECT ")) {
        string rest = line.Substring(13);
        int sp = rest.IndexOf(' ');
        if (sp > 0) {
          string reqId = rest.Substring(0, sp);
          string mac = rest.Substring(sp + 1).Trim();
          bool ok = DisconnectBluetoothMac(mac);
          Emit("RESP " + reqId + " {\\"ok\\":" + (ok ? "true" : "false") + "}");
        }
      } else if (line.StartsWith("MICGET ")) {
        string reqId = line.Substring(7).Trim();
        Emit("RESP " + reqId + " " + GetMicMuteJson());
      } else if (line.StartsWith("MICTOGGLE ")) {
        string reqId = line.Substring(10).Trim();
        Emit("RESP " + reqId + " " + ToggleMicMuteJson());
      } else if (line.StartsWith("MICSET ")) {
        string rest = line.Substring(7);
        int sp = rest.IndexOf(' ');
        if (sp > 0) {
          string reqId = rest.Substring(0, sp);
          bool target = rest.Substring(sp + 1).Trim() == "1";
          Emit("RESP " + reqId + " " + SetMicMuteJson(target));
        }
      } else if (line.StartsWith("PACE ")) {
        int ms;
        if (int.TryParse(line.Substring(5).Trim(), out ms)) {
          PaceIntervalMs = Math.Max(0, Math.Min(16, ms));
        }
      } else if (line == "QUIT") {
        break;
      }
    }
  }
}
`;

export class WinHelper extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private scriptPath: string | null = null;
  private ready = false;
  private buffer = '';
  private reqCounter = 0;
  private pending = new Map<string, (rawJson: string) => void>();
  private lastForeground: ForegroundAppInfo = { exe: '', title: '', fullscreen: false };

  public start(): void {
    if (this.proc) return;
    const tmpFile = path.join(os.tmpdir(), `ds_studio_helper_${process.pid}.ps1`);
    this.scriptPath = tmpFile;

    const ps = `
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
$code = @'
${WIN_HELPER_CS}
'@
Add-Type -TypeDefinition $code -Language CSharp
[DsWinHelper]::Run()
`;
    fs.writeFileSync(tmpFile, '\uFEFF' + ps, 'utf-8');

    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', tmpFile],
      { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
    );
    this.proc = child;

    child.stdout.setEncoding('utf-8');
    child.stdout.on('data', (chunk: string) => {
      this.buffer += chunk;
      let idx = this.buffer.indexOf('\n');
      while (idx >= 0) {
        const line = this.buffer.slice(0, idx).replace(/\r$/, '');
        this.buffer = this.buffer.slice(idx + 1);
        this.handleLine(line);
        idx = this.buffer.indexOf('\n');
      }
    });

    child.on('exit', () => {
      this.proc = null;
      this.ready = false;
      for (const [, resolve] of this.pending) {
        resolve('null');
      }
      this.pending.clear();
    });
  }

  public stop(): void {
    if (this.proc) {
      try {
        this.proc.stdin.write('QUIT\n');
      } catch {
        // ignore
      }
      try {
        this.proc.kill();
      } catch {
        // ignore
      }
      this.proc = null;
    }
    if (this.scriptPath && fs.existsSync(this.scriptPath)) {
      try {
        fs.unlinkSync(this.scriptPath);
      } catch {
        // ignore
      }
    }
  }

  public getLastForeground(): ForegroundAppInfo {
    return this.lastForeground;
  }

  public sendMouseMove(dx: number, dy: number): void {
    if (!this.ready || !this.proc || (dx === 0 && dy === 0)) return;
    this.proc.stdin.write(`M ${Math.round(dx)} ${Math.round(dy)}\n`);
  }

  public sendLeftDown(): void {
    if (this.ready && this.proc) this.proc.stdin.write('LD\n');
  }

  public sendLeftUp(): void {
    if (this.ready && this.proc) this.proc.stdin.write('LU\n');
  }

  public sendRightClick(): void {
    if (this.ready && this.proc) {
      this.proc.stdin.write('RD\nRU\n');
    }
  }

  public setPaceIntervalMs(ms: number): void {
    if (this.ready && this.proc) {
      this.proc.stdin.write(`PACE ${Math.max(0, Math.min(16, Math.round(ms)))}\n`);
    }
  }

  public sendWheel(delta: number): void {
    if (!this.ready || !this.proc || delta === 0) return;
    this.proc.stdin.write(`W ${Math.round(delta)}\n`);
  }

  public async listAudioDevices(): Promise<AudioEndpointInfo[]> {
    const raw = await this.request('AUDIOLIST');
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public async setDefaultAudioDevice(deviceId: string): Promise<boolean> {
    const raw = await this.request('AUDIOSET', deviceId);
    try {
      const parsed = JSON.parse(raw) as { ok?: boolean };
      return Boolean(parsed?.ok);
    } catch {
      return false;
    }
  }

  public async listRunningApps(): Promise<RunningAppInfo[]> {
    const raw = await this.request('PROCS');
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public async disconnectBluetoothMac(mac: string): Promise<boolean> {
    const raw = await this.request('BTDISCONNECT', mac);
    try {
      const parsed = JSON.parse(raw) as { ok?: boolean };
      return Boolean(parsed?.ok);
    } catch {
      return false;
    }
  }

  public async getMicMute(): Promise<{ ok: boolean; muted: boolean }> {
    const raw = await this.request('MICGET');
    try {
      const parsed = JSON.parse(raw) as { ok?: boolean; muted?: boolean };
      return { ok: Boolean(parsed?.ok), muted: Boolean(parsed?.muted) };
    } catch {
      return { ok: false, muted: false };
    }
  }

  public async toggleMicMute(): Promise<{ ok: boolean; muted: boolean }> {
    const raw = await this.request('MICTOGGLE');
    try {
      const parsed = JSON.parse(raw) as { ok?: boolean; muted?: boolean };
      return { ok: Boolean(parsed?.ok), muted: Boolean(parsed?.muted) };
    } catch {
      return { ok: false, muted: false };
    }
  }

  public async setMicMute(muted: boolean): Promise<{ ok: boolean; muted: boolean }> {
    const raw = await this.request('MICSET', muted ? '1' : '0');
    try {
      const parsed = JSON.parse(raw) as { ok?: boolean; muted?: boolean };
      return { ok: Boolean(parsed?.ok), muted: Boolean(parsed?.muted) };
    } catch {
      return { ok: false, muted };
    }
  }

  private request(cmd: string, arg?: string): Promise<string> {
    return new Promise((resolve) => {
      const trySend = () => {
        if (!this.proc || !this.ready) {
          resolve('null');
          return;
        }
        const id = `r${++this.reqCounter}`;
        const timer = setTimeout(() => {
          this.pending.delete(id);
          resolve('null');
        }, 5000);
        this.pending.set(id, (json) => {
          clearTimeout(timer);
          resolve(json);
        });
        const payload = arg !== undefined ? `${cmd} ${id} ${arg}\n` : `${cmd} ${id}\n`;
        this.proc.stdin.write(payload);
      };

      if (this.ready) {
        trySend();
      } else {
        const waitTimer = setTimeout(() => resolve('null'), 6000);
        this.once('ready', () => {
          clearTimeout(waitTimer);
          trySend();
        });
      }
    });
  }

  private handleLine(line: string): void {
    const clean = line.replace(/^\uFEFF/, '').trim();
    if (!clean) return;
    if (clean === 'P') {
      this.emit('paceTick');
      return;
    }
    if (clean === 'READY') {
      this.ready = true;
      this.emit('ready');
      return;
    }
    if (clean.startsWith('FG ')) {
      try {
        const fg = JSON.parse(clean.slice(3)) as ForegroundAppInfo;
        this.lastForeground = fg;
        this.emit('foregroundChanged', fg);
      } catch {
        // ignore
      }
      return;
    }
    if (clean.startsWith('RESP ')) {
      const rest = clean.slice(5);
      const sp = rest.indexOf(' ');
      if (sp > 0) {
        const id = rest.slice(0, sp);
        const json = rest.slice(sp + 1);
        const cb = this.pending.get(id);
        if (cb) {
          this.pending.delete(id);
          cb(json);
        }
      }
    }
  }
}
