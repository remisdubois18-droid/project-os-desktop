//! Resource quotas installed before reading stdin or entering the parser.
//! These quotas are not a filesystem/network sandbox.
use serde_json::{Value, json};

pub const MEMORY: u64 = 512 * 1024 * 1024;
pub const CPU: u64 = 5;

pub struct Installed {
    pub report: Value,
    #[cfg(windows)]
    _job: windows_sys::Win32::Foundation::HANDLE,
}

#[cfg(target_os = "linux")]
pub fn install() -> Result<Installed, &'static str> {
    fn set(resource: libc::__rlimit_resource_t, ceiling: u64) -> Result<u64, &'static str> {
        let mut old = libc::rlimit { rlim_cur: 0, rlim_max: 0 };
        // SAFETY: valid pointers to initialized rlimit values, constant supported resources.
        if unsafe { libc::getrlimit(resource, &mut old) } != 0 { return Err("LIMITS_UNAVAILABLE"); }
        let effective = ceiling.min(old.rlim_cur).min(old.rlim_max);
        let next = libc::rlimit { rlim_cur: effective, rlim_max: effective };
        if unsafe { libc::setrlimit(resource, &next) } != 0 { return Err("LIMITS_UNAVAILABLE"); }
        let mut actual = old;
        if unsafe { libc::getrlimit(resource, &mut actual) } != 0 || actual.rlim_cur != effective || actual.rlim_max != effective {
            return Err("LIMITS_UNAVAILABLE");
        }
        Ok(effective)
    }
    let memory = set(libc::RLIMIT_AS, MEMORY)?;
    let cpu = set(libc::RLIMIT_CPU, CPU)?;
    set(libc::RLIMIT_CORE, 0)?;
    Ok(Installed { report: json!({"installed":true,"kind":"posix-rlimit",
        "memoryBytes":memory,"cpuSeconds":cpu}) })
}

#[cfg(windows)]
pub fn install() -> Result<Installed, &'static str> {
    use windows_sys::Win32::Foundation::{CloseHandle, FALSE};
    use windows_sys::Win32::System::JobObjects::*;
    use windows_sys::Win32::System::Threading::GetCurrentProcess;
    use std::mem::{size_of, zeroed};
    // SAFETY: documented Win32 APIs, non-inheritable unnamed Job, initialized structures,
    // checked return values. The handle remains open until process exit.
    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job.is_null() { return Err("LIMITS_UNAVAILABLE"); }
        let result = (|| {
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = zeroed();
            let flags = JOB_OBJECT_LIMIT_PROCESS_MEMORY | JOB_OBJECT_LIMIT_PROCESS_TIME |
                JOB_OBJECT_LIMIT_ACTIVE_PROCESS | JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            info.BasicLimitInformation.LimitFlags = flags;
            info.BasicLimitInformation.PerProcessUserTimeLimit = CPU as i64 * 10_000_000;
            info.BasicLimitInformation.ActiveProcessLimit = 1;
            info.ProcessMemoryLimit = MEMORY as usize;
            if SetInformationJobObject(job, JobObjectExtendedLimitInformation,
                &info as *const _ as *const _, size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32) == 0 {
                return Err("LIMITS_UNAVAILABLE");
            }
            if AssignProcessToJobObject(job, GetCurrentProcess()) == 0 { return Err("LIMITS_UNAVAILABLE"); }
            let mut joined = FALSE;
            if IsProcessInJob(GetCurrentProcess(), job, &mut joined) == 0 || joined == FALSE { return Err("LIMITS_UNAVAILABLE"); }
            let mut actual: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = zeroed();
            if QueryInformationJobObject(job, JobObjectExtendedLimitInformation,
                &mut actual as *mut _ as *mut _, size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
                std::ptr::null_mut()) == 0 || actual.BasicLimitInformation.LimitFlags & flags != flags ||
                actual.ProcessMemoryLimit != MEMORY as usize || actual.BasicLimitInformation.ActiveProcessLimit != 1 ||
                actual.BasicLimitInformation.PerProcessUserTimeLimit != CPU as i64 * 10_000_000 {
                return Err("LIMITS_UNAVAILABLE");
            }
            Ok(Installed { _job: job, report: json!({"installed":true,"kind":"windows-job-object",
                "memoryBytes":MEMORY,"cpuSeconds":CPU}) })
        })();
        if result.is_err() { CloseHandle(job); }
        result
    }
}

#[cfg(not(any(target_os = "linux", windows)))]
pub fn install() -> Result<Installed, &'static str> { Err("LIMITS_UNAVAILABLE") }
