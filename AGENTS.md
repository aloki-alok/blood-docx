# Notes for agents

blood-docx turns Word files into Markdown and HTML. The engine is written in Blood, in the `.blood` files at the root. `npm/` runs it as WebAssembly and `python/` runs it as a native library.

| Work | File |
|---|---|
| Zip and XML parts | `parts.blood`, `tree.blood` |
| Word rules and styles | `body.blood`, `rules.blood`, `symbols.blood` |
| HTML writer | `html.blood`, `convert.blood` |
| Markdown writer | `markdown.blood` |
| Equations to LaTeX | `math.blood` |
| Functions that other languages call | `wasm.blood` |

1. Build with `tools/build.sh`. It needs the Blood version in `package.blood`, and a `wasm-ld` named in `BLOOD_WASM_LD`.
2. Test with `node --test npm/test/*.test.js`.
3. Build a Python wheel with `tools/wheel.sh`, install it, then run `python -m pytest python/tests`.

- The HTML must match mammoth for JavaScript. The Markdown follows markitdown's layout, and never drops text to match it.
- Every loop over a document must stay linear. `tools/hostile.cjs` holds the files that try to break this.
- If one part of a release fails, re-run only the failed jobs, so every registry gets the files from the same build. A full re-run stops when the version is already published.
- Write no comments in code. Put the reason in a name, a test or the commit message.
