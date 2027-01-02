# blood-docx

Turns Word (.docx), Excel (.xlsx, .xlsm) and PowerPoint (.pptx) files into clean Markdown or HTML.

```sh
uvx blood-docx report.docx > report.md
```

```python
import blood_docx

print(blood_docx.convert_to_markdown("report.docx").value)
print(blood_docx.convert_to_html("report.docx").value)
```

- The Markdown has markitdown's layout. On Word files it is about 83 times faster, keeps the spaces between words that markitdown drops, and turns equations into LaTeX.
- For Word files, the HTML is the same as mammoth's, about 37 times faster. `convert_to_html`, `extract_raw_text`, `read_embedded_style_map` and `images.img_element` work the same way. `transform_document` and `embed_style_map` are not supported.
- Numbers keep every stored digit, up to 15, in the cell's own style, so ₹135.4567 stays ₹135.4567 when Excel shows ₹135.
- It also reads the macro and template versions, such as .docm, .xltx and .ppsx, and never runs the macros.
- It does not read PDF, .doc, .xls, .ppt, .xlsb or encrypted files. It leaves out comments, page headers and footers, and the charts, pictures and text boxes in Excel files.
- On macOS 15 and later, and on Linux with glibc 2.28 and later, it runs native code, and threads run side by side. On Windows it runs WebAssembly. On other systems, install `blood-docx[wasm]`.
- If a process forks during a conversion, the fork waits until the conversion ends. The WebAssembly engine does not support forks.
- The HTML is not sanitized. If strangers upload the files, run it through a sanitizer.

The [documentation](https://github.com/aloki-alok/blood-docx#readme) has the comparison with mammoth and markitdown, the limits and the speed on real files. You can [try it in your browser](https://aloki-alok.github.io/blood-docx/).
