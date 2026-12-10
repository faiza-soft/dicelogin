// Windows: each open profile gets its own taskbar button and icon. Windows groups windows on the
// taskbar by their "AppUserModelID" and shows that ID's icon, so every window of the profile's
// browser gets the profile's own ID and icon (the properties Chrome itself uses for its profiles).
// A small helper (PowerShell, which every Windows has) does this; it checks every second, so
// windows opened later get it too, and the browser can't put its own back.
import { spawn, type ChildProcess } from "child_process";
import readline from "readline";

const SOURCE = String.raw`
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IDlPropertyStore {
  [PreserveSig] int GetCount(out uint c);
  [PreserveSig] int GetAt(uint i, out DlPropKey k);
  [PreserveSig] int GetValue(ref DlPropKey k, [In, Out] DlPropVariant v);
  [PreserveSig] int SetValue(ref DlPropKey k, [In] DlPropVariant v);
  [PreserveSig] int Commit();
}

[StructLayout(LayoutKind.Sequential, Pack = 4)]
public struct DlPropKey { public Guid fmtid; public uint pid; }

[StructLayout(LayoutKind.Sequential)]
public class DlPropVariant { public ushort vt; public ushort r1, r2, r3; public IntPtr p; public IntPtr p2; }

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct DlProcEntry {
  public uint dwSize; public uint cntUsage; public uint pid; public IntPtr heap; public uint module; public uint threads;
  public uint parent; public int prio; public uint flags;
  [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string exe;
}

public class DlTarget { public string Id; public string Ico; public string Name; public string Cmd; }

public static class DlTaskbar {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint flags, uint ms, out IntPtr r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr LoadImage(IntPtr inst, string name, uint type, int cx, int cy, uint load);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr h, ref Guid riid, [MarshalAs(UnmanagedType.Interface)] out IDlPropertyStore ps);
  [DllImport("ole32.dll")] static extern int PropVariantClear([In, Out] DlPropVariant v);
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, EntryPoint = "Process32FirstW")] static extern bool First(IntPtr h, ref DlProcEntry e);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, EntryPoint = "Process32NextW")] static extern bool Next(IntPtr h, ref DlProcEntry e);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

  static readonly Guid AppUserModel = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3");
  static readonly Dictionary<uint, DlTarget> targets = new Dictionary<uint, DlTarget>();
  static readonly Dictionary<string, IntPtr> icons = new Dictionary<string, IntPtr>();
  static readonly Queue<string> commands = new Queue<string>();

  static IDlPropertyStore Store(IntPtr h) {
    Guid iid = typeof(IDlPropertyStore).GUID;
    IDlPropertyStore s;
    return SHGetPropertyStoreForWindow(h, ref iid, out s) == 0 ? s : null;
  }

  static string GetId(IntPtr h) {
    IDlPropertyStore s = Store(h);
    if (s == null) return "";
    DlPropKey k = new DlPropKey { fmtid = AppUserModel, pid = 5 };
    DlPropVariant v = new DlPropVariant();
    if (s.GetValue(ref k, v) != 0) return "";
    string id = v.vt == 31 ? Marshal.PtrToStringUni(v.p) : "";
    PropVariantClear(v);
    return id ?? "";
  }

  static void Set(IDlPropertyStore s, uint pid, string value) {
    DlPropKey k = new DlPropKey { fmtid = AppUserModel, pid = pid };
    DlPropVariant v = new DlPropVariant { vt = 31, p = Marshal.StringToCoTaskMemUni(value) };
    s.SetValue(ref k, v);
    Marshal.FreeCoTaskMem(v.p);
  }

  static IntPtr Icon(string file, int size) {
    string key = file + "|" + size;
    IntPtr h;
    if (!icons.TryGetValue(key, out h)) { h = LoadImage(IntPtr.Zero, file, 1, size, size, 0x10); icons[key] = h; }
    return h;
  }

  static void Apply(IntPtr h, DlTarget t) {
    IDlPropertyStore s = Store(h);
    if (s == null) return;
    // the icon, name and command first: the taskbar reads them when the ID changes
    Set(s, 3, t.Ico + ",0");
    Set(s, 2, t.Cmd);
    Set(s, 4, t.Name);
    Set(s, 5, t.Id);
    IntPtr r;
    IntPtr big = Icon(t.Ico, GetSystemMetrics(11));
    IntPtr small = Icon(t.Ico, GetSystemMetrics(49));
    if (big != IntPtr.Zero) SendMessageTimeout(h, 0x80, (IntPtr)1, big, 2, 500, out r);
    if (small != IntPtr.Zero) SendMessageTimeout(h, 0x80, IntPtr.Zero, small, 2, 500, out r);
  }

  static Dictionary<uint, uint> Parents() {
    Dictionary<uint, uint> m = new Dictionary<uint, uint>();
    IntPtr snap = CreateToolhelp32Snapshot(2, 0);
    if (snap == IntPtr.Zero || snap == (IntPtr)(-1)) return m;
    DlProcEntry e = new DlProcEntry();
    e.dwSize = (uint)Marshal.SizeOf(typeof(DlProcEntry));
    if (First(snap, ref e)) { do { m[e.pid] = e.parent; } while (Next(snap, ref e)); }
    CloseHandle(snap);
    return m;
  }

  /** the tracked browser this process belongs to (Firefox's real window process is a child of the one started) */
  static uint RootOf(uint pid, Dictionary<uint, uint> parents) {
    uint p = pid;
    for (int i = 0; i < 6 && p != 0; i++) {
      if (targets.ContainsKey(p)) return p;
      uint up;
      if (!parents.TryGetValue(p, out up) || up == p) break;
      p = up;
    }
    return 0;
  }

  static List<IntPtr> WindowsOf(uint root, Dictionary<uint, uint> parents) {
    List<IntPtr> found = new List<IntPtr>();
    EnumWindows((h, l) => {
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      if (IsWindowVisible(h) && RootOf(pid, parents) == root) found.Add(h);
      return true;
    }, IntPtr.Zero);
    return found;
  }

  static void Tick() {
    if (targets.Count == 0) return;
    Dictionary<uint, uint> parents = Parents();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      uint root = RootOf(pid, parents);
      if (root != 0) {
        DlTarget t = targets[root];
        try { if (GetId(h) != t.Id) Apply(h, t); } catch (Exception) { }
      }
      return true;
    }, IntPtr.Zero);
  }

  static void Handle(string line) {
    string[] f = line.Split((char)9);
    uint pid;
    if (f.Length < 2 || !uint.TryParse(f[1], out pid)) return;
    if (f[0] == "track" && f.Length >= 6) {
      targets[pid] = new DlTarget { Id = f[2], Ico = f[3], Name = f[4], Cmd = f[5] };
    } else if (f[0] == "untrack") {
      targets.Remove(pid);
    } else if (f[0] == "query") {
      Tick();
      List<string> ids = new List<string>();
      if (targets.ContainsKey(pid)) foreach (IntPtr h in WindowsOf(pid, Parents())) ids.Add(GetId(h));
      Console.Out.WriteLine("ids" + (char)9 + pid + (char)9 + string.Join(",", ids.ToArray()));
      Console.Out.Flush();
    }
  }

  public static void Run() {
    bool open = true;
    Thread reader = new Thread(() => {
      string line;
      while ((line = Console.In.ReadLine()) != null) { lock (commands) commands.Enqueue(line); }
      open = false;
    });
    reader.IsBackground = true;
    reader.Start();
    Console.Out.WriteLine("ready");
    Console.Out.Flush();
    while (open) {
      for (int i = 0; i < 10 && open; i++) {
        string[] batch;
        lock (commands) { batch = commands.ToArray(); commands.Clear(); }
        foreach (string c in batch) { try { Handle(c); } catch (Exception) { } }
        Thread.Sleep(100);
      }
      try { Tick(); } catch (Exception) { }
    }
  }
}
`;

const SCRIPT = `$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
${SOURCE}
'@
[DlTaskbar]::Run()
`;

let helper: ChildProcess | null = null;
let failed = false;
const queries = new Map<number, ((ids: string[]) => void)[]>();
const tracked = new Map<number, string>();

const start = () => {
  if (helper || failed || process.platform !== "win32") return helper;
  const encoded = Buffer.from(SCRIPT, "utf16le").toString("base64");
  const proc = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], {
    stdio: ["pipe", "pipe", "ignore"],
    windowsHide: true,
  });
  helper = proc;
  proc.on("error", () => {
    failed = true;
    helper = null;
  });
  proc.on("exit", () => {
    if (helper === proc) helper = null;
    for (const [, waiting] of queries) waiting.forEach((done) => done([]));
    queries.clear();
  });
  proc.stdin?.on("error", () => undefined);
  readline.createInterface({ input: proc.stdout! }).on("line", (line) => {
    const [kind, pid, ids] = line.split("\t");
    if (kind !== "ids") return;
    const waiting = queries.get(Number(pid)) ?? [];
    queries.delete(Number(pid));
    waiting.forEach((done) => done(ids ? ids.split(",") : []));
  });
  // a browser opened before the helper started still gets its icon
  for (const [, cmd] of tracked) proc.stdin?.write(cmd);
  return proc;
};

const clean = (s: string) => s.replace(/[\t\r\n]+/g, " ");

/** Give every window of this browser (and of the processes it starts) the profile's taskbar ID and icon */
export const trackTaskbar = (pid: number, t: { id: string; ico: string; name: string }) => {
  if (process.platform !== "win32") return;
  const cmd = ["track", pid, clean(t.id).slice(0, 120), clean(t.ico), clean(t.name), clean(process.execPath)].join("\t") + "\n";
  tracked.set(pid, cmd);
  start()?.stdin?.write(cmd);
};

export const untrackTaskbar = (pid: number) => {
  if (!tracked.delete(pid)) return;
  helper?.stdin?.write(`untrack\t${pid}\n`);
};

/** The taskbar IDs the browser's windows have now (tests) */
export const taskbarIds = (pid: number, ms = 5000) =>
  new Promise<string[]>((resolve) => {
    const proc = start();
    if (!proc) return resolve([]);
    const timer = setTimeout(() => resolve([]), ms);
    const list = queries.get(pid) ?? [];
    list.push((ids) => {
      clearTimeout(timer);
      resolve(ids);
    });
    queries.set(pid, list);
    proc.stdin?.write(`query\t${pid}\n`);
  });

export const stopTaskbarHelper = () => {
  helper?.kill();
  helper = null;
};
