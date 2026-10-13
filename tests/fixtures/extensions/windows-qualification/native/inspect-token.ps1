# Read-only observer. No injection, remote memory write, privilege adjustment or remote thread.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][int]$TargetPid)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
public static class X4TokenObserver {
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr h);
  [DllImport("advapi32.dll", SetLastError=true)] static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr t);
  [DllImport("advapi32.dll", SetLastError=true)] static extern bool GetTokenInformation(IntPtr t, int c, IntPtr b, int n, out int needed);
  [DllImport("advapi32.dll")] static extern bool IsTokenRestricted(IntPtr t);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool IsProcessInJob(IntPtr p, IntPtr job, out bool result);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetProcessMitigationPolicy(IntPtr p, int policy, out uint flags, IntPtr size);
  [DllImport("advapi32.dll")] static extern IntPtr GetSidSubAuthorityCount(IntPtr sid);
  [DllImport("advapi32.dll")] static extern IntPtr GetSidSubAuthority(IntPtr sid, uint index);
  [StructLayout(LayoutKind.Sequential)] struct SidAttributes { public IntPtr sid; public uint attributes; }
  public sealed class Result {
    public int pid; public string created; public string token; public uint integrity; public bool restricted;
    public bool elevated; public bool admin; public bool inJob; public bool appContainer; public int restrictedSids;
    public uint dynamicCode; public uint signaturePolicy; public uint childPolicy; public uint cfg;
  }
  static IntPtr Info(IntPtr token, int c) {
    int size; GetTokenInformation(token, c, IntPtr.Zero, 0, out size);
    if (size <= 0 || size > 1048576) throw new InvalidOperationException("TOKEN_QUERY_SIZE");
    IntPtr memory = Marshal.AllocHGlobal(size);
    if (!GetTokenInformation(token, c, memory, size, out size)) { Marshal.FreeHGlobal(memory); throw new InvalidOperationException("TOKEN_QUERY_FAILED"); }
    return memory;
  }
  static int Number(IntPtr token, int c) { IntPtr b = Info(token,c); try { return Marshal.ReadInt32(b); } finally { Marshal.FreeHGlobal(b); } }
  static uint Mitigation(IntPtr process, int policy) {
    uint flags; if (!GetProcessMitigationPolicy(process,policy,out flags,(IntPtr)4)) throw new InvalidOperationException("MITIGATION_QUERY_FAILED"); return flags;
  }
  public static Result Read(int pid) {
    IntPtr p = OpenProcess(0x1400,false,pid); if (p == IntPtr.Zero) throw new InvalidOperationException("PROCESS_QUERY_FAILED");
    IntPtr t = IntPtr.Zero;
    try {
      if (!OpenProcessToken(p,0x0008,out t)) throw new InvalidOperationException("TOKEN_OPEN_FAILED");
      var r = new Result(); r.pid=pid; r.created=Process.GetProcessById(pid).StartTime.ToUniversalTime().ToFileTimeUtc().ToString();
      IntPtr b=Info(t,25);
      try { IntPtr sid=Marshal.ReadIntPtr(b); byte count=Marshal.ReadByte(GetSidSubAuthorityCount(sid)); if(count==0) throw new InvalidOperationException("INTEGRITY_INVALID"); r.integrity=(uint)Marshal.ReadInt32(GetSidSubAuthority(sid,(uint)(count-1))); } finally { Marshal.FreeHGlobal(b); }
      b=Info(t,10); try { r.token=((uint)Marshal.ReadInt32(b,4)).ToString("x")+":"+((uint)Marshal.ReadInt32(b,0)).ToString("x"); } finally { Marshal.FreeHGlobal(b); }
      r.restricted=IsTokenRestricted(t); r.elevated=Number(t,20)!=0; r.appContainer=Number(t,29)!=0; r.restrictedSids=Number(t,11);
      // SID groups are inspected read-only; deny-only Administrators membership does not count as enabled.
      b=Info(t,2);
      try {
        int count=Marshal.ReadInt32(b); int offset=IntPtr.Size==8?8:4; int stride=Marshal.SizeOf(typeof(SidAttributes));
        for(int n=0;n<count;n++) { var v=(SidAttributes)Marshal.PtrToStructure(IntPtr.Add(b,offset+n*stride),typeof(SidAttributes));
          if(new SecurityIdentifier(v.sid).IsWellKnown(WellKnownSidType.BuiltinAdministratorsSid) && (v.attributes&4)!=0 && (v.attributes&16)==0) r.admin=true;
        }
      } finally { Marshal.FreeHGlobal(b); }
      if(!IsProcessInJob(p,IntPtr.Zero,out r.inJob)) throw new InvalidOperationException("JOB_QUERY_FAILED");
      r.dynamicCode=Mitigation(p,2); r.signaturePolicy=Mitigation(p,8); r.childPolicy=Mitigation(p,13); r.cfg=Mitigation(p,7);
      return r;
    } finally { if(t!=IntPtr.Zero) CloseHandle(t); CloseHandle(p); }
  }
}
'@
try { [X4TokenObserver]::Read($TargetPid) | ConvertTo-Json -Compress }
catch { [Console]::Error.WriteLine('WIN_X4_TOKEN_OBSERVATION_FAILED'); exit 2 }
