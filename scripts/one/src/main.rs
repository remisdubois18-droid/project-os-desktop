//! Project OS ONE component. All document input is untrusted binary stdin.
//! onenote_parser is the sole binary reader. No paths are accepted from the host/file.
mod limits;
mod reader;
use reader::*;
#[cfg(test)]
use onenote_parser::FileSystem;
use serde_json::{json, Value};
use std::io::{self, Read, Write};
#[cfg(test)]
use std::sync::atomic::Ordering;
#[cfg(test)]
use typed_path::TypedPath;

fn emit(value: Value, max: usize) -> ! {
    let mut ok = value["ok"] == true;
    let mut bytes = serde_json::to_vec(&value).expect("fixed JSON types");
    if bytes.len() + 1 > max {
        bytes = serde_json::to_vec(&failure("OUTPUT_LIMIT", vec![])).expect("fixed JSON types");
        ok = false;
    }
    bytes.push(b'\n');
    if io::stdout().lock().write_all(&bytes).is_err() { std::process::exit(2); }
    std::process::exit(if ok { 0 } else { 2 });
}

fn main() {
    // Avoid panic diagnostics containing document-derived Debug strings.
    std::panic::set_hook(Box::new(|_| {}));
    let installed = match limits::install() {
        Ok(value) => value,
        Err(code) => emit(failure(code, vec![]), LIMITS.output),
    };
    let args: Vec<String> = std::env::args().skip(1).collect();
    #[cfg(feature = "test-probes")]
    if test_probe(&args) { return; }
    if args == ["--capabilities"] {
        emit(json!({"protocol":PROTOCOL,"ok":true,
            "engine":{"name":"onenote_parser","version":"2.0.0","revision":REVISION},
            "formats":["one"],"operations":["read-section"],
            "limits":{"inputBytes":LIMITS.input,"outputBytes":LIMITS.output,"pages":LIMITS.pages,
                "blocks":LIMITS.blocks,"textBytes":LIMITS.text,"depth":LIMITS.depth,"nodes":LIMITS.nodes},
            "osLimits":installed.report}), LIMITS.output);
    }
    let active = LIMITS;
    #[cfg(feature = "test-probes")]
    let active = test_limits(&args).unwrap_or(active);
    let test_read = false;
    #[cfg(feature = "test-probes")]
    let test_read = test_read || test_limits(&args).is_some();
    if args != ["--read-section"] && !test_read { std::process::exit(64); }
    let mut input = Vec::new();
    if io::stdin().take(active.input as u64 + 1).read_to_end(&mut input).is_err() {
        emit(failure("INPUT_IO", vec![]), LIMITS.output);
    }
    let result = read_section(&input, active).unwrap_or_else(|code| failure(code, vec![]));
    emit(result, active.output);
}

#[cfg(feature = "test-probes")]
fn test_probe(args: &[String]) -> bool {
    match args.first().map(String::as_str) {
        Some("--test-cpu") => loop { std::hint::black_box(0_u64.wrapping_add(1)); },
        Some("--test-memory") => {
            let mut chunks = Vec::new();
            loop { chunks.push(vec![1_u8; 16*1024*1024]); std::hint::black_box(&chunks); }
        }
        #[cfg(windows)]
        Some("--test-child") if args.len() == 1 => {
            // The same executable is a positive control outside this Job. No shell,
            // arbitrary program, breakaway flag or repeated child creation is used.
            let child = std::process::Command::new(std::env::current_exe().expect("test executable"))
                .arg("--capabilities").stdin(std::process::Stdio::null()).output();
            let result = match child {
                Ok(output) => json!({"created":true,"errorCode":null,"exitCode":output.status.code(),
                    "succeeded":output.status.success(),"stdoutBytes":output.stdout.len(),"stderrBytes":output.stderr.len()}),
                Err(error) => json!({"created":false,"errorCode":error.raw_os_error(),"exitCode":null,
                    "succeeded":false,"stdoutBytes":0,"stderrBytes":0}),
            };
            emit(json!({"protocol":"project-os-one-test-child/1","ok":true,"child":result}), LIMITS.output);
        }
        _ => false,
    }
}

// Test-only reductions exercise the same extraction path; no quota can be increased.
// This feature is never enabled in build.mjs and is absent from the shipped executable.
#[cfg(feature = "test-probes")]
fn test_limits(args: &[String]) -> Option<Limits> {
    if args.len() != 3 || args[0] != "--test-read" { return None; }
    let mut limit = LIMITS;
    let value = args[2].parse::<usize>().ok()?;
    let target = match args[1].as_str() {
        "input" => &mut limit.input, "pages" => &mut limit.pages, "blocks" => &mut limit.blocks,
        "text" => &mut limit.text, "depth" => &mut limit.depth, "nodes" => &mut limit.nodes,
        "output" if value >= 256 => &mut limit.output,
        _ => return None,
    };
    *target = (*target).min(value);
    Some(limit)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_filesystem_operation_is_denied() {
        let fs = DenyFs;
        let p = TypedPath::derive("/fictional-marker");
        macro_rules! denied_call { ($e:expr) => { assert_eq!($e.err().unwrap().kind(), io::ErrorKind::PermissionDenied); }; }
        denied_call!(fs.is_directory(p));
        denied_call!(fs.read_dir(p));
        denied_call!(fs.read_file(p));
        denied_call!(fs.write_file(p, b"must not be written"));
        denied_call!(fs.stream_to_file(p, &mut io::Cursor::new(b"must not be written")));
        denied_call!(fs.make_dir(p));
        denied_call!(fs.canonicalize(p));
        denied_call!(fs.exists(p));
        denied_call!(fs.open_file(p));
        assert_eq!(FS_CALLS.load(Ordering::Relaxed), 9);
    }
}
