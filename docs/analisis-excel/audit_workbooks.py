"""Read-only OOXML inventory. Never recalculates or saves the source workbooks."""
import hashlib
import json
import re
import warnings
import zipfile
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree as ET

import openpyxl
from openpyxl.formula.translate import Translator
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "template_excelapp_hr"
OUT = Path(__file__).resolve().parent


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, default=str), encoding="utf-8")


def audit(path):
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        wb = openpyxl.load_workbook(path, data_only=False)
        values = openpyxl.load_workbook(path, data_only=True)
    result = {
        "path": str(path),
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "parser_warnings": [str(w.message) for w in caught],
        "calculation": dict(wb.calculation) if wb.calculation else None,
        "defined_names": [dict(n) for n in wb.defined_names.values()],
        "sheets": [],
    }
    with zipfile.ZipFile(path) as z:
        result["package_entries"] = []
        result["xml_special_elements"] = {}
        result["xml_tag_counts"] = {}
        result["drawing_text"] = {}
        for info in z.infolist():
            raw = z.read(info.filename)
            result["package_entries"].append({
                "path": info.filename, "bytes": len(raw),
                "sha256": hashlib.sha256(raw).hexdigest(),
            })
            if info.filename.endswith((".xml", ".rels")):
                tree = ET.fromstring(raw)
                result["xml_tag_counts"][info.filename] = dict(Counter(n.tag.split("}")[-1] for n in tree.iter()))
                if "drawing" in info.filename or "chart" in info.filename:
                    result["drawing_text"][info.filename] = [
                        n.text for n in tree.iter() if n.tag.split("}")[-1] == "t" and n.text
                    ]
                special = []
                for node in tree.iter():
                    tag = node.tag.split("}")[-1]
                    if tag in {
                        "externalReference", "Relationship", "definedName", "sheetProtection",
                        "workbookProtection", "ext", "oleObject", "control", "pivotTable",
                        "dataValidation", "conditionalFormatting", "cfRule", "f", "hyperlink",
                    }:
                        special.append({"tag": tag, "attributes": node.attrib, "text": node.text})
                if special:
                    result["xml_special_elements"][info.filename] = special
    readable = []
    for ws in wb:
        cells, groups = [], {}
        for row in ws:
            for c in row:
                if c.value is None and c.comment is None and c.hyperlink is None:
                    continue
                formula = c.data_type == "f"
                value = c.value if not formula or isinstance(c.value, str) else {
                    **dict(c.value), "text": getattr(c.value, "text", None)
                }
                item = {
                    "cell": c.coordinate, "value": value, "type": c.data_type,
                    "cached": values[ws.title][c.coordinate].value if formula else None,
                    "locked": c.protection.locked, "hidden_formula": c.protection.hidden,
                    "number_format": c.number_format, "style_id": c.style_id,
                    "fill": str(c.fill.fgColor), "comment": c.comment.text if c.comment else None,
                    "hyperlink": c.hyperlink.target if c.hyperlink else None,
                }
                cells.append(item)
                if formula:
                    try:
                        key = Translator(c.value, origin=c.coordinate).translate_formula("XFD1048576")
                    except Exception:
                        key = str(value)
                    if key not in groups:
                        groups[key] = {"example_cell": c.coordinate, "formula": value, "cells": []}
                    groups[key]["cells"].append(c.coordinate)
        sheet = {
            "name": ws.title, "state": ws.sheet_state, "dimension": ws.calculate_dimension(),
            "protection": dict(ws.protection), "freeze_panes": ws.freeze_panes,
            "auto_filter": ws.auto_filter.ref, "merged_ranges": [str(r) for r in ws.merged_cells],
            "hidden_rows": [i for i, d in ws.row_dimensions.items() if d.hidden],
            "hidden_columns": [i for i, d in ws.column_dimensions.items() if d.hidden],
            "local_names": [dict(n) for n in ws.defined_names.values()],
            "validations": [ET.tostring(v.to_tree(), encoding="unicode") for v in ws.data_validations.dataValidation],
            "conditional_formatting": [
                {"range": str(k.sqref), "rules": [ET.tostring(r.to_tree(), encoding="unicode") for r in rules]}
                for k, rules in ws.conditional_formatting._cf_rules.items()
            ],
            "tables": [ET.tostring(t.to_tree(), encoding="unicode") for t in ws.tables.values()],
            "unlocked_cells": [c.coordinate for row in ws for c in row if not c.protection.locked],
            "styled_blank_cells": [
                {"cell": c.coordinate, "style_id": c.style_id, "locked": c.protection.locked}
                for row in ws for c in row if c.value is None and c.has_style
            ],
            "charts": [ET.tostring(c.to_tree(), encoding="unicode") for c in ws._charts],
            "image_count": len(ws._images), "print_area": str(ws.print_area),
            "print_options": dict(ws.print_options), "page_setup": dict(ws.page_setup),
            "cell_count": len(cells), "formula_count": sum(c["type"] == "f" for c in cells),
            "cached_error_cells": [c["cell"] for c in cells if c["cached"] in (
                "#REF!", "#DIV/0!", "#VALUE!", "#N/A", "#NAME?", "#NUM!", "#SPILL!"
            )],
            "literal_error_cells": [c["cell"] for c in cells if c["type"] == "e"],
            "formula_groups": list(groups.values()), "cells": cells,
        }
        result["sheets"].append(sheet)
        readable.append(f"\n## {ws.title} ({sheet['dimension']}; {sheet['formula_count']} formulas)\n")
        for row in ws:
            parts = [f"{c.coordinate}={getattr(c.value, 'text', c.value)}" for c in row if c.value is not None]
            if parts:
                readable.append(" | ".join(parts))
    write_json(OUT / f"{path.stem}.audit.json", result)
    (OUT / f"{path.stem}.cells.txt").write_text("\n".join(readable), encoding="utf-8")
    return {
        "file": path.name, "sha256": result["sha256"], "warnings": result["parser_warnings"],
        "package_entries": len(result["package_entries"]),
        "names": result["defined_names"], "calculation": result["calculation"],
        "sheets": [{k: s[k] for k in (
            "name", "state", "dimension", "cell_count", "formula_count",
            "cached_error_cells", "literal_error_cells", "hidden_rows", "hidden_columns",
        )} | {
            "formula_groups": len(s["formula_groups"]), "validations": len(s["validations"]),
            "charts": len(s["charts"]), "images": s["image_count"],
        } for s in result["sheets"]],
    }


def main():
    summaries = [audit(p) for p in sorted(SOURCE.rglob("*.xlsx"))]
    write_json(OUT / "inventory.json", summaries)
    groups = []
    for path in sorted(OUT.glob("*.audit.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        groups.append(f"# {path.stem}")
        for s in data["sheets"]:
            groups.append(f"\n## {s['name']}\nProtection: {s['protection']}\n")
            for g in s["formula_groups"]:
                groups.append(f"{g['example_cell']} ({len(g['cells'])} cells): {g['formula']}")
            groups.extend(s["validations"])
            groups.append("Conditional formatting: " + str(s["conditional_formatting"]))
    (OUT / "formula-families.txt").write_text("\n".join(groups), encoding="utf-8")
    for p in SOURCE.rglob("*.docx"):
        with zipfile.ZipFile(p) as z:
            sections = []
            for name in z.namelist():
                if name.startswith("word/") and name.endswith(".xml"):
                    tree = ET.fromstring(z.read(name))
                    paragraphs = [
                        "".join(n.itertext()) for n in tree.iter()
                        if n.tag.endswith("}t")
                    ]
                    if paragraphs:
                        sections.append(f"## {name}\n" + "\n".join(paragraphs))
            (OUT / f"{p.stem}.txt").write_text("\n\n".join(sections), encoding="utf-8")
    for p in SOURCE.rglob("*.pdf"):
        pdf = PdfReader(p)
        text = "\n\n".join(f"## Page {i + 1}\n{page.extract_text()}" for i, page in enumerate(pdf.pages))
        (OUT / f"{p.stem}.txt").write_text(text, encoding="utf-8")
    print(json.dumps(summaries, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
