use wasm_bindgen::prelude::*;

use crate::matching::{advance, prefix_table};

// Both the WASM bridge and CodeMirror allocate per line, independently of bytes.
const MAX_EDITOR_LINES: usize = 100_000;
const EDITOR_LINE_LIMIT: &str =
    "This editor supports up to 100,000 lines. Search the workspace to search files with more lines.";

// Prefix each name with its entry kind before sorting. The returned indices
// preserve the association with the browser's unmodified file handles.
#[wasm_bindgen]
pub fn directory_order(names: Vec<String>) -> Vec<u32> {
    let mut order: Vec<_> = (0..names.len() as u32).collect();
    order.sort_by_cached_key(|&i| names[i as usize].to_lowercase());
    order
}

#[wasm_bindgen]
pub fn path_matches(path: &str, lower_query: &str) -> bool {
    path.to_lowercase().contains(lower_query)
}

#[wasm_bindgen]
pub struct OpenText {
    lines: Vec<String>,
    ending: String,
    bom: bool,
}

#[wasm_bindgen]
impl OpenText {
    #[wasm_bindgen(getter)]
    pub fn bom(&self) -> bool {
        self.bom
    }
    // Empty means mixed line endings and is read-only in the editor.
    #[wasm_bindgen(getter)]
    pub fn ending(&self) -> String {
        self.ending.clone()
    }
    pub fn take_lines(&mut self) -> Vec<String> {
        std::mem::take(&mut self.lines)
    }
}

#[wasm_bindgen]
pub fn open_text(bytes: &[u8]) -> Result<OpenText, JsError> {
    parse_text(bytes).map_err(JsError::new)
}

fn parse_text(bytes: &[u8]) -> Result<OpenText, &'static str> {
    let raw = std::str::from_utf8(bytes).map_err(|_| "This file is not valid UTF-8.")?;
    if raw.contains('\0') {
        return Err("This file contains binary data.");
    }
    let bom = raw.starts_with('\u{feff}');
    let text = raw.strip_prefix('\u{feff}').unwrap_or(raw);
    let mut lines = Vec::new();
    let mut ending = None;
    let mut start = 0;
    let mut indices = text.char_indices().peekable();
    while let Some((i, c)) = indices.next() {
        let sep = match c {
            '\n' => "\n",
            '\r' if indices.next_if(|(_, next)| *next == '\n').is_some() => "\r\n",
            '\r' => "\r",
            _ => continue,
        };
        // Each separator starts another line, including a trailing empty one.
        if lines.len() == MAX_EDITOR_LINES - 1 {
            return Err(EDITOR_LINE_LIMIT);
        }
        ending = Some(match ending {
            Some(old) if old != sep => "",
            _ => sep,
        });
        lines.push(text[start..i].to_owned());
        start = i + sep.len();
    }
    lines.push(text[start..].to_owned());
    Ok(OpenText {
        lines,
        ending: ending.unwrap_or("\n").into(),
        bom,
    })
}

#[wasm_bindgen]
pub fn encode_save(text: &str, ending: &str, bom: bool) -> Result<Vec<u8>, JsError> {
    serialize_text(text, ending, bom).map_err(JsError::new)
}

fn serialize_text(text: &str, ending: &str, bom: bool) -> Result<Vec<u8>, &'static str> {
    let mut result = String::with_capacity(text.len());
    if bom {
        result.push('\u{feff}');
    }
    for (i, line) in text.split('\n').enumerate() {
        if i == MAX_EDITOR_LINES {
            return Err("The edited file exceeds the 100,000-line editing limit.");
        }
        if i > 0 {
            result.push_str(ending);
        }
        result.push_str(line);
    }
    Ok(result.into_bytes())
}

// Streaming KMP over Unicode scalars. Keep just the query-length window of
// CodeMirror (UTF-16) positions so cross-chunk matches need no rescanning.
#[wasm_bindgen]
pub struct Matcher {
    query: Vec<char>,
    prefix: Vec<usize>,
    starts: Vec<(u64, u64)>,
    matched: usize,
    slot: usize,
    offset: u64,
    line: u64,
}

#[wasm_bindgen]
impl Matcher {
    #[wasm_bindgen(constructor)]
    pub fn new(query: &str) -> Matcher {
        let query: Vec<_> = query.chars().collect();
        let prefix = prefix_table(&query);
        let starts = vec![(0, 1); query.len()];
        Matcher {
            query,
            prefix,
            starts,
            matched: 0,
            slot: 0,
            offset: 0,
            line: 1,
        }
    }
    // First value is the count, followed by bounded (position, line) pairs.
    pub fn scan(&mut self, text: &str, limit: usize) -> Vec<f64> {
        let mut out = vec![0.0];
        if self.query.is_empty() {
            return out;
        }
        for c in text.chars() {
            self.starts[self.slot] = (self.offset, self.line);
            self.slot = (self.slot + 1) % self.starts.len();
            self.offset += c.len_utf16() as u64;
            if c == '\n' {
                self.line += 1;
            }
            self.matched = advance(&self.query, &self.prefix, self.matched, &c);
            if self.matched == self.query.len() {
                out[0] += 1.0;
                if out.len() / 2 < limit {
                    let (start, line) = self.starts[self.slot];
                    out.extend([start as f64, line as f64]);
                }
                self.matched = self.prefix[self.matched - 1];
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn display_and_save_round_trip() {
        let input = "\u{feff}é\r\n\r\n🙂\r\n".as_bytes();
        let doc = open_text(input).unwrap();
        assert_eq!(
            encode_save(&doc.lines.join("\n"), &doc.ending, doc.bom).unwrap(),
            input
        );
        assert_eq!(open_text(b"a\rb\nc").unwrap().ending, "");
    }
    #[test]
    fn editor_caps_lines_before_building_an_unbounded_document() {
        let mut text = "\r\n".repeat(MAX_EDITOR_LINES - 1);
        let doc = parse_text(text.as_bytes()).unwrap();
        assert_eq!(doc.lines.len(), MAX_EDITOR_LINES);
        assert_eq!(doc.ending, "\r\n");

        let normalized = doc.lines.join("\n");
        assert_eq!(
            serialize_text(&normalized, "\r\n", false).unwrap(),
            text.as_bytes()
        );
        assert!(serialize_text(&(normalized + "\n"), "\r\n", false).is_err());

        text.push_str("\r\n");
        assert_eq!(parse_text(text.as_bytes()).err(), Some(EDITOR_LINE_LIMIT));
    }

    #[test]
    fn chunk_offsets_are_editor_positions() {
        let mut m = Matcher::new("aba");
        assert_eq!(m.scan("🙂\nab", 4), [0.]);
        assert_eq!(m.scan("aba", 4), [2., 3., 2., 5., 2.]);
    }
    #[test]
    fn streaming_non_ascii_matches_keep_offsets_lines_and_counts() {
        let mut m = Matcher::new("🙂\n🙂");
        assert_eq!(m.scan("a🙂\n", 3), [0.]);
        assert_eq!(m.scan("🙂\n🙂", 1), [2., 1., 1.]);
        assert_eq!(m.scan("\n🙂", 0), [1.]);
        assert_eq!(m.scan("\n🙂", 2), [1., 10., 4.]);
    }
}
