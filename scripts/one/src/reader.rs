//! Lecture d'une section ONE : extraction bornée, partagée par le binaire natif (main.rs) et le module WebAssembly (wasm/).
//! Une seule source : le natif et le module appliquent les mêmes plafonds et rendent les mêmes codes d'erreur.
use onenote_parser::{FileSystem, Parser};
use onenote_parser::contents::{Content, OutlineElement, OutlineItem};
use onenote_parser::page::PageContent;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::io::{self, Read};
use std::sync::atomic::{AtomicUsize, Ordering};
use typed_path::{TypedPath, TypedPathBuf};

pub const PROTOCOL: &str = "project-os-one/1";
pub const REVISION: &str = "fa4d7a044324af3bfe68727704a9789a08b36a3c";
pub static FS_CALLS: AtomicUsize = AtomicUsize::new(0);

#[derive(Clone, Copy)]
pub struct DenyFs;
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
pub struct Limits { pub input: usize, pub pages: usize, pub blocks: usize, pub text: usize, pub output: usize, pub depth: usize, pub nodes: usize }
pub const LIMITS: Limits = Limits { input:16*1024*1024, pages:256, blocks:10_000, text:1024*1024, output:8*1024*1024, depth:64, nodes:100_000 };
pub type Outcome<T> = Result<T, &'static str>;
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

pub fn read_section(input: &[u8], limits: Limits) -> Outcome<Value> {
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

pub fn failure(code: &str, losses: Vec<Value>) -> Value {
    json!({"protocol":PROTOCOL,"ok":false,"error":{"code":code},"losses":losses})
}
