/// Lengths of the longest proper prefix that is also a suffix, for each
/// prefix of the needle. Used by both byte and streaming character searches.
pub(crate) fn prefix_table<T: Eq>(needle: &[T]) -> Vec<usize> {
    let mut prefix = vec![0; needle.len()];
    let mut matched = 0;
    for i in 1..needle.len() {
        matched = advance(needle, &prefix, matched, &needle[i]);
        prefix[i] = matched;
    }
    prefix
}

/// Advance an incomplete match. Callers handle a full match and fall back
/// through the table so overlapping occurrences aren't lost.
pub(crate) fn advance<T: Eq>(
    needle: &[T],
    prefix: &[usize],
    mut matched: usize,
    value: &T,
) -> usize {
    while matched > 0 && value != &needle[matched] {
        matched = prefix[matched - 1];
    }
    matched + usize::from(value == &needle[matched])
}

#[cfg(test)]
mod tests {
    use super::prefix_table;

    #[test]
    fn prefix_table_falls_back_to_shorter_border() {
        assert_eq!(prefix_table(b"ababaca"), [0, 0, 1, 2, 3, 0, 1]);
        assert!(prefix_table(b"").is_empty());
    }
}
