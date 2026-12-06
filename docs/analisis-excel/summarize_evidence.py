"""Compare source formula caches with Excel recalculation and map static dependencies."""
import hashlib
import json
from collections import Counter
from pathlib import Path

from openpyxl.formula import Tokenizer
from openpyxl.utils.cell import coordinate_from_string, column_index_from_string, range_boundaries, get_column_letter

OUT = Path(__file__).resolve().parent


def dump(name, value):
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    baseline = json.loads((OUT / "excel-recalculated-baseline.json").read_text(encoding="utf-8-sig"))
    summaries = []
    for path in sorted(OUT.glob("*.audit.json")):
        audit = json.loads(path.read_text(encoding="utf-8"))
        runtime = next(w for w in baseline["workbooks"] if w["path"] == audit["path"])
        formulas, dependencies, unresolved, functions = {}, {}, [], Counter()
        for sheet in audit["sheets"]:
            for c in sheet["cells"]:
                if c["type"] == "f":
                    formulas[f"{sheet['name']}!{c['cell']}"] = c["value"] if isinstance(c["value"], str) else c["value"]["text"]
        for key, formula in formulas.items():
            local_sheet = key.rsplit("!", 1)[0]
            refs = set()
            for token in Tokenizer(formula).items:
                if token.type == "FUNC" and token.subtype == "OPEN":
                    functions[token.value[:-1]] += 1
                if token.type != "OPERAND" or token.subtype != "RANGE":
                    continue
                text = token.value
                target_sheet, address = text.rsplit("!", 1) if "!" in text else (local_sheet, text)
                target_sheet = target_sheet.strip("'").replace("''", "'")
                try:
                    if target_sheet not in [s["name"] for s in audit["sheets"]]:
                        raise ValueError("unknown sheet")
                    c1, r1, c2, r2 = range_boundaries(address)
                    if None in (c1, r1, c2, r2):
                        raise ValueError("unbounded range")
                    for row in range(r1, r2 + 1):
                        for col in range(c1, c2 + 1):
                            refs.add(f"{target_sheet}!{get_column_letter(col)}{row}")
                except (ValueError, TypeError) as exc:
                    unresolved.append({"cell": key, "reference": text, "reason": str(exc)})
            dependencies[key] = sorted(refs)
        active, done, cycles = set(), set(), []

        def visit(key):
            if key in active:
                cycles.append(key)
                return
            if key in done:
                return
            active.add(key)
            for ref in dependencies[key]:
                if ref in formulas:
                    visit(ref)
            active.remove(key)
            done.add(key)

        for key in formulas:
            visit(key)
        changes, type_changes, equivalent_errors, blanks_to_zero = [], 0, 0, 0
        for sheet in audit["sheets"]:
            rs = next(s for s in runtime["sheets"] if s["name"] == sheet["name"])
            vals = {(v["row"], v["column"]): v["value"] for v in rs["values"]}
            for c in sheet["cells"]:
                if c["type"] != "f":
                    continue
                col, row = coordinate_from_string(c["cell"])
                actual = vals.get((row, column_index_from_string(col)))
                cached = c["cached"]
                if cached == actual or (cached in (None, "") and actual in (None, "")):
                    continue
                if cached == "#N/A" and actual in (-2146826246, 2042):
                    equivalent_errors += 1
                    continue
                try:
                    number = float(cached[:-1]) / 100 if isinstance(cached, str) and cached.endswith("%") else float(cached)
                    if abs(number - float(actual)) < 1e-7:
                        type_changes += 1
                        continue
                except (ValueError, TypeError):
                    pass
                if cached is None and actual == 0:
                    blanks_to_zero += 1
                changes.append({"sheet": sheet["name"], "cell": c["cell"], "cached": cached, "recalculated": actual})
        summary = {
            "source": audit["path"],
            "source_sha256_unchanged": hashlib.sha256(Path(audit["path"]).read_bytes()).hexdigest() == audit["sha256"],
            "formula_count": len(formulas),
            "functions": functions,
            "static_reference_count": sum(map(len, dependencies.values())),
            "unresolved_references": unresolved,
            "static_cycles": cycles,
            "cache_equivalent_numeric_representation_changes": type_changes,
            "cache_equivalent_error_representation_changes": equivalent_errors,
            "cache_blank_to_zero_changes": blanks_to_zero,
            "cache_other_or_blank_changes": changes,
            "limitations": [
                "Dependency edges include all IF branches, not observed execution paths.",
                "OFFSET dynamic results are not expanded; explicit argument references are included.",
                "Excel baseline is one input state; probes cover selected boundaries, not every possible input.",
            ],
        }
        dump(f"{path.stem}.dependencies.json", dependencies)
        dump(f"{path.stem}.cache-comparison.json", summary)
        summaries.append(summary)
    dump("verification-summary.json", summaries)
    print(json.dumps(summaries, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
