use std::borrow::Cow;

#[derive(Clone)]
pub struct Elem {
    pub tags: &'static [&'static str],
    pub attrs: Vec<(&'static str, String)>,
    pub fresh: bool,
}

pub fn fresh(tags: &'static [&'static str]) -> Elem {
    Elem { tags, attrs: Vec::new(), fresh: true }
}

pub fn joined(tags: &'static [&'static str]) -> Elem {
    Elem { tags, attrs: Vec::new(), fresh: false }
}

impl Elem {
    pub fn with(mut self, name: &'static str, value: String) -> Elem {
        self.attrs.push((name, value));
        self
    }
}

#[derive(Default)]
pub struct Html {
    pub out: Vec<u8>,
    pub muted: usize,
    written: Vec<Elem>,
    wanted: Vec<Elem>,
    flushed: usize,
}

fn is_void(tag: &str) -> bool {
    matches!(tag, "br" | "hr" | "img" | "input")
}

pub fn push_escaped(out: &mut Vec<u8>, raw: &[u8], in_attr: bool) {
    let mut from = 0;
    for (at, &b) in raw.iter().enumerate() {
        let with: &[u8] = match b {
            b'&' => b"&amp;",
            b'<' => b"&lt;",
            b'>' => b"&gt;",
            b'"' if in_attr => b"&quot;",
            _ => continue,
        };
        out.extend_from_slice(&raw[from..at]);
        out.extend_from_slice(with);
        from = at + 1;
    }
    out.extend_from_slice(&raw[from..]);
}

fn write_tag(out: &mut Vec<u8>, e: &Elem, close: &[u8]) {
    out.push(b'<');
    out.extend_from_slice(e.tags[0].as_bytes());
    for (name, value) in &e.attrs {
        out.push(b' ');
        out.extend_from_slice(name.as_bytes());
        out.extend_from_slice(b"=\"");
        push_escaped(out, value.as_bytes(), true);
        out.push(b'"');
    }
    out.extend_from_slice(close);
}

impl Html {
    fn close_to(&mut self, depth: usize) {
        while self.written.len() > depth {
            if let Some(e) = self.written.pop() {
                self.out.extend_from_slice(b"</");
                self.out.extend_from_slice(e.tags[0].as_bytes());
                self.out.push(b'>');
            }
        }
    }

    fn flush(&mut self, upto: usize) {
        while self.flushed < upto {
            let at = self.flushed;
            let want = &self.wanted[at];
            let merges = !want.fresh
                && self.written.get(at).is_some_and(|have| want.tags.contains(&have.tags[0]) && want.attrs == have.attrs);
            if !merges {
                self.close_to(at);
                write_tag(&mut self.out, &self.wanted[at], b">");
                self.written.push(self.wanted[at].clone());
            }
            self.flushed = at + 1;
        }
    }

    pub fn open(&mut self, e: Elem) {
        if self.muted == 0 {
            self.wanted.push(e);
        }
    }

    pub fn close(&mut self) {
        if self.muted > 0 {
            return;
        }
        let at = self.wanted.len() - 1;
        if self.flushed == self.wanted.len() {
            self.flushed = at;
        } else if is_void(self.wanted[at].tags[0]) {
            self.flush(at);
            self.close_to(at);
            write_tag(&mut self.out, &self.wanted[at], b" />");
        }
        self.wanted.truncate(at);
    }

    pub fn force(&mut self) {
        if self.muted == 0 {
            let depth = self.wanted.len();
            self.flush(depth);
            self.close_to(depth);
        }
    }

    pub fn text(&mut self, text: &[u8]) {
        if self.muted == 0 && !text.is_empty() {
            self.force();
            push_escaped(&mut self.out, text, false);
        }
    }

    pub fn finish(&mut self) {
        self.close_to(0);
    }
}

pub fn unescape(raw: &[u8]) -> Cow<'_, str> {
    let text = String::from_utf8_lossy(raw);
    if memchr::memchr(b'&', raw).is_none() {
        return text;
    }
    match quick_xml::escape::unescape(&text) {
        Ok(done) => Cow::Owned(done.into_owned()),
        Err(_) => Cow::Owned(text.into_owned()),
    }
}
