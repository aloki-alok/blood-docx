import io
import subprocess
import sys
import threading
import zipfile
from pathlib import Path

import pytest

import blood_docx

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NAMES = " ".join(
    [
        f'xmlns:w="{W}"',
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
        'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
        'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
    ]
)
RELATIONS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{}</Relationships>'


def docx(body: str, **parts: str) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("word/document.xml", f"<w:document {NAMES}><w:body>{body}</w:body></w:document>")
        for name, content in parts.items():
            archive.writestr(name, content)
    return out.getvalue()


def paragraph(text: str) -> str:
    return f"<w:p><w:r><w:t>{text}</w:t></w:r></w:p>"


def picture_document(attribute: str, target: str, mode: str = "Internal") -> bytes:
    blip = f'<pic:pic><pic:blipFill><a:blip r:{attribute}="p"/></pic:blipFill></pic:pic>'
    drawing = (
        f'<w:drawing><wp:inline><wp:docPr descr="A &quot;cat&quot;"/><a:graphic><a:graphicData>{blip}'
        "</a:graphicData></a:graphic></wp:inline></w:drawing>"
    )
    types = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/></Types>'
    relation = f'<Relationship Id="p" Type="image" Target="{target}" TargetMode="{mode}"/>'
    return docx(
        f"<w:p><w:r>{drawing}</w:r></w:p>",
        **{
            "word/_rels/document.xml.rels": RELATIONS.format(relation),
            "[Content_Types].xml": types,
            "word/cat.png": "cat",
        },
    )


def test_bytes_files_and_paths_give_the_same_html(tmp_path: Path) -> None:
    raw = docx(paragraph("héllo"))
    path = tmp_path / "in.docx"
    path.write_bytes(raw)
    read_to_the_end = io.BytesIO(raw)
    read_to_the_end.read()
    with path.open("rb") as file:
        sources = [raw, bytearray(raw), memoryview(raw), path, str(path), file, read_to_the_end]
        assert [blood_docx.convert_to_html(source).value for source in sources] == ["<p>héllo</p>"] * 7


def test_options_reach_the_engine() -> None:
    raw = docx(
        '<w:p><w:bookmarkStart w:name="top"/><w:r><w:rPr><w:b/></w:rPr><w:t>x</w:t></w:r></w:p><w:p/>',
        **{"mammoth/style-map": "b => i"},
    )
    convert = blood_docx.convert_to_html
    assert convert(raw).value == '<p><a id="top"></a><i>x</i></p>'
    assert convert(raw, include_embedded_style_map=False).value == '<p><a id="top"></a><strong>x</strong></p>'
    assert convert(raw, style_map="b => em", id_prefix="d-").value == '<p><a id="d-top"></a><em>x</em></p>'
    assert convert(raw, ignore_empty_paragraphs=False).value.endswith("<p></p>")
    assert blood_docx.read_embedded_style_map(raw) == "b => i"
    assert blood_docx.read_embedded_style_map(docx("")) is None
    assert blood_docx.extract_raw_text(raw).value == "x\n\n\n\n"


def test_pictures_are_inlined_or_handed_over() -> None:
    raw = picture_document("embed", "cat.png")
    assert (
        blood_docx.convert_to_html(raw).value
        == '<p><img alt="A &quot;cat&quot;" src="data:image/png;base64,Y2F0" /></p>'
    )

    @blood_docx.images.img_element
    def convert_image(image: blood_docx.images.Image) -> dict[str, str]:
        with image.open() as content:
            return {"src": f"{image.content_type}/{content.read().decode()}"}

    assert (
        blood_docx.convert_to_html(raw, convert_image=convert_image).value
        == '<p><img alt="A &quot;cat&quot;" src="image/png/cat" /></p>'
    )
    assert blood_docx.convert_to_html(raw, convert_image=lambda image: "").value == ""


def test_an_error_in_convert_image_reaches_the_caller() -> None:
    def broken(image: blood_docx.images.Image) -> str:
        raise RuntimeError("disk full")

    with pytest.raises(RuntimeError, match="disk full"):
        blood_docx.convert_to_html(picture_document("embed", "cat.png"), convert_image=broken)


def test_a_linked_picture_needs_permission(tmp_path: Path) -> None:
    (tmp_path / "out.png").write_bytes(b"cat")
    path = tmp_path / "in.docx"
    path.write_bytes(picture_document("link", "out.png", "External"))
    refused = blood_docx.convert_to_html(path)
    assert refused.value == ""
    assert refused.messages == [
        ("warning", "could not open external image 'out.png', external file access is disabled")
    ]
    assert "Y2F0" in blood_docx.convert_to_html(path, external_file_access=True).value
    without_folder = blood_docx.convert_to_html(path.read_bytes(), external_file_access=True)
    assert without_folder.messages == [("warning", "could not find external image 'out.png', fileobj has no name")]


@pytest.mark.parametrize(
    "raw",
    [b"", b"not a zip", docx("<w:p>")[:-30], docx("<w:p><w:r>"), docx("<w:smartTag>" * 5000 + "</w:smartTag>" * 5000)],
)
def test_a_bad_file_raises_and_the_next_one_works(raw: bytes) -> None:
    with pytest.raises(blood_docx.ConversionError):
        blood_docx.convert_to_html(raw)
    assert blood_docx.convert_to_html(docx(paragraph("fine"))).value == "<p>fine</p>"


def test_the_deepest_allowed_file_works_in_a_thread() -> None:
    results: list[str] = []
    deep = docx("<w:tbl><w:tr><w:tc>" * 80 + paragraph("x") + "</w:tc></w:tr></w:tbl>" * 80)
    worker = threading.Thread(target=lambda: results.append(blood_docx.convert_to_html(deep).value))
    worker.start()
    worker.join()
    assert results[0].count("<table>") == 80


def test_threads_do_not_mix_documents() -> None:
    wrong: list[str] = []

    def work(number: int) -> None:
        raw = docx(paragraph(f"word {number}") * 50)
        for _ in range(200):
            if blood_docx.convert_to_html(raw).value != f"<p>word {number}</p>" * 50:
                wrong.append(str(number))

    workers = [threading.Thread(target=work, args=(number,)) for number in range(16)]
    for worker in workers:
        worker.start()
    for worker in workers:
        worker.join()
    assert wrong == []


def test_markdown_matches_the_html_structure_and_names_no_picture_bytes() -> None:
    assert blood_docx.convert_to_markdown(docx(paragraph("a_b") + paragraph("c"))).value == "a\\_b\n\nc"
    assert (
        blood_docx.convert_to_markdown(picture_document("embed", "cat.png")).value
        == '![A "cat"](data:image/png;base64...)'
    )


def test_a_style_map_is_never_read_from_a_file_that_is_not_a_zip() -> None:
    with pytest.raises(blood_docx.ConversionError, match="not a readable zip"):
        blood_docx.read_embedded_style_map(b"nope")


ENGINES = [*Path(blood_docx.__file__).parent.glob("engine.dylib"), *Path(blood_docx.__file__).parent.glob("engine.so")]
FORK = """
import os, signal, sys, threading
import blood_docx
document = sys.stdin.buffer.read()
convert = lambda: blood_docx.convert_to_markdown(document)
workers = [threading.Thread(target=convert) for _ in range(2)]
for worker in workers: worker.start()
child = os.fork()
if child == 0:
    signal.alarm(3)
    convert()
    os._exit(0)
sys.exit(os.waitpid(child, 0)[1] and "the forked child hung or crashed")
"""


@pytest.mark.skipif(not ENGINES, reason="only the native engine supports fork")
def test_a_forked_process_converts_while_other_threads_are_busy() -> None:
    document = docx(paragraph("busy"))
    for _ in range(20):
        command = [sys.executable, "-W", "ignore", "-c", FORK]
        done = subprocess.run(command, input=document, capture_output=True, timeout=30)
        assert done.returncode == 0, done.stderr.decode()


REENTRANT = """
import os, signal, sys, threading
document = sys.stdin.buffer.read()
convert = lambda: blood_docx.convert_to_markdown(document)
if sys.argv[1] == "callback":
    os.register_at_fork(before=lambda: convert(), after_in_child=lambda: convert())
import blood_docx
signal.alarm(10)
def fork(*_):
    child = os.fork()
    if child == 0:
        convert()
        os._exit(0)
    if os.waitpid(child, 0)[1]: sys.exit("the forked child hung or crashed")
if sys.argv[1] == "callback":
    fork()
else:
    signal.signal(signal.SIGUSR1, fork)
    for _ in range(20):
        threading.Timer(0.002, lambda: os.kill(os.getpid(), signal.SIGUSR1)).start()
        for _ in range(4): convert()
"""


@pytest.mark.skipif(not ENGINES, reason="only the native engine supports fork")
@pytest.mark.parametrize("way", ["callback", "signal"])
def test_a_thread_never_waits_for_its_own_conversion_to_fork(way: str) -> None:
    document = docx(paragraph("busy") * 20_000)
    command = [sys.executable, "-W", "ignore", "-c", REENTRANT, way]
    done = subprocess.run(command, input=document, capture_output=True, timeout=30)
    assert done.returncode == 0, done.stderr.decode()
