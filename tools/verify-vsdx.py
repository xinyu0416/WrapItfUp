#!/usr/bin/env python3
"""Audit WrapItfUp's native VSDX package and optionally its first-page SVG.

python tools/verify-vsdx.py drawing.vsdx [drawing.svg] [--out audit.json]
No extraction, network access, Visio installation or third-party modules.
A passing result describes the XML and cached geometry, not Visio behavior.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import posixpath
import re
import sys
from urllib.parse import unquote
import xml.etree.ElementTree as ET
from zipfile import ZipFile, BadZipFile

VISIO = "{http://schemas.microsoft.com/office/visio/2012/main}"
RID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
SVG = "{http://www.w3.org/2000/svg}"
DPI = 96


def text(element):
    return "" if element is None else "".join(element.itertext()).strip()


def cells(parent):
    return {c.get("N"): c for c in parent.findall(VISIO + "Cell")} if parent is not None else {}


def value(row, name, default=""):
    return row[name].get("V", default) if name in row else default


def number(row, name, default=None):
    return float(value(row, name, default))


def sections(shape, name):
    return shape.findall(f"{VISIO}Section[@N='{name}']")


def rows(section):
    return [r for r in section.findall(VISIO + "Row") if r.get("Del") != "1"]


def kind(shape):
    return shape.get("NameU", "").split(".")[0]


def clean(s):
    return " ".join(s.split())


def block_title(shape, prefix, require):
    """Read the visible title, independently of subtitles and grouped graphics."""
    if shape.get("Type") != "Group":
        return text(shape.find(VISIO + "Text")).partition("\n")[0]

    require(shape.find(VISIO + "Text") is None, f"{prefix}: group must not contain its own Text")
    require(value(cells(shape), "IsTextEditTarget") == "0",
            f"{prefix}: group must have IsTextEditTarget=0")
    children = shape.findall(f"{VISIO}Shapes/{VISIO}Shape")
    captions = [child for child in children if child.get("NameU", "").startswith("Caption.")]
    if not require(len(captions) == 1, f"{prefix}: expected one Caption.* child"):
        return ""
    caption = captions[0]
    require(caption is children[-1], f"{prefix}: caption must be the last (topmost) child")
    require(caption.get("Type") == "Shape" and caption.find(VISIO + "Shapes") is None,
            f"{prefix}: caption must be an independent shape")
    texts = caption.findall(VISIO + "Text")
    title = text(texts[0]) if texts else ""
    require(len(texts) == 1 and len(title.splitlines()) == 1,
            f"{prefix}: caption must contain one nonempty title without a subtitle")
    return title


def parse_source(path):
    """Count rendered objects from SVG primitives, independently of the exporter."""
    source = ET.parse(path).getroot()
    visible = [text(t) for t in source.iter(SVG + "text") if text(t)]
    blocks, wires, connector_labels, arrows = [], [], [], 0
    for g in source.iter(SVG + "g"):
        if g.find(SVG + "title") is None:
            continue
        rect = g.find(SVG + "rect")
        if (rect is not None and rect.get("stroke", "none") not in ("none", "transparent")
                and float(rect.get("stroke-width", "0")) > 1.2):
            blocks.append(text(next(g.iter(SVG + "text"), None)))
        texts = g.findall(SVG + "text")
        if texts and texts[0].get("text-anchor") == "middle" and rect is not None and rect.get("stroke") == "none":
            connector_labels.append(clean(" ".join(text(t) for t in texts)))
        paths = g.findall(SVG + "path")
        arrows += sum(p.get("d", "").strip().upper().endswith("Z") for p in paths)
        main = next((p for p in paths if "data-group-wire" in p.attrib), None)
        if main is not None:
            wires.append(main)
            wires.extend(p for p in paths if p is not main and p.get("stroke-dasharray")
                         and p.get("fill") == "none" and p.get("stroke") != "transparent")
        elif any(p.get("d", "").rstrip().upper().endswith("Z") for p in paths):
            wires.extend(p for p in paths if p.get("stroke") and p.get("fill", "none") == "none")
    return {
        "file": path.name, "pixels": [float(source.get(k)) for k in ("width", "height")],
        "block_names": blocks, "blocks": len(blocks), "connectors": len(wires),
        "dashed": sum(bool(w.get("stroke-dasharray")) for w in wires),
        "labels": visible, "arrows": arrows, "connector_labels": connector_labels,
    }


def rel_path(source):
    return posixpath.join(posixpath.dirname(source), "_rels", posixpath.basename(source) + ".rels")


def audit(path, source=None):
    errors = []
    report = {"file": path.name, "method": "OPC / Visio XML and cached coordinates only",
              "pages": [], "errors": errors}

    def require(condition, description):
        if not condition:
            errors.append(description)
        return condition

    report["bytes"] = path.stat().st_size
    report["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
    trees = {}
    with ZipFile(path) as package:
        names = set(package.namelist())
        require(len(names) == len(package.namelist()), "Duplicate ZIP entry")
        report["zip_crc_ok"] = package.testzip() is None
        require(report["zip_crc_ok"], "ZIP checksum mismatch")
        for part in sorted(names):
            if not part.endswith((".xml", ".rels")):
                require(False, f"Unexpected non-XML part: {part}")
                continue
            try:
                trees[part] = ET.fromstring(package.read(part))
            except ET.ParseError as e:
                errors.append(f"{part}: {e}")
    report.update(parts=len(names), xml_valid=len(trees))
    required = {"[Content_Types].xml", "_rels/.rels", "visio/document.xml",
                "visio/_rels/document.xml.rels", "visio/pages/pages.xml",
                "visio/pages/_rels/pages.xml.rels"}
    if not require(required <= trees.keys(), f"Missing or unreadable: {sorted(required - trees.keys())}"):
        return report

    types = trees["[Content_Types].xml"]
    declared = {t.get("PartName", "").lstrip("/") for t in types if t.get("PartName")}
    defaults = {t.get("Extension") for t in types if t.get("Extension")}
    for part in declared:
        require(part in names, f"Content-type target missing: {part}")
    for part in names - declared - {"[Content_Types].xml"}:
        require(part.rsplit(".", 1)[-1] in defaults, f"No content type: {part}")

    links = defaultdict(dict)
    for part, root in trees.items():
        if not part.endswith(".rels"):
            continue
        origin = "" if part == "_rels/.rels" else part.replace("/_rels/", "/")[:-5]
        require(not origin or origin in names, f"No source for {part}")
        for rel in root:
            key = rel.get("Id")
            require(key and key not in links[part], f"{part}: missing or duplicate relationship {key}")
            target = unquote(rel.get("Target", ""))
            require(rel.get("TargetMode") != "External", f"External dependency: {target}")
            target = posixpath.normpath(posixpath.join(posixpath.dirname(origin), target)).lstrip("/")
            require(target in trees, f"{part}: {key} -> missing {target}")
            links[part][key] = target

    for part, root in trees.items():
        for node in root.iter():
            if node.tag == VISIO + "Cell" and node.get("N") in ("TextBkgnd", "TextBkgndTrans"):
                errors.append(f"{part}: forbidden text background cell {node.get('N')}")
            if RID in node.attrib:
                require(node.get(RID) in links[rel_path(part)], f"{part}: unknown r:id {node.get(RID)}")
    report["relationship_parts"] = sum(p.endswith(".rels") for p in trees)
    report["relationships"] = sum(map(len, links.values()))
    reachable, stack = set(), [""]
    while stack:
        part = stack.pop()
        if part in reachable:
            continue
        reachable.add(part)
        stack.extend(links.get(rel_path(part), {}).values())
    for part in trees:
        if not part.endswith(".rels") and part != "[Content_Types].xml":
            require(part in reachable, f"Unreachable part: {part}")

    document = trees["visio/document.xml"]
    require(document.tag == VISIO + "VisioDocument", "Invalid document root or namespace")
    faces = sorted(f.get("NameU", "") for f in document.iter(VISIO + "FaceName"))
    report["fonts"] = faces
    for font in ("Calibri", "Microsoft JhengHei"):
        require(font in faces, f"Missing FaceName for {font}")
    page_list = "visio/pages/pages.xml"
    pages = trees[page_list].findall(VISIO + "Page")
    report["page_count"] = len(pages)
    require(pages, "No pages")
    require(len(pages) == len({p.get("ID") for p in pages}), "Duplicate page ID")
    page_targets = set()
    for index, page in enumerate(pages, start=1):
        tag = f"Page {index}"
        rel = page.find(VISIO + "Rel")
        target = links[rel_path(page_list)].get(rel.get(RID)) if rel is not None else None
        if not require(target in trees, f"{tag}: missing page contents"):
            continue
        require(target not in page_targets, f"{tag}: reused page contents")
        page_targets.add(target)
        content = trees[target]
        require(content.tag == VISIO + "PageContents", f"{tag}: incorrect page root")
        require(not list(content.iter(VISIO + "ForeignData")), f"{tag}: embedded image")
        size = cells(page.find(VISIO + "PageSheet"))
        px = [round(number(size, n, 0) * DPI, 3) for n in ("PageWidth", "PageHeight")]
        require(min(px) > 0, f"{tag}: invalid page size")
        shapes = list(content.iter(VISIO + "Shape"))
        by_id = {s.get("ID"): s for s in shapes}
        require(len(by_id) == len(shapes) and all(k and k.isdigit() for k in by_id),
                f"{tag}: duplicate or invalid shape IDs")
        kinds = Counter(map(kind, shapes))
        records = list(content.iter(VISIO + "Connect"))
        out = {"name": page.get("Name"), "part": target, "pixels": px, "shapes": len(shapes),
               "shape_types": dict(kinds), "blocks": kinds["Block"], "connectors": kinds["Connector"],
               "grouped_blocks": sum(kind(s) == "Block" and s.get("Type") == "Group" for s in shapes),
               "connection_records": len(records), "glued_ends": 0, "endpoint_formulas": 0,
               "text_objects": 0, "text_styles": 0, "wires": []}
        report["pages"].append(out)
        connections = defaultdict(list)
        for r in records:
            sid, dest = r.get("FromSheet"), r.get("ToSheet")
            require(sid in by_id and kind(by_id[sid]) == "Connector", f"{tag}: unknown connector {sid}")
            require(dest in by_id and kind(by_id[dest]) != "Connector", f"{tag}: invalid target {dest}")
            connections[sid].append(r)
        labels, blocks = [], []
        for sid, shape in by_id.items():
            prefix = f"{tag} shape {sid}"
            caption = text(shape.find(VISIO + "Text"))
            if caption:
                out["text_objects"] += 1
                labels.extend(t for t in caption.splitlines() if t.strip())
                styles = {r.get("IX"): cells(r) for sec in sections(shape, "Character") for r in rows(sec)}
                require(styles, f"{prefix}: missing text styles")
                for run in shape.iter(VISIO + "cp"):
                    require(run.get("IX") in styles, f"{prefix}: invalid character style {run.get('IX')}")
                for style in styles.values():
                    out["text_styles"] += 1
                    require(value(style, "Font") == "Calibri", f"{prefix}: missing Calibri")
                    require(value(style, "AsianFont") == "Microsoft JhengHei", f"{prefix}: missing CJK font")
                    require(number(style, "Size", 0) > 0, f"{prefix}: invalid font size")
            if kind(shape) == "Block":
                blocks.append(block_title(shape, prefix, require))
            if kind(shape) != "Connector":
                continue
            cs = cells(shape)
            wire = {"id": sid, "label": caption, "dashed": value(cs, "LinePattern", "1") != "1",
                    "line_color": value(cs, "LineColor"), "ends": [],
                    "arrows": [end for end in ("Begin", "End") if number(cs, end + "Arrow", 0) != 0]}
            out["wires"].append(wire)
            require(len(connections[sid]) == 2, f"{prefix}: expected two connection records")
            # IX=1 may draw a label backing. Only the IX=0 path has glued endpoints.
            paths = [sec for sec in sections(shape, "Geometry") if sec.get("IX") == "0"]
            require(len(paths) == 1, f"{prefix}: expected one connector path at Geometry IX=0")
            geo = [cells(r) for sec in paths for r in rows(sec)]
            require(len(geo) >= 2, f"{prefix}: incomplete geometry")
            for end, part in (("Begin", "9"), ("End", "12")):
                refs = [r for r in connections[sid] if r.get("FromCell") == end + "X"]
                if not require(len(refs) == 1, f"{prefix}: invalid {end} connection"):
                    continue
                r = refs[0]
                before = len(errors)
                dest = r.get("ToSheet")
                point = re.fullmatch(r"Connections\.X(\d+)", r.get("ToCell", ""))
                if dest not in by_id or not require(point, f"{prefix}: invalid connection point"):
                    continue
                n = int(point[1])
                require(r.get("FromPart") == part and r.get("ToPart") == str(99 + n),
                        f"{prefix}: invalid {end} parts")
                other = by_id[dest]
                points = [x for sec in sections(other, "Connection") for x in rows(sec)
                          if x.get("IX") == str(n - 1)]
                if not require(len(points) == 1, f"{prefix}: missing connection point {n} on {dest}"):
                    continue
                dst, point_cells = cells(other), cells(points[0])
                xy = []
                for axis in ("X", "Y"):
                    c = cs.get(end + axis)
                    formula = "" if c is None else c.get("F", "")
                    valid = all(re.search(rf"Sheet\.{dest}!Connections\.{a}{n}\b", formula, re.I)
                                for a in "XY")
                    if require(valid, f"{prefix}: {end}{axis} formula does not reference Sheet.{dest} point {n}"):
                        out["endpoint_formulas"] += 1
                    v = number(cs, end + axis, math.nan)
                    expected = number(dst, "Pin" + axis) - number(dst, "LocPin" + axis) + number(point_cells, axis)
                    require(abs(v - expected) < 0.001, f"{prefix}: {end}{axis} does not touch target")
                    if len(geo) >= 2:
                        offset = number(geo[0 if end == "Begin" else -1], axis)
                        require(abs(v - number(cs, "Begin" + axis) - offset) < 0.001,
                                f"{prefix}: geometry does not reach {end}{axis}")
                    xy.append(round(v * DPI, 3) if math.isfinite(v) else None)
                wire["ends"].append({"end": end, "shape": dest, "point": n, "px_from_bottom_left": xy})
                out["glued_ends"] += int(len(errors) == before)
        out["block_names"] = blocks
        out["dashed"] = sum(w["dashed"] for w in out["wires"])
        out["arrows"] = sum(len(w["arrows"]) for w in out["wires"])
        out["widths"] = re.findall(r"\b\d+\s*b\b", "\n".join(labels))
        if source and index == 1:
            ref = parse_source(source)
            out["source_svg"] = ref
            for key in ("blocks", "connectors", "dashed", "arrows"):
                require(out[key] == ref[key], f"{tag}: SVG {key} {ref[key]} vs VSDX {out[key]}")
            require(all(abs(a-b) < 0.1 for a, b in zip(px, ref["pixels"])), f"{tag}: page size differs from SVG")
            require(Counter(map(clean, blocks)) == Counter(map(clean, ref["block_names"])),
                    f"{tag}: block names differ from SVG")
            attached = Counter(clean(w["label"]) for w in out["wires"] if w["label"])
            expected_wire_labels = Counter(ref["connector_labels"])
            require(not expected_wire_labels - attached,
                    f"{tag}: labels not on connectors {dict(expected_wire_labels - attached)}")
            actual, expected = Counter(map(clean, labels)), Counter(map(clean, ref["labels"]))
            require(actual == expected, f"{tag}: missing labels {dict(expected-actual)}, extra {dict(actual-expected)}")
            widths = re.findall(r"\b\d+\s*b\b", "\n".join(ref["labels"]))
            require(Counter(widths) == Counter(out["widths"]), f"{tag}: wire widths differ from SVG")
    require(page_targets == set(links[rel_path(page_list)].values()), "Page relationships disagree with page count")
    return report


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vsdx", type=Path)
    parser.add_argument("svg", type=Path, nargs="?")
    parser.add_argument("--out", type=Path, help="write a UTF-8 copy of the JSON report")
    args = parser.parse_args()
    try:
        report = audit(args.vsdx, args.svg)
    except (BadZipFile, ET.ParseError, OSError, RuntimeError, ValueError, TypeError, KeyError) as e:
        report = {"file": args.vsdx.name, "errors": [f"{type(e).__name__}: {e}"]}
    report["ok"] = not report["errors"]
    data = json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False)
    if args.out:
        args.out.write_text(data + "\n", encoding="utf-8")
    print(data)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
