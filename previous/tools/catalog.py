"""Generate the Open Class indoor picker from the pinned web fairbook source."""
import hashlib, json, re, sys
from pathlib import Path

source = Path(sys.argv[1]).read_bytes()
assert hashlib.sha1(f"blob {len(source)}\0".encode()+source).hexdigest() == "dd5702e0f61a5110d405a395b7eece08d5a1c40b"
book = {}
current = None
continuation = False
for raw in source.decode().splitlines()[160:]:
    line = raw.strip().replace("**", "")
    if line.startswith("# "):
        dept = line[2:]
        current = None
        if dept != "Livestock":
            book[dept] = {}
    if dept == "Livestock":
        continue
    if line in ["HOUSE PLANTS","DESIGNS, PLANTERS, & TERRARIUMS","GROUND GARDENS"]:
        dept = "Flowers and Horticulture · " + line.title()
        book[dept] = {}
        current = None
    if re.match(r"^Class [0-9]+ - ", line):
        current = []
        assert line not in book[dept]
        book[dept][line] = current
    lot = re.fullmatch(r"(\d+)\.\s*(.+)", line)
    if current is not None and lot:
        # Youth Photography restarts Markdown lists twice. Its text refers to lots 5 and 16.
        number = len(current)+1 if dept == "Youth" and "Photography" in line_class else lot[1]
        current.append(f"{number} · {lot[2]}")
        continuation = True
    else:
        if continuation and line and line != "---" and not re.match(r"^Class [0-9]+ - ", line) and current:
            current[-1] += " " + line
        continuation = False
    if re.match(r"^Class [0-9]+ - ", line):
        line_class = line

for name, lots in book["Sewing"].items():
    if name.split()[1] in ("10","11","12"):
        lots.extend(book["Sewing"]["Class 13 - Crochet"])
quilts = book["Sewing"]["Class 4 - Quilts"]
book["Sewing"]["Class 4 - Quilts"] = [f"{s} / {v}" for s in
    ["A. Hand Quilted","B. Machine Quilted","C. Tied","D. Paper Pieced"] for v in quilts]
photos = book["Photography"]["Class 1 - Photography"]
book["Photography"] = {f"Class 1 - Photography · {key}":photos for key in
    ["A. Color","B. Black and White","C. Digitally Enhanced"]}
book["Photography"]["Class 1 - Photography · D. Photo Story"] = []
for dep, classes in book.items():
    for name,lots in classes.items():
        if not lots:
            lots.append("Class entry")
        if len(lots) != len(set(lots)):
            raise ValueError((dep,name))
print("export const catalog = " + json.dumps(book,ensure_ascii=False,indent=2))
