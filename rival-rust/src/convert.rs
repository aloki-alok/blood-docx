use crate::html::{fresh, joined, unescape, Elem, Html};
use crate::tree::{Broken, Tag, Tree, NIL};
use base64::Engine;
use std::cell::RefCell;
use std::collections::HashMap;
use std::io::{Cursor, Read};

type Archive<'a> = zip::ZipArchive<Cursor<&'a [u8]>>;
type Path = &'static [(&'static [&'static str], bool)];

const OFFICE: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const P: Path = &[(&["p"], true)];
const UL: Path = &[(&["ul"], false), (&["li"], true)];
const OL: Path = &[(&["ol"], false), (&["li"], true)];
const ANY: (&[&str], bool) = (&["ul", "ol"], false);
const LI: (&[&str], bool) = (&["li"], false);
const LAST: (&[&str], bool) = (&["li"], true);
const U: (&[&str], bool) = (&["ul"], false);
const O: (&[&str], bool) = (&["ol"], false);
const UNORDERED: [Path; 5] = [UL, &[ANY, LI, U, LAST], &[ANY, LI, ANY, LI, U, LAST], &[ANY, LI, ANY, LI, ANY, LI, U, LAST], &[ANY, LI, ANY, LI, ANY, LI, ANY, LI, U, LAST]];
const ORDERED: [Path; 5] = [OL, &[ANY, LI, O, LAST], &[ANY, LI, ANY, LI, O, LAST], &[ANY, LI, ANY, LI, ANY, LI, O, LAST], &[ANY, LI, ANY, LI, ANY, LI, ANY, LI, O, LAST]];
const HEADINGS: [Path; 6] = [&[(&["h1"], true)], &[(&["h2"], true)], &[(&["h3"], true)], &[(&["h4"], true)], &[(&["h5"], true)], &[(&["h6"], true)]];

#[derive(Clone, Copy)]
struct Level {
    ordered: bool,
    level: usize,
}

#[derive(Default)]
struct Styles {
    paragraph: HashMap<String, Option<String>>,
    run: HashMap<String, Option<String>>,
    numbering: HashMap<String, Option<String>>,
}

#[derive(Default)]
struct Numbering {
    nums: HashMap<String, String>,
    levels: HashMap<(String, String), Level>,
    links: HashMap<String, String>,
    by_style: HashMap<String, Level>,
}

struct Env<'a> {
    styles: Styles,
    numbering: Numbering,
    types: HashMap<String, String>,
    zip: RefCell<Archive<'a>>,
}

enum Field {
    Begin,
    Link(String, bool),
    Unknown,
}

#[derive(Default)]
struct Conv {
    html: Html,
    notes: Vec<(bool, String)>,
    note_count: usize,
    fields: Vec<Field>,
    instruction: String,
    extras: Vec<Vec<u32>>,
    deleted: Vec<u32>,
    header: bool,
    paragraph_rules: HashMap<(String, Option<(usize, bool)>), Path>,
}

type Rels = HashMap<String, String>;

fn part(zip: &mut Archive, name: &str) -> Result<Vec<u8>, Broken> {
    let Ok(mut file) = zip.by_name(name) else { return Ok(Vec::new()) };
    let mut out = Vec::with_capacity(file.size() as usize);
    file.read_to_end(&mut out)?;
    Ok(out)
}

fn each(raw: &[u8], mut f: impl FnMut(&Tree, u32)) -> Result<(), Broken> {
    let mut t = Tree::open(raw);
    if t.step()?.is_none() {
        return Ok(());
    }
    while let Some(id) = t.step()? {
        t.complete(id)?;
        f(&t, id);
        t.recycle();
    }
    Ok(())
}

fn own(v: Option<std::borrow::Cow<str>>) -> Option<String> {
    v.map(|v| v.into_owned())
}

fn read_styles(raw: &[u8]) -> Result<Styles, Broken> {
    let mut out = Styles::default();
    each(raw, |t, id| {
        if t.nodes[id as usize].tag != Tag::Style {
            return;
        }
        let style = own(t.attr(id, b"w:styleId")).unwrap_or_default();
        let name = own(t.val(t.child(id, Tag::Name)));
        match t.attr(id, b"w:type").as_deref() {
            Some("paragraph") => { out.paragraph.entry(style).or_insert(name); }
            Some("character") => { out.run.entry(style).or_insert(name); }
            Some("numbering") => {
                let num = own(t.val(t.child(t.child(t.child(id, Tag::PPr), Tag::NumPr), Tag::NumId)));
                out.numbering.entry(style).or_insert(num);
            }
            _ => {}
        }
    })?;
    Ok(out)
}

fn read_numbering(raw: &[u8]) -> Result<Numbering, Broken> {
    let mut out = Numbering::default();
    each(raw, |t, id| match t.nodes[id as usize].tag {
        Tag::AbstractNum => {
            let key = own(t.attr(id, b"w:abstractNumId")).unwrap_or_default();
            if let Some(link) = t.val(t.child(id, Tag::NumStyleLink)) {
                out.links.insert(key.clone(), link.into_owned());
            }
            for c in t.kids(id).filter(|&c| t.nodes[c as usize].tag == Tag::Lvl) {
                let index = own(t.attr(c, b"w:ilvl")).unwrap_or_else(|| "0".into());
                let level = Level { ordered: t.val(t.child(c, Tag::NumFmt)).as_deref() != Some("bullet"), level: index.parse().unwrap_or(99) };
                if let Some(style) = t.val(t.child(c, Tag::PStyle)) {
                    out.by_style.insert(style.into_owned(), level);
                }
                out.levels.insert((key.clone(), index), level);
            }
        }
        Tag::Num => {
            let num = own(t.attr(id, b"w:numId")).unwrap_or_default();
            out.nums.insert(num, own(t.val(t.child(id, Tag::AbstractNumId))).unwrap_or_default());
        }
        _ => {}
    })?;
    Ok(out)
}

impl Env<'_> {
    fn level(&self, num: &str, level: &str) -> Option<Level> {
        let mut key = self.numbering.nums.get(num)?;
        for _ in 0..64 {
            let Some(link) = self.numbering.links.get(key) else { break };
            key = self.numbering.nums.get(self.styles.numbering.get(link)?.as_ref()?)?;
        }
        self.numbering.levels.get(&(key.clone(), level.to_string())).copied()
    }
}

fn read_rels(raw: &[u8]) -> Result<(Rels, Vec<(String, String)>), Broken> {
    let (mut by_id, mut by_type) = (HashMap::new(), Vec::new());
    each(raw, |t, id| {
        let target = own(t.attr(id, b"Target")).unwrap_or_default();
        by_type.push((own(t.attr(id, b"Type")).unwrap_or_default(), target.clone()));
        by_id.insert(own(t.attr(id, b"Id")).unwrap_or_default(), target);
    })?;
    Ok((by_id, by_type))
}

fn on(t: &Tree, props: u32, tag: Tag) -> bool {
    let id = t.child(props, tag);
    id != NIL && !matches!(t.val(id).as_deref(), Some("false" | "0"))
}

fn heading(id: &str, name: Option<&str>) -> Option<Path> {
    if let Some(n) = id.strip_prefix("Heading").and_then(|n| n.parse::<usize>().ok()).filter(|n| (1..=6).contains(n)) {
        return Some(HEADINGS[n - 1]);
    }
    let upper = name?.to_uppercase();
    let n = upper.strip_prefix("HEADING ").and_then(|n| n.parse::<usize>().ok()).filter(|n| (1..=6).contains(n))?;
    Some(HEADINGS[n - 1])
}

fn paragraph_path(id: &str, name: Option<&str>, list: Option<(usize, bool)>) -> Path {
    if let Some(path) = heading(id, name) {
        return path;
    }
    if id == "Heading" || name.is_some_and(|n| n.eq_ignore_ascii_case("Heading")) {
        return HEADINGS[0];
    }
    let plain = ["footnote text", "endnote text", "annotation text", "Footnote", "Endnote"];
    if name.is_some_and(|n| plain.iter().any(|p| n.eq_ignore_ascii_case(p))) {
        return P;
    }
    match list {
        Some((level, true)) if level < 5 => ORDERED[level],
        Some((level, false)) if level < 5 => UNORDERED[level],
        _ => P,
    }
}

fn children(env: &Env, t: &Tree, rels: &Rels, c: &mut Conv, id: u32) {
    for n in t.kids(id) {
        walk(env, t, rels, c, n);
    }
}

fn paragraph(env: &Env, t: &Tree, rels: &Rels, c: &mut Conv, id: u32) {
    let props = t.child(id, Tag::PPr);
    if t.child(t.child(props, Tag::RPr), Tag::Del) != NIL {
        c.deleted.extend(t.kids(id));
        return;
    }
    let carried = std::mem::take(&mut c.deleted);
    let style = own(t.val(t.child(props, Tag::PStyle))).unwrap_or_default();
    let num = t.child(props, Tag::NumPr);
    let (level, num_id) = (t.val(t.child(num, Tag::Ilvl)), t.val(t.child(num, Tag::NumId)));
    let list = match (&level, &num_id) {
        (Some(l), Some(n)) => env.level(n, l),
        _ => env.numbering.by_style.get(&style).copied().or_else(|| num_id.as_ref().and_then(|n| env.level(n, "0"))),
    }
    .map(|l| (l.level, l.ordered));
    let name = env.styles.paragraph.get(&style).and_then(|n| n.as_deref());
    let path = *c.paragraph_rules.entry((style.clone(), list)).or_insert_with(|| paragraph_path(&style, name, list));
    c.extras.push(Vec::new());
    for &(tags, is_fresh) in path {
        c.html.open(Elem { tags, attrs: Vec::new(), fresh: is_fresh });
    }
    for n in carried {
        walk(env, t, rels, c, n);
    }
    children(env, t, rels, c, id);
    for _ in path {
        c.html.close();
    }
    for n in c.extras.pop().unwrap_or_default() {
        children(env, t, rels, c, n);
    }
}

fn read_instruction(s: &str) -> Field {
    let Some(rest) = s.trim_start().strip_prefix("HYPERLINK").filter(|r| r.starts_with(char::is_whitespace)) else { return Field::Unknown };
    let rest = rest.trim_start();
    let (rest, anchor) = match rest.strip_prefix("\\l") {
        Some(after) if after.starts_with(char::is_whitespace) => (after.trim_start(), true),
        _ => (rest, false),
    };
    if let Some(quoted) = rest.strip_prefix('"') {
        if let Some(end) = quoted.rfind('"') {
            return Field::Link(quoted[..end].to_string(), anchor);
        }
    }
    match rest.split_whitespace().next() {
        Some(word) if !word.starts_with('\\') => Field::Link(word.to_string(), anchor),
        _ => Field::Unknown,
    }
}

fn text_of(t: &Tree, id: u32) -> String {
    t.kids(id).map(|n| unescape(t.nodes[n as usize].raw)).collect()
}

fn step_field(t: &Tree, c: &mut Conv, id: u32) {
    match t.attr(id, b"w:fldCharType").as_deref() {
        Some("begin") => {
            c.fields.push(Field::Begin);
            c.instruction.clear();
        }
        Some("separate") => {
            if c.fields.pop().is_some() {
                c.fields.push(read_instruction(&c.instruction));
            }
        }
        Some("end") => {
            c.fields.pop();
        }
        _ => {}
    }
}

fn run(env: &Env, t: &Tree, rels: &Rels, c: &mut Conv, id: u32) {
    for n in t.kids(id) {
        match t.nodes[n as usize].tag {
            Tag::FldChar => step_field(t, c, n),
            Tag::InstrText => {
                let text = text_of(t, n);
                c.instruction.push_str(&text);
            }
            _ => {}
        }
    }
    let props = t.child(id, Tag::RPr);
    let mut opened = 0;
    let mut open = |c: &mut Conv, e: Elem| {
        c.html.open(e);
        opened += 1;
    };
    if props != NIL {
        if let Some(name) = t.val(t.child(props, Tag::RStyle)).and_then(|s| env.styles.run.get(&*s)).and_then(|n| n.as_deref()) {
            if name.eq_ignore_ascii_case("Strong") {
                open(c, joined(&["strong"]));
            }
        }
        if on(t, props, Tag::B) {
            open(c, joined(&["strong"]));
        }
        if on(t, props, Tag::I) {
            open(c, joined(&["em"]));
        }
        match t.val(t.child(props, Tag::VertAlign)).as_deref() {
            Some("superscript") => open(c, joined(&["sup"])),
            Some("subscript") => open(c, joined(&["sub"])),
            _ => {}
        }
        if on(t, props, Tag::Strike) {
            open(c, joined(&["s"]));
        }
    }
    let link = c.fields.iter().rev().find_map(|f| if let Field::Link(to, anchor) = f { Some(if *anchor { format!("#{to}") } else { to.clone() }) } else { None });
    if let Some(href) = link {
        open(c, joined(&["a"]).with("href", href));
    }
    for n in t.kids(id) {
        if !matches!(t.nodes[n as usize].tag, Tag::FldChar | Tag::InstrText) {
            walk(env, t, rels, c, n);
        }
    }
    for _ in 0..opened {
        c.html.close();
    }
}

fn hyperlink(env: &Env, t: &Tree, rels: &Rels, c: &mut Conv, id: u32) {
    let anchor = t.attr(id, b"w:anchor").unwrap_or_default();
    let rel = t.attr(id, b"r:id").unwrap_or_default();
    if rel.is_empty() && anchor.is_empty() {
        return children(env, t, rels, c, id);
    }
    let href = if rel.is_empty() {
        format!("#{anchor}")
    } else {
        let to = rels.get(&*rel).cloned().unwrap_or_default();
        if anchor.is_empty() { to } else { format!("{}#{anchor}", to.split('#').next().unwrap_or_default()) }
    };
    let mut e = joined(&["a"]).with("href", href);
    if let Some(frame) = own(t.attr(id, b"w:tgtFrame")).filter(|f| !f.is_empty()) {
        e = e.with("target", frame);
    }
    c.html.open(e);
    children(env, t, rels, c, id);
    c.html.close();
}

fn note_reference(t: &Tree, c: &mut Conv, id: u32, end: bool) {
    if c.html.muted > 0 {
        return;
    }
    let note = own(t.attr(id, b"w:id")).unwrap_or_default();
    let kind = if end { "endnote" } else { "footnote" };
    c.note_count += 1;
    c.html.open(fresh(&["sup"]));
    c.html.open(fresh(&["a"]).with("href", format!("#{kind}-{note}")).with("id", format!("{kind}-ref-{note}")));
    c.html.text(format!("[{}]", c.note_count).as_bytes());
    c.html.close();
    c.html.close();
    c.notes.push((end, note));
}

fn image(env: &Env, c: &mut Conv, target: &str, alt: Option<String>, href: Option<String>) {
    if c.html.muted > 0 {
        return;
    }
    let name = target.strip_prefix('/').map_or_else(|| format!("word/{target}"), str::to_string);
    let Ok(bytes) = part(&mut env.zip.borrow_mut(), &name) else { return };
    let kind = name.rsplit('.').next().and_then(|e| env.types.get(e)).cloned().unwrap_or_default();
    let mut src = format!("data:{kind};base64,");
    base64::engine::general_purpose::STANDARD.encode_string(bytes, &mut src);
    let mut e = fresh(&["img"]);
    if let Some(alt) = alt.filter(|a| !a.is_empty()) {
        e = e.with("alt", alt);
    }
    let linked = href.is_some();
    if let Some(href) = href {
        c.html.open(joined(&["a"]).with("href", href));
    }
    c.html.open(e.with("src", src));
    c.html.close();
    if linked {
        c.html.close();
    }
}

fn drawing(env: &Env, t: &Tree, rels: &Rels, c: &mut Conv, id: u32) {
    for holder in t.kids(id).filter(|&n| t.nodes[n as usize].tag == Tag::Container) {
        let mut at = holder;
        for tag in [Tag::Graphic, Tag::GraphicData, Tag::PicPic, Tag::BlipFill, Tag::Blip] {
            at = t.child(at, tag);
        }
        let props = t.child(holder, Tag::DocPr);
        let alt = own(t.attr(props, b"descr")).filter(|d| !d.trim().is_empty()).or_else(|| own(t.attr(props, b"title")));
        let href = t.attr(t.child(props, Tag::HlinkClick), b"r:id").and_then(|r| rels.get(&*r).cloned());
        if let Some(target) = t.attr(at, b"r:embed").and_then(|r| rels.get(&*r)) {
            image(env, c, target, alt, href);
        }
    }
}

struct Cell {
    node: u32,
    columns: usize,
    rows: usize,
    continues: bool,
}

fn members(t: &Tree, id: u32, want: Tag, out: &mut Vec<u32>) {
    for n in t.kids(id) {
        match t.nodes[n as usize].tag {
            Tag::Container => members(t, n, want, out),
            Tag::Sdt => members(t, t.child(n, Tag::SdtContent), want, out),
            tag if tag == want => out.push(n),
            _ => {}
        }
    }
}

fn read_row(t: &Tree, id: u32) -> Vec<Cell> {
    let mut found = Vec::new();
    members(t, id, Tag::Tc, &mut found);
    found.into_iter().map(|node| {
        let props = t.child(node, Tag::TcPr);
        let merge = t.child(props, Tag::VMerge);
        let continues = merge != NIL && matches!(t.val(merge).as_deref(), None | Some("" | "continue"));
        Cell { node, columns: t.val(t.child(props, Tag::GridSpan)).and_then(|v| v.parse().ok()).unwrap_or(1), rows: 1, continues }
    }).collect()
}

fn table(env: &Env, t: &Tree, rels: &Rels, c: &mut Conv, id: u32) {
    let mut found = Vec::new();
    members(t, id, Tag::Tr, &mut found);
    found.retain(|&r| t.child(t.child(r, Tag::TrPr), Tag::Del) == NIL);
    let mut rows: Vec<Vec<Cell>> = found.iter().map(|&r| read_row(t, r)).collect();
    let mut tops: HashMap<usize, (usize, usize)> = HashMap::new();
    for i in 0..rows.len() {
        let mut column = 0;
        for j in 0..rows[i].len() {
            match tops.get(&column) {
                Some(&(a, b)) if rows[i][j].continues => rows[a][b].rows += 1,
                _ => {
                    rows[i][j].continues = false;
                    tops.insert(column, (i, j));
                }
            }
            column += rows[i][j].columns;
        }
    }
    let heads = found.iter().take_while(|&&r| t.child(t.child(r, Tag::TrPr), Tag::TblHeader) != NIL).count();
    c.html.open(fresh(&["table"]));
    c.html.force();
    let outer = c.header;
    for (i, row) in rows.iter().enumerate() {
        if i == 0 && heads > 0 {
            c.html.open(fresh(&["thead"]));
        }
        if i == heads && heads > 0 {
            c.html.close();
            c.html.open(fresh(&["tbody"]));
        }
        c.header = i < heads;
        c.html.open(fresh(&["tr"]));
        c.html.force();
        for cell in row {
            table_cell(env, t, rels, c, cell);
        }
        c.html.close();
    }
    if heads > 0 {
        c.html.close();
    }
    c.header = outer;
    c.html.close();
}

fn table_cell(env: &Env, t: &Tree, rels: &Rels, c: &mut Conv, cell: &Cell) {
    if cell.continues {
        c.html.muted += 1;
        children(env, t, rels, c, cell.node);
        c.html.muted -= 1;
        return;
    }
    let mut e = fresh(if c.header { &["th"] } else { &["td"] });
    if cell.columns != 1 {
        e = e.with("colspan", cell.columns.to_string());
    }
    if cell.rows != 1 {
        e = e.with("rowspan", cell.rows.to_string());
    }
    c.html.open(e);
    c.html.force();
    children(env, t, rels, c, cell.node);
    c.html.close();
}

fn walk(env: &Env, t: &Tree, rels: &Rels, c: &mut Conv, id: u32) {
    match t.nodes[id as usize].tag {
        Tag::P => paragraph(env, t, rels, c, id),
        Tag::R => run(env, t, rels, c, id),
        Tag::T => {
            for n in t.kids(id) {
                c.html.text(unescape(t.nodes[n as usize].raw).as_bytes());
            }
        }
        Tag::Container => children(env, t, rels, c, id),
        Tag::Hyperlink => hyperlink(env, t, rels, c, id),
        Tag::Tbl => table(env, t, rels, c, id),
        Tag::Tab => c.html.text(b"\t"),
        Tag::NoBreakHyphen => c.html.text("\u{2011}".as_bytes()),
        Tag::SoftHyphen => c.html.text("\u{AD}".as_bytes()),
        Tag::Br => {
            if matches!(t.attr(id, b"w:type").as_deref(), None | Some("textWrapping")) {
                c.html.open(fresh(&["br"]));
                c.html.close();
            }
        }
        Tag::FldChar => step_field(t, c, id),
        Tag::FootnoteReference => note_reference(t, c, id, false),
        Tag::EndnoteReference => note_reference(t, c, id, true),
        Tag::BookmarkStart => {
            let name = own(t.attr(id, b"w:name")).unwrap_or_default();
            if name != "_GoBack" {
                c.html.open(fresh(&["a"]).with("id", name));
                c.html.force();
                c.html.close();
            }
        }
        Tag::AlternateContent => children(env, t, rels, c, t.child(id, Tag::Fallback)),
        Tag::Sdt => children(env, t, rels, c, t.child(id, Tag::SdtContent)),
        Tag::Drawing => drawing(env, t, rels, c, id),
        Tag::ImageData => {
            if let Some(target) = t.attr(id, b"r:id").and_then(|r| rels.get(&*r)) {
                image(env, c, target, None, None);
            }
        }
        Tag::Pict => {
            if let Some(extras) = c.extras.last_mut() {
                extras.push(id);
            }
        }
        _ => {}
    }
}

struct Story<'a> {
    tree: Tree<'a>,
    rels: Rels,
    ids: HashMap<String, u32>,
}

fn read_story<'a>(raw: &'a [u8], rels: Rels) -> Result<Story<'a>, Broken> {
    let mut s = Story { tree: Tree::open(raw), rels, ids: HashMap::new() };
    if raw.is_empty() || s.tree.step()?.is_none() {
        return Ok(s);
    }
    while let Some(id) = s.tree.step()? {
        s.tree.complete(id)?;
        if s.tree.nodes[id as usize].tag == Tag::Note {
            s.ids.insert(own(s.tree.attr(id, b"w:id")).unwrap_or_default(), id);
        }
    }
    Ok(s)
}

pub fn convert(raw: &[u8]) -> Result<Vec<u8>, Broken> {
    let mut zip = zip::ZipArchive::new(Cursor::new(raw))?;
    let (rels, by_type) = read_rels(&part(&mut zip, "word/_rels/document.xml.rels")?)?;
    let find = |kind: &str| by_type.iter().find(|(t, _)| t.strip_prefix(OFFICE) == Some(kind)).map_or_else(|| format!("word/{kind}.xml"), |(_, to)| format!("word/{to}"));
    let styles = read_styles(&part(&mut zip, &find("styles"))?)?;
    let numbering = read_numbering(&part(&mut zip, &find("numbering"))?)?;
    let mut types = HashMap::new();
    each(&part(&mut zip, "[Content_Types].xml")?, |t, id| {
        if t.nodes[id as usize].tag == Tag::TypeDefault {
            types.insert(own(t.attr(id, b"Extension")).unwrap_or_default(), own(t.attr(id, b"ContentType")).unwrap_or_default());
        }
    })?;
    let feet_raw = part(&mut zip, "word/footnotes.xml")?;
    let ends_raw = part(&mut zip, "word/endnotes.xml")?;
    let feet = read_story(&feet_raw, read_rels(&part(&mut zip, "word/_rels/footnotes.xml.rels")?)?.0)?;
    let ends = read_story(&ends_raw, read_rels(&part(&mut zip, "word/_rels/endnotes.xml.rels")?)?.0)?;
    let doc = part(&mut zip, "word/document.xml")?;
    let env = Env { styles, numbering, types, zip: RefCell::new(zip) };
    let mut c = Conv::default();
    c.html.out.reserve(doc.len() / 8 + 1024);

    let mut t = Tree::open(&doc);
    t.step()?.ok_or("no root")?;
    while let Some(id) = t.step()? {
        if t.nodes[id as usize].tag == Tag::Body {
            break;
        }
        t.complete(id)?;
        t.recycle();
    }
    while let Some(id) = t.step()? {
        t.complete(id)?;
        walk(&env, &t, &rels, &mut c, id);
        if c.deleted.is_empty() {
            t.recycle();
        }
    }
    c.html.open(fresh(&["ol"]));
    for (end, note) in std::mem::take(&mut c.notes) {
        let (story, kind) = if end { (&ends, "endnote") } else { (&feet, "footnote") };
        let Some(&id) = story.ids.get(&note) else { continue };
        c.html.open(fresh(&["li"]).with("id", format!("{kind}-{note}")));
        children(&env, &story.tree, &story.rels, &mut c, id);
        c.html.open(joined(&["p"]));
        c.html.text(b" ");
        c.html.open(fresh(&["a"]).with("href", format!("#{kind}-ref-{note}")));
        c.html.text("\u{2191}".as_bytes());
        c.html.close();
        c.html.close();
        c.html.close();
    }
    c.html.close();
    c.html.finish();
    Ok(c.html.out)
}
