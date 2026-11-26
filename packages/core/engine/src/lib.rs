use wasm_bindgen::prelude::*;

mod editor;
mod matching;
mod search;

use search::literal_search;

#[wasm_bindgen]
pub struct FileSearch {
    bytes: Vec<u8>,
}

#[wasm_bindgen]
impl FileSearch {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: Vec<u8>) -> Self {
        Self { bytes }
    }

    /// The first word is the total count; the remaining words are byte offsets.
    pub fn search(&self, needle: &[u8]) -> Vec<u32> {
        literal_search(&self.bytes, needle)
    }
}
