// Recette Excel/XLSB (FMT.recette-excel-vm) : durée de vie des processus de la recette seulement. Un Job n'est pas un
// bac à sable (fichiers, réseau). Compilé par PowerShell 7 sous Windows (Add-Type), jamais chargé par Project OS.
// JAMAIS compilé ni exécuté à ce jour : relu seulement.
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32.SafeHandles;

namespace ProjectOsExcelV1 {
  public sealed class JobHandle : SafeHandleZeroOrMinusOneIsInvalid {
    public JobHandle() : base(true) {} // Exigé par le marshaling P/Invoke.
    public bool NativeCloseSucceeded { get; private set; }
    protected override bool ReleaseHandle() { NativeCloseSucceeded=Native.CloseHandle(handle); return NativeCloseSucceeded; }
  }
  public static class Native {
    [StructLayout(LayoutKind.Sequential)] internal struct Basic {
      public long processTime,jobTime; public uint flags; public UIntPtr minSet,maxSet;
      public uint active; public UIntPtr affinity; public uint priority,scheduling;
    }
    [StructLayout(LayoutKind.Sequential)] internal struct Counters { public ulong a,b,c,d,e,f; }
    [StructLayout(LayoutKind.Sequential)] internal struct Extended {
      public Basic basic; public Counters io; public UIntPtr processMemory,jobMemory,peakProcess,peakJob;
    }
    [StructLayout(LayoutKind.Sequential)] internal struct Accounting {
      public long user,kernel,periodUser,periodKernel;
      public uint faults,total,active,terminated;
    }
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] internal static extern JobHandle CreateJobObjectW(IntPtr a,string name);
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern bool SetInformationJobObject(JobHandle h,int cls,ref Extended value,int size);
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern bool AssignProcessToJobObject(JobHandle job,SafeProcessHandle process);
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern bool QueryInformationJobObject(JobHandle job,int cls,out Accounting value,int size,IntPtr returned);
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern bool TerminateJobObject(JobHandle job,uint code);
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern SafeProcessHandle OpenProcess(uint rights,bool inherit,uint pid);
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern uint WaitForSingleObject(SafeProcessHandle process,uint ms);
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern bool TerminateProcess(SafeProcessHandle process,uint code);
    [DllImport("kernel32.dll", SetLastError=true)] internal static extern bool GetProcessTimes(SafeProcessHandle h,out long created,out long exited,out long kernel,out long user);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] internal static extern bool QueryFullProcessImageNameW(SafeProcessHandle h,uint flags,StringBuilder path,ref uint length);
    [DllImport("user32.dll", SetLastError=true)] internal static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
    [DllImport("advapi32.dll", SetLastError=true)] internal static extern bool OpenProcessToken(SafeProcessHandle process,uint rights,out IntPtr token);
    [DllImport("advapi32.dll", SetLastError=true)] internal static extern bool GetTokenInformation(IntPtr token,int cls,IntPtr value,int size,out int returned);
    [DllImport("advapi32.dll")] internal static extern IntPtr GetSidSubAuthorityCount(IntPtr sid);
    [DllImport("advapi32.dll")] internal static extern IntPtr GetSidSubAuthority(IntPtr sid,uint index);
    internal static void Require(bool value) { if(!value) throw new InvalidOperationException("EXCEL_NATIVE_CHECK_FAILED"); }
    internal static long Created(SafeProcessHandle h) {
      long created,exited,kernel,user; Require(GetProcessTimes(h,out created,out exited,out kernel,out user)); return created;
    }
    internal static int TokenInt(IntPtr token,int cls) {
      IntPtr p=Marshal.AllocHGlobal(4); try { int size; Require(GetTokenInformation(token,cls,p,4,out size)); Require(size==4); return Marshal.ReadInt32(p); }
      finally { Marshal.FreeHGlobal(p); }
    }
    internal static int Integrity(IntPtr token) {
      int size; GetTokenInformation(token,25,IntPtr.Zero,0,out size); Require(size>0 && size<65536);
      IntPtr p=Marshal.AllocHGlobal(size);
      try { Require(GetTokenInformation(token,25,p,size,out size)); IntPtr sid=Marshal.ReadIntPtr(p);
        byte count=Marshal.ReadByte(GetSidSubAuthorityCount(sid)); Require(count>0);
        return Marshal.ReadInt32(GetSidSubAuthority(sid,(uint)(count-1)));
      } finally { Marshal.FreeHGlobal(p); }
    }
    // Compte standard : utilisateur et session attendus, aucun groupe Administrateurs actif, jeton non élevé (classe 20),
    // intégrité moyenne (classe 25, 8192) ET type d'élévation « Default » (classe 18, TokenElevationTypeDefault = 1).
    // Sans ce dernier contrôle, un administrateur non élevé (approbation UAC : type Limited = 3, groupe Administrateurs en
    // refus seulement, que WindowsIdentity.Groups ne liste pas) passait pour un compte standard (contre-vérification de
    // la PR #13).
    internal static void StandardIdentity(SafeProcessHandle h,string expectedSid,int session) {
      IntPtr token; Require(OpenProcessToken(h,8,out token));
      try { using(WindowsIdentity identity=new WindowsIdentity(token)) {
          Require(identity.User!=null && identity.User.Value==expectedSid);
          foreach(IdentityReference group in identity.Groups) Require(group.Value!="S-1-5-32-544");
        }
        Require(TokenInt(token,12)==session && TokenInt(token,20)==0 && TokenInt(token,18)==1 && Integrity(token)==8192);
      } finally { CloseHandle(token); }
    }
    public static string WindowIdentity(long hwnd) {
      uint pid; Require(GetWindowThreadProcessId(new IntPtr(hwnd),out pid)!=0 && pid>0);
      using(SafeProcessHandle h=OpenProcess(0x101000,false,pid)) {
        Require(!h.IsInvalid && WaitForSingleObject(h,0)==258);
        long created=Created(h); uint again; Require(GetWindowThreadProcessId(new IntPtr(hwnd),out again)!=0 && again==pid);
        return pid.ToString(System.Globalization.CultureInfo.InvariantCulture)+":"+created.ToString(System.Globalization.CultureInfo.InvariantCulture);
      }
    }
    public static void CheckCurrentStandard() {
      using(Process current=Process.GetCurrentProcess()) using(WindowsIdentity id=WindowsIdentity.GetCurrent()) {
        Require(Environment.UserInteractive && current.SessionId>0 && id.User!=null);
        StandardIdentity(current.SafeHandle,id.User.Value,current.SessionId);
      }
    }
    // Le Process géré a déjà ouvert et retenu ce handle. Aucune recherche par nom ni par PID ici.
    public static bool KillHeld(Process process) {
      SafeProcessHandle h=process.SafeHandle;
      uint state=WaitForSingleObject(h,0); Require(state==0 || state==258);
      if(state==0) return true;
      return TerminateProcess(h,3) && WaitForSingleObject(h,5000)==0;
    }
  }
  public sealed class Lifetime : IDisposable {
    private JobHandle job;
    private bool disposed;
    private SafeProcessHandle excel;
    public bool ExcelIdentified { get; private set; }
    public bool ExcelAssigned { get; private set; }
    public bool Closed { get; private set; }
    public long ExcelCreation { get; private set; }
    public uint ExcelPid { get; private set; }
    public Lifetime() {
      job=Native.CreateJobObjectW(IntPtr.Zero,null); Native.Require(!job.IsInvalid);
      Native.Extended v=new Native.Extended(); v.basic.flags=0x2000; // KILL_ON_JOB_CLOSE, sans sortie du Job (breakaway).
      if(!Native.SetInformationJobObject(job,9,ref v,Marshal.SizeOf(typeof(Native.Extended)))) { job.Dispose(); Native.Require(false); }
    }
    public void AddWorker(Process process) { Native.Require(Native.AssignProcessToJobObject(job,process.SafeHandle)); }
    public void BindExcel(long hwnd,uint claimedPid,long claimedCreation,long earliest,string executable) {
      Native.Require(excel==null);
      uint pid; Native.Require(Native.GetWindowThreadProcessId(new IntPtr(hwnd),out pid)!=0 && pid==claimedPid);
      SafeProcessHandle candidate=Native.OpenProcess(0x101101,false,pid); // Requête, synchronisation, quota et fin.
      bool owned=false;
      try {
        Native.Require(!candidate.IsInvalid && Native.WaitForSingleObject(candidate,0)==258);
        long created=Native.Created(candidate);
        Native.Require(created==claimedCreation && created>=earliest && created<=DateTime.UtcNow.ToFileTimeUtc());
        StringBuilder image=new StringBuilder(32768); uint length=(uint)image.Capacity;
        Native.Require(Native.QueryFullProcessImageNameW(candidate,0,image,ref length));
        Native.Require(String.Equals(Path.GetFullPath(image.ToString()),Path.GetFullPath(executable),StringComparison.OrdinalIgnoreCase));
        using(WindowsIdentity id=WindowsIdentity.GetCurrent()) using(Process current=Process.GetCurrentProcess()) {
          Native.Require(id.User!=null); Native.StandardIdentity(candidate,id.User.Value,current.SessionId);
        }
        uint again; Native.Require(Native.GetWindowThreadProcessId(new IntPtr(hwnd),out again)!=0 && again==pid);
        excel=candidate; owned=true; ExcelIdentified=true; ExcelCreation=created; ExcelPid=pid;
        // Si le rattachement échoue, le handle désormais vérifié est gardé : le nettoyage ne termine que cette instance.
        Native.Require(Native.AssignProcessToJobObject(job,excel)); ExcelAssigned=true;
      } finally { if(!owned) candidate.Dispose(); }
    }
    public bool ExcelExited { get { return excel!=null && Native.WaitForSingleObject(excel,0)==0; } }
    public uint ActiveCount {
      get { Native.Accounting a; Native.Require(Native.QueryInformationJobObject(job,1,out a,Marshal.SizeOf(typeof(Native.Accounting)),IntPtr.Zero)); return a.active; }
    }
    public bool Empty { get { return ActiveCount==0; } }
    public bool StopAndWait(int milliseconds) {
      Native.Require(milliseconds>=0 && milliseconds<=10000);
      bool ok=Native.TerminateJobObject(job,3);
      if(excel!=null && !ExcelAssigned && !ExcelExited) ok=Native.TerminateProcess(excel,3) && ok;
      Stopwatch sw=Stopwatch.StartNew();
      while(sw.ElapsedMilliseconds<milliseconds) { if(Empty && (excel==null || ExcelExited)) return ok; Thread.Sleep(25); }
      return false;
    }
    public void Dispose() {
      if(disposed) return; disposed=true;
      if(excel!=null && !ExcelAssigned && !ExcelExited) Native.TerminateProcess(excel,3);
      job.Dispose(); // Dernier handle du Job : fin des processus rattachés, même si le superviseur s'arrête.
      if(excel!=null) excel.Dispose(); Closed=job.NativeCloseSucceeded;
    }
  }
  // Vidange sans garder les données et sans bloquer un enfant sur un tube stdout/stderr plein.
  public sealed class BoundedDrain {
    private long bytes; public long Bytes { get { return Interlocked.Read(ref bytes); } }
    public Task Done { get; private set; }
    public BoundedDrain(Stream stream) { Done=Task.Run(async delegate {
      byte[] buffer=new byte[4096]; int n;
      while((n=await stream.ReadAsync(buffer,0,buffer.Length))!=0) Interlocked.Add(ref bytes,n);
    }); }
  }
}
