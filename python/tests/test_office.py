import io
import zipfile

import pytest

import blood_docx

OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
SHEET = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
SLIDE = " ".join(
    [
        'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"',
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
        f'xmlns:r="{OFFICE}"',
    ]
)


def relations(kind: str, target: str) -> str:
    return (
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f'<Relationship Id="rId1" Type="{OFFICE}/{kind}" Target="{target}"/></Relationships>'
    )


def package(parts: dict[str, str]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in parts.items():
            archive.writestr(name, content)
    return out.getvalue()


def workbook(cells: str) -> bytes:
    return package(
        {
            "_rels/.rels": relations("officeDocument", "xl/workbook.xml"),
            "xl/workbook.xml": f'<workbook xmlns="{SHEET}" xmlns:r="{OFFICE}"><sheets>'
            '<sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>',
            "xl/_rels/workbook.xml.rels": relations("worksheet", "worksheets/sheet1.xml"),
            "xl/worksheets/sheet1.xml": f'<worksheet xmlns="{SHEET}"><sheetData><row>{cells}</row></sheetData></worksheet>',
        }
    )


def deck(text: str) -> bytes:
    shape = f"<p:sp><p:txBody><a:p><a:r><a:t>{text}</a:t></a:r></a:p></p:txBody></p:sp>"
    return package(
        {
            "_rels/.rels": relations("officeDocument", "ppt/presentation.xml"),
            "ppt/presentation.xml": f'<p:presentation {SLIDE}><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
            "ppt/_rels/presentation.xml.rels": relations("slide", "slides/slide1.xml"),
            "ppt/slides/slide1.xml": f"<p:sld {SLIDE}><p:cSld><p:spTree>{shape}</p:spTree></p:cSld></p:sld>",
        }
    )


def test_a_workbook_converts_with_the_word_functions() -> None:
    file = workbook('<c t="inlineStr"><is><t>a|b</t></is></c><c><v>0.30000000000000004</v></c>')
    assert blood_docx.convert_to_markdown(file).value == "## S\n| a\\|b | 0.3 |\n| --- | --- |"
    assert blood_docx.convert_to_html(file).value == "<h2>S</h2><table><thead><tr><th>a|b</th><th>0.3</th></tr></thead></table>"
    assert blood_docx.extract_raw_text(file).value == "S\n\na|b\t0.3"


def test_a_deck_converts_with_the_word_functions() -> None:
    file = deck("hello &amp; bye")
    assert blood_docx.convert_to_markdown(file).value == "<!-- Slide number: 1 -->\nhello & bye"
    assert blood_docx.convert_to_html(file).value == "<!-- Slide number: 1 --><p>hello &amp; bye</p>"
    assert blood_docx.extract_raw_text(file).value == "hello & bye"


def test_a_damaged_workbook_is_refused_with_a_reason() -> None:
    with pytest.raises(blood_docx.ConversionError, match="broken XML"):
        blood_docx.convert_to_markdown(workbook("<c>"))
