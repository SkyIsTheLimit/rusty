use crate::matching::{advance, prefix_table};

const PREVIEW_LIMIT: usize = 200;

pub(crate) fn literal_search(bytes: &[u8], needle: &[u8]) -> Vec<u32> {
    let mut result = Vec::with_capacity(PREVIEW_LIMIT + 1);
    result.push(0);
    if needle.is_empty() || needle.len() > bytes.len() {
        return result;
    }

    let prefix = prefix_table(needle);
    let mut matched = 0;
    for (i, byte) in bytes.iter().enumerate() {
        matched = advance(needle, &prefix, matched, byte);
        if matched == needle.len() {
            result[0] += 1;
            if result.len() <= PREVIEW_LIMIT {
                result.push((i + 1 - matched) as u32);
            }
            matched = prefix[matched - 1]; // Keep overlapping matches.
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utf8_offsets_are_bytes() {
        assert_eq!(literal_search("é🙂é".as_bytes(), "é".as_bytes()), [2, 0, 6]);
    }

    #[test]
    fn finds_overlaps_and_partial_prefixes() {
        assert_eq!(literal_search(b"aaaaa", b"aaa"), [3, 0, 1, 2]);
        assert_eq!(literal_search(b"ababababac", b"ababac"), [1, 4]);
    }

    #[test]
    fn caps_offsets_not_count_and_handles_empty_input() {
        let result = literal_search(&vec![b'a'; 1_000], b"a");
        assert_eq!(result[0], 1_000);
        assert_eq!(result.len(), PREVIEW_LIMIT + 1);
        assert_eq!(result[PREVIEW_LIMIT], 199);
        assert_eq!(literal_search(b"", b"a"), [0]);
        assert_eq!(literal_search(b"a", b""), [0]);
    }
}
