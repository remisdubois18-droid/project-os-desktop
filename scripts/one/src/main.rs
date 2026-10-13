//! Project OS ONE component. All document input is untrusted binary stdin.
//! onenote_parser is the sole binary reader. No paths are accepted from the host/file.
mod limits;
use onenote_parser::{FileSystem, Parser};
use onenote_parser::contents::{Content, OutlineElement, OutlineItem};
use onenote_parser::page::PageContent;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::io::{self, Read, Write};
use std::sync::atomic::{AtomicUsize, Ordering};
use typed_path::{TypedPath, TypedPathBuf};

const PROTOCOL: &str = "project-os-one/1";
const REVISION: &str = "fa4d7a044324af3bfe68727704a9789a08b36a3c";
static FS_CALLS: AtomicUsize = AtomicUsize::new(0);

#[derive(Clone, Copy)]
struct DenyFs;
fn denied<T>() -> io::Result<T> {
    FS_CALLS.fetch_add(1, Ordering::Relaxed);
    Err(io::Error::new(io::ErrorKind::PermissionDenied, "external filesystem access denied"))
}
impl FileSystem for DenyFs {
    fn is_directory(&self, _: TypedPath) -> io::Result<bool> { denied() }
    fn read_dir(&self, _: TypedPath) -> io::Result<Vec<TypedPathBuf>> { denied() }
    fn read_file(&self, _: TypedPath) -> io::Result<Vec<u8>> { denied() }
    fn write_file(&self, _: TypedPath, _: &[u8]) -> io::Result<()> { denied() }
    fn stream_to_file(&self, _: TypedPath, _: &mut dyn Read) -> io::Result<()> { denied() }
    fn make_dir(&self, _: TypedPath) -> io::Result<()> { denied() }
    fn canonicalize(&self, _: TypedPath) -> io::Result<TypedPathBuf> { denied() }
    fn exists(&self, _: TypedPath) -> io::Result<bool> { denied() }
    fn open_file(&self, _: TypedPath) -> io::Result<std::sync::Arc<dyn onenote_parser::fs::FileSource>> { denied() }
}

#[derive(Clone, Copy)]
struct Limits { input: usize, pages: usize, blocks: usize, text: usize, output: usize, depth: usize, nodes: usize }
const LIMITS: Limits = Limits { input:16*1024*1024, pages:256, blocks:10_000, text:1024*1024, output:8*1024*1024, depth:64, nodes:100_000 };
type Outcome<T> = Result<T, &'static str>;
const BLOCKING: &[&str] = &["UNKNOWN_CONTENT", "PARSER_WARNING_DETAILS_WITHHELD", "INK_NOT_RENDERED",
    "EMBEDDED_INK_NOT_RENDERED", "INK_RECOGNITION_NOT_RENDERED", "MATH_NOT_RENDERED"];

struct Extractor {
    limits: Limits, blocks: usize, bytes: usize, visited: usize,
    losses: BTreeMap<(&'static str, Option<usize>), usize>, page: Option<usize>,
}
impl Extractor {
    fn loss(&mut self, kind: &'static str, count: usize) -> Outcome<()> {
        if count != 0 {
            let n = self.losses.entry((kind, self.page)).or_insert(0);
            *n = n.checked_add(count).ok_or("NODE_LIMIT")?;
            if *n > self.limits.nodes { return Err("NODE_LIMIT"); }
        }
        Ok(())
    }
    fn visit(&mut self, depth: usize) -> Outcome<()> {
        self.visited = self.visited.checked_add(1).ok_or("NODE_LIMIT")?;
        if depth > self.limits.depth { return Err("DEPTH_LIMIT"); }
        if self.visited > self.limits.nodes { return Err("NODE_LIMIT"); }
        Ok(())
    }
    fn text(&mut self, text: &str, out: &mut Vec<Value>) -> Outcome<()> {
        self.blocks = self.blocks.checked_add(1).ok_or("BLOCK_LIMIT")?;
        self.bytes = self.bytes.checked_add(text.len()).ok_or("TEXT_LIMIT")?;
        if self.blocks > self.limits.blocks { return Err("BLOCK_LIMIT"); }
        if self.bytes > self.limits.text { return Err("TEXT_LIMIT"); }
        out.push(json!({"kind":"paragraph","text":text}));
        Ok(())
    }
    fn items(&mut self, items: &[OutlineItem], out: &mut Vec<Value>, depth: usize) -> Outcome<()> {
        for item in items {
            self.visit(depth)?;
            match item {
                OutlineItem::Group(g) => self.items(g.outlines(), out, depth + 1)?,
                OutlineItem::Element(e) => self.element(e, out, depth + 1)?,
            }
        }
        Ok(())
    }
    fn element(&mut self, element: &OutlineElement, out: &mut Vec<Value>, depth: usize) -> Outcome<()> {
        self.visit(depth)?;
        self.loss("LIST_FORMATTING_NOT_RENDERED", element.list_contents().len())?;
        for content in element.contents() {
            self.visit(depth + 1)?;
            match content {
                Content::RichText(r) => {
                    self.text(r.text(), out)?;
                    self.loss("LINK_TARGETS_NOT_ACTIVATED", r.hyperlinks().len())?;
                    self.loss("EMBEDDED_INK_NOT_RENDERED", r.embedded_objects().len())?;
                    self.loss("MATH_NOT_RENDERED", r.math_inline_objects().len())?;
                    self.loss("TAGS_NOT_RENDERED", r.note_tags().len())?;
                }
                Content::Table(t) => {
                    self.loss("TABLE_LAYOUT_FLATTENED", 1)?;
                    for row in t.contents() {
                        self.visit(depth + 1)?;
                        for cell in row.contents() {
                            self.visit(depth + 2)?;
                            for element in cell.contents() { self.element(element, out, depth + 3)?; }
                        }
                    }
                }
                Content::Image(_) => self.loss("IMAGE_NOT_RENDERED", 1)?,
                Content::EmbeddedFile(_) => self.loss("ATTACHMENT_NOT_EXTRACTED", 1)?,
                Content::Ink(_) => self.loss("INK_NOT_RENDERED", 1)?,
                Content::Unknown => self.loss("UNKNOWN_CONTENT", 1)?,
            }
        }
        self.items(element.children(), out, depth + 1)
    }
    fn loss_json(&self, blocking_only: bool) -> Vec<Value> {
        self.losses.iter().filter(|((kind, _), _)| !blocking_only || BLOCKING.contains(kind))
            .map(|((kind, page), count)| {
                let mut loss = json!({"kind":kind,"count":count});
                if let Some(index) = page { loss["pageIndex"] = json!(index); }
                loss
            }).collect()
    }
}

fn read_section(input: &[u8], limits: Limits) -> Outcome<Value> {
    if input.len() > limits.input { return Err("INPUT_LIMIT"); }
    let section = Parser::new_with_fs(DenyFs).parse_section_buffer(input, TypedPath::derive("input.one"))
        .map_err(|_| "UNREADABLE_OR_UNSUPPORTED_SECTION")?;
    let mut extract = Extractor { limits, blocks:0, bytes:0, visited:0, losses:BTreeMap::new(), page:None };
    extract.loss("PARSER_WARNING_DETAILS_WITHHELD", section.report().warnings().len())?;
    extract.loss("RICH_FORMATTING_NOT_RENDERED", 1)?;
    let mut pages = Vec::new();
    for series in section.page_series() {
        for page in series.pages() {
            if pages.len() >= limits.pages { return Err("PAGE_LIMIT"); }
            extract.page = Some(pages.len());
            extract.visit(0)?;
            extract.loss("AUTHOR_METADATA_EXCLUDED", usize::from(page.author().is_some()))?;
            let mut blocks = Vec::new();
            if let Some(title) = page.title() {
                for outline in title.contents() { extract.items(outline.items(), &mut blocks, 0)?; }
            }
            for content in page.contents() {
                extract.visit(0)?;
                match content {
                    PageContent::Outline(o) => extract.items(o.items(), &mut blocks, 0)?,
                    PageContent::Image(_) => extract.loss("IMAGE_NOT_RENDERED", 1)?,
                    PageContent::EmbeddedFile(_) => extract.loss("ATTACHMENT_NOT_EXTRACTED", 1)?,
                    PageContent::Ink(_) => extract.loss("INK_NOT_RENDERED", 1)?,
                    PageContent::Unknown => extract.loss("UNKNOWN_CONTENT", 1)?,
                }
            }
            extract.loss("INK_RECOGNITION_NOT_RENDERED", usize::from(page.ink_recognition().is_some()))?;
            pages.push(json!({"index":pages.len(),"level":page.level(),"blocks":blocks}));
        }
    }
    let blocking = extract.loss_json(true);
    if !blocking.is_empty() { return Ok(failure("UNSUPPORTED_CONTENT", blocking)); }
    if pages.is_empty() { return Err("NO_READABLE_PAGES"); }
    Ok(json!({"protocol":PROTOCOL,"ok":true,"pages":pages,"losses":extract.loss_json(false),
        "stats":{"inputBytes":input.len(),"pages":pages.len(),"blocks":extract.blocks,"textBytes":extract.bytes}}))
}

fn failure(code: &str, losses: Vec<Value>) -> Value {
    json!({"protocol":PROTOCOL,"ok":false,"error":{"code":code},"losses":losses})
}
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
