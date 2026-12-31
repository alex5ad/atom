/// Count LF (`\n`) bytes in a UTF-8/ASCII byte buffer.
#[no_mangle]
pub extern "C" fn count_line_feeds(ptr: *const u8, len: usize) -> u32 {
    if ptr.is_null() || len == 0 {
        return 0;
    }
    let bytes = unsafe { core::slice::from_raw_parts(ptr, len) };
    let mut count: u32 = 0;
    for &b in bytes {
        if b == b'\n' {
            count += 1;
        }
    }
    count
}

/// Find the next line break index (LF or CR) starting at `start`.
/// Returns `-1` when none is found.
#[no_mangle]
pub extern "C" fn next_line_break(ptr: *const u8, len: usize, start: usize) -> i32 {
    if ptr.is_null() || start >= len {
        return -1;
    }
    let bytes = unsafe { core::slice::from_raw_parts(ptr, len) };
    let mut i = start;
    while i < bytes.len() {
        let b = bytes[i];
        if b == b'\n' || b == b'\r' {
            return i as i32;
        }
        i += 1;
    }
    -1
}

/// Count leading space/tab indentation columns (tabs count as 1 here; editor can normalize).
#[no_mangle]
pub extern "C" fn leading_whitespace(ptr: *const u8, len: usize) -> u32 {
    if ptr.is_null() || len == 0 {
        return 0;
    }
    let bytes = unsafe { core::slice::from_raw_parts(ptr, len) };
    let mut count: u32 = 0;
    for &b in bytes {
        if b == b' ' || b == b'\t' {
            count += 1;
        } else {
            break;
        }
    }
    count
}

/// Find next ASCII whitespace boundary (space/tab/newline/CR) from `start`.
/// Returns `-1` when none is found.
#[no_mangle]
pub extern "C" fn next_whitespace(ptr: *const u8, len: usize, start: usize) -> i32 {
    if ptr.is_null() || start >= len {
        return -1;
    }
    let bytes = unsafe { core::slice::from_raw_parts(ptr, len) };
    let mut i = start;
    while i < bytes.len() {
        let b = bytes[i];
        if b == b' ' || b == b'\t' || b == b'\n' || b == b'\r' {
            return i as i32;
        }
        i += 1;
    }
    -1
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_lf() {
        let s = b"a\nb\nc";
        assert_eq!(count_line_feeds(s.as_ptr(), s.len()), 2);
    }

    #[test]
    fn finds_break() {
        let s = b"hello\nworld";
        assert_eq!(next_line_break(s.as_ptr(), s.len(), 0), 5);
        assert_eq!(next_line_break(s.as_ptr(), s.len(), 6), -1);
    }

    #[test]
    fn counts_indent() {
        let s = b"  \tfoo";
        assert_eq!(leading_whitespace(s.as_ptr(), s.len()), 3);
    }

    #[test]
    fn finds_whitespace() {
        let s = b"hello world";
        assert_eq!(next_whitespace(s.as_ptr(), s.len(), 0), 5);
    }
}
