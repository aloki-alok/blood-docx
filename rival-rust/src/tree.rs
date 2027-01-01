use crate::html::unescape;
use quick_xml::events::Event;
use quick_xml::Reader;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Tag {
    Text, Other, Skip, Container, P, R, T, PPr, RPr, Tab, NoBreakHyphen, SoftHyphen, Hyperlink, FldChar, InstrText,
    Tbl, Tr, Tc, TrPr, TcPr, FootnoteReference, EndnoteReference, Br, BookmarkStart, AlternateContent, Fallback, Sdt,
    SdtContent, Pict, Drawing, ImageData, Del, Body, PStyle, RStyle, NumPr, Ilvl, NumId, VertAlign, B, I, Strike,
    TblHeader, GridSpan, VMerge, DocPr, HlinkClick, Graphic, GraphicData, PicPic, BlipFill, Blip, AbstractNum, Num, Lvl,
    NumFmt, AbstractNumId, NumStyleLink, Style, Name, Note, Relationship, TypeDefault, TypeOverride,
}

pub const NIL: u32 = u32::MAX;

pub struct Node<'a> {
    pub tag: Tag,
    pub raw: &'a [u8],
    pub first: u32,
    pub last: u32,
    pub next: u32,
}

pub struct Tree<'a> {
    input: &'a [u8],
    reader: Reader<&'a [u8]>,
    pub nodes: Vec<Node<'a>>,
    path: Vec<u32>,
    empty: bool,
}

fn tag_of(name: &[u8]) -> Tag {
    match name {
        b"w:p" => Tag::P, b"w:r" => Tag::R, b"w:t" => Tag::T, b"w:pPr" => Tag::PPr, b"w:rPr" => Tag::RPr, b"w:tab" => Tag::Tab,
        b"w:noBreakHyphen" => Tag::NoBreakHyphen, b"w:softHyphen" => Tag::SoftHyphen, b"w:hyperlink" => Tag::Hyperlink,
        b"w:fldChar" => Tag::FldChar, b"w:instrText" => Tag::InstrText, b"w:tbl" => Tag::Tbl, b"w:tr" => Tag::Tr, b"w:tc" => Tag::Tc,
        b"w:trPr" => Tag::TrPr, b"w:tcPr" => Tag::TcPr, b"w:footnoteReference" => Tag::FootnoteReference,
        b"w:endnoteReference" => Tag::EndnoteReference, b"w:br" => Tag::Br, b"w:bookmarkStart" => Tag::BookmarkStart,
        b"mc:AlternateContent" => Tag::AlternateContent, b"mc:Fallback" => Tag::Fallback, b"w:sdt" => Tag::Sdt,
        b"w:sdtContent" => Tag::SdtContent, b"w:pict" => Tag::Pict, b"w:drawing" => Tag::Drawing, b"v:imagedata" => Tag::ImageData,
        b"w:del" => Tag::Del, b"w:body" => Tag::Body, b"w:pStyle" => Tag::PStyle, b"w:rStyle" => Tag::RStyle, b"w:numPr" => Tag::NumPr,
        b"w:ilvl" => Tag::Ilvl, b"w:numId" => Tag::NumId, b"w:vertAlign" => Tag::VertAlign, b"w:b" => Tag::B, b"w:i" => Tag::I,
        b"w:strike" => Tag::Strike, b"w:tblHeader" => Tag::TblHeader, b"w:gridSpan" => Tag::GridSpan, b"w:vMerge" => Tag::VMerge,
        b"wp:docPr" => Tag::DocPr, b"a:hlinkClick" => Tag::HlinkClick, b"a:graphic" => Tag::Graphic, b"a:graphicData" => Tag::GraphicData,
        b"pic:pic" => Tag::PicPic, b"pic:blipFill" => Tag::BlipFill, b"a:blip" => Tag::Blip, b"w:abstractNum" => Tag::AbstractNum,
        b"w:num" => Tag::Num, b"w:lvl" => Tag::Lvl, b"w:numFmt" => Tag::NumFmt, b"w:abstractNumId" => Tag::AbstractNumId,
        b"w:numStyleLink" => Tag::NumStyleLink, b"w:style" => Tag::Style, b"w:name" => Tag::Name,
        b"w:footnote" | b"w:endnote" => Tag::Note, b"Relationship" => Tag::Relationship, b"Default" => Tag::TypeDefault,
        b"Override" => Tag::TypeOverride,
        b"w:ins" | b"w:object" | b"w:smartTag" | b"w:customXml" | b"w:moveTo" | b"w:txbxContent" | b"v:roundrect" | b"v:shape" | b"v:textbox"
        | b"wp:inline" | b"wp:anchor" | b"v:group" | b"v:rect" => Tag::Container,
        b"w:tblPr" | b"w:sectPr" | b"w:proofErr" => Tag::Skip,
        _ => Tag::Other,
    }
}

fn holds_properties(tag: Tag) -> bool {
    matches!(tag, Tag::RPr | Tag::PPr | Tag::TrPr | Tag::TcPr | Tag::Lvl | Tag::Style | Tag::AbstractNum)
}

pub type Broken = Box<dyn std::error::Error>;

impl<'a> Tree<'a> {
    pub fn open(raw: &'a [u8]) -> Tree<'a> {
        let raw = raw.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(raw);
        Tree { input: raw, reader: Reader::from_reader(raw), nodes: Vec::new(), path: Vec::new(), empty: false }
    }

    fn behind(&self, len: usize, closing: usize) -> &'a [u8] {
        let end = self.reader.buffer_position() as usize - closing;
        &self.input[end - len..end]
    }

    fn append(&mut self, parent: u32, tag: Tag, raw: &'a [u8]) -> u32 {
        let id = self.nodes.len() as u32;
        self.nodes.push(Node { tag, raw, first: NIL, last: NIL, next: NIL });
        if parent != NIL {
            let last = self.nodes[parent as usize].last;
            if last == NIL {
                self.nodes[parent as usize].first = id;
            } else {
                self.nodes[last as usize].next = id;
            }
            self.nodes[parent as usize].last = id;
        }
        id
    }

    pub fn step(&mut self) -> Result<Option<u32>, Broken> {
        loop {
            match self.reader.read_event()? {
                Event::Start(e) => {
                    let raw = self.behind(e.len(), 1);
                    return Ok(Some(self.start(e.name().as_ref(), raw, false)));
                }
                Event::Empty(e) => {
                    let raw = self.behind(e.len(), 2);
                    return Ok(Some(self.start(e.name().as_ref(), raw, true)));
                }
                Event::End(_) | Event::Eof => return Ok(None),
                _ => {}
            }
        }
    }

    fn start(&mut self, name: &[u8], raw: &'a [u8], empty: bool) -> u32 {
        self.empty = empty;
        self.append(NIL, tag_of(name), raw)
    }

    pub fn complete(&mut self, root: u32) -> Result<(), Broken> {
        if self.empty {
            return Ok(());
        }
        self.path.clear();
        self.path.push(root);
        while let Some(&parent) = self.path.last() {
            match self.reader.read_event()? {
                Event::Start(e) => {
                    let raw = self.behind(e.len(), 1);
                    let id = self.child_of(parent, tag_of(e.name().as_ref()), raw);
                    self.path.push(id);
                }
                Event::Empty(e) => {
                    let raw = self.behind(e.len(), 2);
                    self.child_of(parent, tag_of(e.name().as_ref()), raw);
                }
                Event::End(_) => {
                    self.path.pop();
                }
                Event::Text(e) => {
                    let end = self.reader.buffer_position() as usize;
                    self.text(parent, &self.input[end - e.len()..end]);
                }
                Event::GeneralRef(e) => {
                    let end = self.reader.buffer_position() as usize;
                    self.text(parent, &self.input[end - e.len() - 2..end]);
                }
                Event::Eof => return Err("the XML ends too early".into()),
                _ => {}
            }
        }
        Ok(())
    }

    fn child_of(&mut self, parent: u32, tag: Tag, raw: &'a [u8]) -> u32 {
        if parent == NIL || (tag == Tag::Other && holds_properties(self.nodes[parent as usize].tag)) {
            return NIL;
        }
        self.append(parent, tag, raw)
    }

    fn text(&mut self, parent: u32, raw: &'a [u8]) {
        if parent == NIL || !matches!(self.nodes[parent as usize].tag, Tag::T | Tag::InstrText) {
            return;
        }
        self.append(parent, Tag::Text, raw);
    }

    pub fn kids(&self, id: u32) -> Kids<'_, 'a> {
        Kids { tree: self, at: if id == NIL { NIL } else { self.nodes[id as usize].first } }
    }

    pub fn child(&self, id: u32, tag: Tag) -> u32 {
        self.kids(id).find(|&n| self.nodes[n as usize].tag == tag).unwrap_or(NIL)
    }

    pub fn attr(&self, id: u32, name: &[u8]) -> Option<std::borrow::Cow<'a, str>> {
        if id == NIL {
            return None;
        }
        let raw = self.nodes[id as usize].raw;
        let mut at = raw.iter().position(|b| b.is_ascii_whitespace())?;
        loop {
            at += raw[at..].iter().position(|b| !b.is_ascii_whitespace())?;
            let eq = at + memchr::memchr(b'=', &raw[at..])?;
            let open = eq + 1 + raw[eq + 1..].iter().position(|b| matches!(b, b'"' | b'\''))?;
            let close = open + 1 + memchr::memchr(raw[open], &raw[open + 1..])?;
            if raw[at..eq].trim_ascii_end() == name {
                return Some(unescape(&raw[open + 1..close]));
            }
            at = close + 1;
        }
    }

    pub fn val(&self, id: u32) -> Option<std::borrow::Cow<'a, str>> {
        self.attr(id, b"w:val")
    }

    pub fn recycle(&mut self) {
        self.nodes.clear();
    }
}

pub struct Kids<'t, 'a> {
    tree: &'t Tree<'a>,
    at: u32,
}

impl Iterator for Kids<'_, '_> {
    type Item = u32;
    fn next(&mut self) -> Option<u32> {
        if self.at == NIL {
            return None;
        }
        let id = self.at;
        self.at = self.tree.nodes[id as usize].next;
        Some(id)
    }
}
