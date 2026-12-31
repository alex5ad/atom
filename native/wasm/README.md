# Native / WASM migration candidates

This folder is a **safe starting point** for moving measured hot paths out of JS.

## Policy
- Keep JS/TS as the product glue (UI, commands, package lifecycle).
- Move only **profiled** CPU-hot loops to Rust (compiled to WASM or N-API).
- Prefer Pulsar-proven native implementations when they already exist.

## First candidate: `text-scan` (WASM/Rust)
`text-scan/` is a minimal Rust crate scaffold for byte/text scanning helpers (line/offset scanning, token boundary scans) that can be compiled to WebAssembly and called from JS/TS.

### Why
TextMate tokenization and editor layout do repeated scanning over line text. A small WASM kernel can be benchmarked without rewriting the editor.

### Build (when toolchain is installed)
```bash
# Rust + wasm target
rustup target add wasm32-unknown-unknown
cd native/wasm/text-scan
cargo build --release --target wasm32-unknown-unknown
```

### Integration plan (incremental)
1. Benchmark a real hot loop in `src/text-mate-language-mode.js` / editor layout.
2. Expose a tiny WASM function (e.g. scan line endings / indentation / token boundaries).
3. Call it from JS/TS behind a feature flag; fall back to JS path.
4. Keep API stable and test against existing behavior.

## Other candidates
- `src/text-mate-language-mode.js` tokenization/scanning
- `src/text-editor-component.js` layout/soft-wrap measurement math
- Already-native (keep/upgrade, don't reimplement in JS): `superstring`, `oniguruma`, `tree-sitter`, `@atom/fuzzy-native`, `@pulsar-edit/pathwatcher`, `keyboard-layout`, `git-utils`
