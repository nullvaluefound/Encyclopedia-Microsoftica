"""Parse the published Python excerpts without running them."""

import ast
import json
import sys

sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")
rows = json.load(sys.stdin.buffer)
if not rows:
    raise ValueError("No examples received")

errors = 0
for row in rows:
    try:
        ast.parse(row["python"], filename=row["id"])
    except (SyntaxError, ValueError) as exc:
        print(row["id"], exc, file=sys.stderr)
        errors += 1

print(f"Python · {len(rows)} samples · {errors} invalid snippets")
sys.exit(int(errors != 0))
