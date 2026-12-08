#!/usr/bin/env python3
"""Extract pharmaceutical trade names, alternatives, dosage forms, and pack sizes from PDF tables."""

from __future__ import annotations

import contextlib
import io
import json
import os
import re
import sys
import unicodedata
from typing import Any

with contextlib.redirect_stdout(io.StringIO()):
    import pymupdf  # noqa: E402


LIGATURE_FIXES: list[tuple[str, str]] = [
    ("االسم", "الاسم"),
    ("االصناف", "الأصناف"),
    ("االحتقان", "الاحتقان"),
    ("لألطفال", "للأطفال"),
    ("نزالت", "نزلات"),
    ("عالج", "علاج"),
    ("بالس", "بلاس"),
    ("ميالميت", "ميلاميت"),
]


def fix_arabic_pdf_ligatures(text: str) -> str:
    if not text:
        return ""
    # Normalize presentation forms (keep base Arabic letters clean)
    s = unicodedata.normalize("NFKC", text)
    # Remove zero-width / directional formatting marks
    s = re.sub(r"[\u200e\u200f\u202a-\u202e\ufeff]", "", s)
    for bad, good in LIGATURE_FIXES:
        s = s.replace(bad, good)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def clean_cell_text(text: str) -> str:
    s = fix_arabic_pdf_ligatures(text)
    s = s.strip(" ،,")
    # Clean stray spacing around dashes while keeping hyphens inside compound names
    s = re.sub(r"\s*،\s*", " ، ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def split_alternative_brands(raw_alt: str) -> list[str]:
    if not raw_alt:
        return []
    # Keep hyphenated terms across line wraps (e.g. "أكواكس-\n،أتش" or "ابيسال-\nعلاج الاحتقان")
    normalized_lines = raw_alt.replace("\r\n", "\n")
    normalized_lines = re.sub(r"-\s*\n\s*[،,]?\s*", "-", normalized_lines)
    # Fix inline "-\n" or "- ،" before short suffix like "أتش"
    normalized_lines = re.sub(r"-\s*[،,]\s*", "-", normalized_lines)
    cleaned = "\n".join(
        fix_arabic_pdf_ligatures(ln) for ln in normalized_lines.split("\n")
    )
    # Split multi-brand lists separated by Arabic comma, Latin comma, semicolon, or newline
    parts = re.split(r"[،,;\n]+", cleaned)
    result: list[str] = []
    seen: set[str] = set()
    for part in parts:
        p = re.sub(r"\s+", " ", part).strip(" -،,;")
        if not p:
            continue
        p = re.sub(r"\s*-\s*$", "", p).strip()
        if not p:
            continue
        key = p.lower()
        if key not in seen:
            seen.add(key)
            result.append(p)
    return result


def extract_cell_from_rawdict(
    rawdict: dict[str, Any],
    bbox: tuple[float, float, float, float],
    preserve_lines: bool = False,
) -> str:
    x0, y0, x1, y1 = bbox
    # Group spans whose char centroids lie inside the cell bbox.
    # Sort lines top-to-bottom (y bucket ~ 5pt) and RTL spans right-to-left (-x_center).
    span_fragments: list[tuple[float, float, str]] = []
    for block in rawdict.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                chars = span.get("chars", [])
                if not chars:
                    continue
                picked: list[tuple[float, float, str]] = []
                for ch in chars:
                    cb = ch.get("bbox")
                    if not cb:
                        continue
                    cx = (cb[0] + cb[2]) * 0.5
                    cy = (cb[1] + cb[3]) * 0.5
                    if x0 <= cx <= x1 and y0 <= cy <= y1:
                        picked.append((cx, cy, ch.get("c", "")))
                if not picked:
                    continue
                frag_text = "".join(t[2] for t in picked)
                avg_x = sum(t[0] for t in picked) / len(picked)
                avg_y = sum(t[1] for t in picked) / len(picked)
                span_fragments.append((avg_y, avg_x, frag_text))

    if not span_fragments:
        return ""

    # Cluster into visual horizontal lines by y proximity
    span_fragments.sort(key=lambda t: t[0])
    lines: list[list[tuple[float, float, str]]] = []
    for item in span_fragments:
        if not lines or abs(item[0] - lines[-1][0][0]) > 5.0:
            lines.append([item])
        else:
            lines[-1].append(item)

    has_arabic = any(
        "\u0600" <= ch <= "\u06ff" for _, _, txt in span_fragments for ch in txt
    )

    line_strings: list[str] = []
    for ln in lines:
        if has_arabic:
            # Visual RTL: right-to-left within the row unless purely Latin/numbers
            ln.sort(key=lambda t: -t[1])
        else:
            ln.sort(key=lambda t: t[1])
        joined = " ".join(t[2].strip() for t in ln if t[2].strip())
        if joined:
            line_strings.append(joined)

    if preserve_lines:
        return "\n".join(clean_cell_text(ln) for ln in line_strings if clean_cell_text(ln))
    return clean_cell_text(" ".join(line_strings))


def detect_column_map(header_cells: list[str]) -> dict[str, int]:
    col_map: dict[str, int] = {}
    for idx, val in enumerate(header_cells):
        norm = clean_cell_text(val)
        if norm in ("م", "NO", "No", "#"):
            col_map["rowNumber"] = idx
        elif "الاسم" in norm and "التجاري" in norm or "Product" in norm:
            col_map["tradeName"] = idx
        elif "البديل" in norm or "Alternative" in norm:
            col_map["alternative"] = idx
        elif "الوحدة" in norm or "Unit" in norm:
            col_map["unit"] = idx
        elif "الشكل" in norm or "Form" in norm:
            col_map["form"] = idx
        elif "الحجم" in norm or "Size" in norm:
            col_map["size"] = idx
        elif "عبوة" in norm or "الكرتون" in norm:
            col_map["carton"] = idx
    return col_map


def extract_pdf(pdf_path: str) -> dict[str, Any]:
    doc = pymupdf.open(pdf_path)
    file_name = os.path.basename(pdf_path)
    rows_out: list[dict[str, Any]] = []
    current_section = "main"

    for page_idx in range(len(doc)):
        page = doc[page_idx]
        page_num = page_idx + 1
        rawdict = page.get_text("rawdict")
        with contextlib.redirect_stdout(io.StringIO()):
            tables = page.find_tables()

        if tables and tables.tables:
            for tbl in tables.tables:
                col_map: dict[str, int] = {}
                for r in tbl.rows:
                    cells_text = [
                        extract_cell_from_rawdict(rawdict, c, preserve_lines=False) if c else ""
                        for c in r.cells
                    ]
                    cells_multiline = [
                        extract_cell_from_rawdict(rawdict, c, preserve_lines=True) if c else ""
                        for c in r.cells
                    ]
                    joined_row = " ".join(c for c in cells_text if c).strip()
                    if not joined_row:
                        continue

                    # Detect section heading row (like "قسم الأصناف النسائيه" or "قسم الأصناف الجديدة")
                    non_empty = [c for c in cells_text if c]
                    if len(non_empty) <= 2 and any("قسم" in c for c in non_empty):
                        current_section = non_empty[0]
                        continue

                    # Detect table header row
                    detected = detect_column_map(cells_text)
                    if "tradeName" in detected and "alternative" in detected:
                        col_map = detected
                        continue

                    if not col_map:
                        # Fallback standard 7-col layout from UMCO coding sheet
                        col_map = {
                            "rowNumber": 0,
                            "tradeName": 1,
                            "alternative": 2,
                            "unit": 3,
                            "form": 4,
                            "size": 5,
                            "carton": 6,
                        }

                    def get_col(key: str) -> str:
                        idx = col_map.get(key)
                        if idx is None or idx >= len(cells_text):
                            return ""
                        return cells_text[idx]

                    row_num_str = get_col("rowNumber")
                    trade_name = get_col("tradeName")
                    alt_idx = col_map.get("alternative")
                    raw_alt = (
                        cells_multiline[alt_idx]
                        if alt_idx is not None and alt_idx < len(cells_multiline)
                        else get_col("alternative")
                    )
                    unit = get_col("unit")
                    form = get_col("form")
                    pack_size = get_col("size")

                    if not trade_name and not raw_alt:
                        continue

                    row_num: int | None = None
                    m_num = re.search(r"\d+", row_num_str)
                    if m_num:
                        row_num = int(m_num.group(0))

                    alternatives = split_alternative_brands(raw_alt)
                    rows_out.append(
                        {
                            "pdfPageNumber": page_num,
                            "pdfRowNumber": row_num,
                            "section": current_section,
                            "extractedProductName": trade_name,
                            "rawAlternativeText": raw_alt,
                            "alternativeNames": alternatives,
                            "unit": unit,
                            "dosageForm": form,
                            "packSize": pack_size,
                        }
                    )
        else:
            # Non-table PDF fallback: line-by-line extraction
            text = fix_arabic_pdf_ligatures(page.get_text("text"))
            for line_idx, line in enumerate(text.splitlines(), start=1):
                line = clean_cell_text(line)
                if not line:
                    continue
                if "قسم" in line and len(line) < 45:
                    current_section = line
                    continue
                parts = [p.strip() for p in re.split(r"\t+|\s{3,}", line) if p.strip()]
                if len(parts) >= 2:
                    rows_out.append(
                        {
                            "pdfPageNumber": page_num,
                            "pdfRowNumber": line_idx,
                            "section": current_section,
                            "extractedProductName": parts[0],
                            "rawAlternativeText": parts[1],
                            "alternativeNames": split_alternative_brands(parts[1]),
                            "unit": "",
                            "dosageForm": parts[2] if len(parts) > 2 else "",
                            "packSize": parts[3] if len(parts) > 3 else "",
                        }
                    )

    return {
        "sourcePdfFile": file_name,
        "pageCount": len(doc),
        "rowCount": len(rows_out),
        "rows": rows_out,
    }


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing PDF path"}, ensure_ascii=False))
        sys.exit(1)
    pdf_path = sys.argv[1]
    if not os.path.exists(pdf_path):
        print(json.dumps({"error": f"PDF file not found: {pdf_path}"}, ensure_ascii=False))
        sys.exit(1)
    data = extract_pdf(pdf_path)
    print(json.dumps(data, ensure_ascii=False))


if __name__ == "__main__":
    main()
