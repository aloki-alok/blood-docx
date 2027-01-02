# Contributing to blood-docx

Thanks for helping! You don't need to know Blood to be useful. A file that comes out wrong is one of the best things you can send.

```mermaid
flowchart LR
    F[Your file] --> Z[Unzip and read XML<br/>parts, reader, tree]
    Z --> W[Word<br/>body, rules, math]
    Z --> X[Excel<br/>sheets, numbers]
    Z --> P[PowerPoint<br/>slides, charts]
    W --> O[Markdown, HTML or text]
    X --> O
    P --> O
```

Each name in the picture is a file in `src/`. So for a wrong date in a sheet, start in `src/numbers.blood`. [AGENTS.md](AGENTS.md) has the full list.

## Ways to help

| You have | Do this |
|---|---|
| A file that comes out wrong | [Open a "Wrong output" issue](https://github.com/aloki-alok/blood-docx/issues/new/choose) |
| An hour | Pick a [good first issue](https://github.com/aloki-alok/blood-docx/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) and comment that you're on it |
| More time | Pick a [help wanted issue](https://github.com/aloki-alok/blood-docx/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22help%20wanted%22) |
| A new idea | Open an issue before you write code, so we can agree on the output first |
| A file that crashes or hangs it | Report it in private. [SECURITY.md](SECURITY.md) says how |

**Please don't attach private documents.** Issues are public. Make a small file that shows the same problem, with made-up text.

## Set it up

You need [Blood](https://blood-lang.org) 0.0.30, Node.js 24 or newer, and [uv](https://docs.astral.sh/uv/). On Linux you also need `lld`. The build scripts need a Unix shell, so on Windows try WSL. I haven't tested that.

1. Fork the repository and clone your fork.
2. Get the packages and build:

   ```sh
   blood pkg fetch
   tools/build.sh
   ```

3. Run the tests:

   ```sh
   blood test
   node --test npm/test/*.test.js
   ```

4. Try it on a file:

   ```sh
   node npm/cli.js report.docx
   ```

## Make a change

1. Write a test that fails. The helpers in `npm/test/docx.js` and `npm/test/office.js` build small files in code, so you rarely need to add a real document.
2. Change the code until the test passes.
3. Run all the tests again.
4. Open a pull request. Say what a user sees before and after.

For a change in `python/`, also build the package and test it. This uses the WebAssembly engine, so the same commands work on macOS and Linux:

```sh
tools/wheel.sh wasm any wasm
uv run --no-project --with "blood-docx[wasm] @ file://$(ls "$PWD"/out/wheels/*-none-any.whl)" --with pytest python -m pytest python/tests
```

## What I check in a pull request

- **Word HTML matches mammoth.** People swap one for the other, so a difference is a bug.
- **No text goes missing.** The Markdown follows markitdown's layout, but never drops words to match it.
- **Numbers stay whole.** A cell never loses a digit that the file stores.
- **Time grows in step with the file.** A file twice as long may take twice as long, not four times. Some files are built to break this, and `tests/hostile.cjs` and `tests/hostile-office.cjs` hold examples.
- **No comments in the code.** Put the reason in a name, a test or the commit message.
- **One change per pull request.** Small ones get merged sooner.

Using an AI tool is fine. Read and run what it wrote before you send it, because you're the one who answers questions about it.

## What won't be merged

- **PDF, scans and OCR.** They need a different kind of engine.
- **Running macros**, or fetching anything from the internet during a conversion.
- **New packages that the npm or Python version needs at run time.** Both install on their own today.

## Licence

Your change is released under the [MIT licence](LICENSE), like the rest of the project.
