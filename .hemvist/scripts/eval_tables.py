#!/usr/bin/env python3
"""
.hemvist/scripts/eval_tables.py

Evaluates deterministic formulas in Markdown tables.
Scans for Markdown tables followed by a <!-- FORMULAS: ... --> block.

Column references in a formula must be backtick-quoted, e.g.:
    Monthly Gross Revenue (SEK) = `Hourly Rate (SEK)` * `Hours / Week` * 4.2

Usage:
    uv run .hemvist/scripts/eval_tables.py [--check] <file.md> [file2.md ...]

--check reports whether any file is stale (without writing) and exits
with status 1 if so; used by the pre-commit hook.

Exit codes: 0 ok, 1 stale (--check only), 2 formula error. A file with a
formula error is never written, in either mode.
"""

import ast
import operator
import re
import sys
from pathlib import Path
from typing import NamedTuple

FORMULA_BLOCK_REGEX = re.compile(r'<!--\s*FORMULAS:\s*\n(.*?)\n\s*-->', re.DOTALL)
TABLE_AND_FORMULAS_REGEX = re.compile(r'((?:[ \t]*\|[^\n]+\|[ \t]*\n)+)\s*(<!--\s*FORMULAS:\s*\n.*?\n\s*-->)', re.DOTALL)

_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
_UNARYOPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}
_FUNCS = {"round": round, "min": min, "max": max, "abs": abs}


class FormulaError(ValueError):
    pass


class Result(NamedTuple):
    changed: bool
    errors: list


class _Unparseable(NamedTuple):
    """A cell that holds something non-numeric (e.g. "TBD"). Stored in place
    of a value so that referencing it from a formula fails loudly, instead of
    silently being treated as 0."""
    column: str
    raw: str


def parse_number(val_str):
    if not val_str:
        return None
    cleaned = re.sub(r'[,_\s]', '', val_str.strip())
    try:
        if '.' in cleaned:
            return float(cleaned)
        return int(cleaned)
    except ValueError:
        m = re.match(r'^-?\d+(\.\d+)?', cleaned)
        if m:
            num = m.group(0)
            return float(num) if '.' in num else int(num)
        return None


def format_number(val):
    if isinstance(val, float):
        if val.is_integer():
            return f"{int(val):,}".replace(",", " ")
        return f"{val:,.2f}".replace(",", " ")
    elif isinstance(val, int):
        return f"{val:,}".replace(",", " ")
    return str(val)


def _substitute_columns(expr, row_dict):
    """Replace each backtick-quoted `Column Name` reference with a safe
    placeholder identifier, using exact literal matching (no regex fuzz).
    This is what lets column names contain spaces/parens/slashes without
    any risk of one name partially matching another."""
    placeholders = {}
    out = []
    i = 0
    while i < len(expr):
        if expr[i] == '`':
            end = expr.find('`', i + 1)
            if end == -1:
                raise FormulaError(f"Unterminated `column` reference in: {expr}")
            col_name = expr[i + 1:end]
            if col_name not in row_dict:
                raise FormulaError(f"Unknown column reference: `{col_name}`")
            value = row_dict[col_name]
            if isinstance(value, _Unparseable):
                raise FormulaError(
                    f"Column `{value.column}` holds non-numeric value "
                    f"{value.raw!r} -- refusing to treat it as 0"
                )
            placeholder = f"_col{len(placeholders)}"
            placeholders[placeholder] = value
            out.append(placeholder)
            i = end + 1
        else:
            out.append(expr[i])
            i += 1
    return ''.join(out), placeholders


def _eval_ast(node, names):
    if isinstance(node, ast.Expression):
        return _eval_ast(node.body, names)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.Name):
        if node.id not in names:
            raise FormulaError(f"Unknown identifier: {node.id}")
        return names[node.id]
    if isinstance(node, ast.BinOp) and type(node.op) in _BINOPS:
        return _BINOPS[type(node.op)](_eval_ast(node.left, names), _eval_ast(node.right, names))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARYOPS:
        return _UNARYOPS[type(node.op)](_eval_ast(node.operand, names))
    if (
        isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id in _FUNCS
        and not node.keywords
    ):
        args = [_eval_ast(a, names) for a in node.args]
        return _FUNCS[node.func.id](*args)
    raise FormulaError(f"Disallowed expression element: {ast.dump(node)}")


def eval_expression(expr, row_dict):
    sanitized_expr, placeholders = _substitute_columns(expr, row_dict)
    try:
        tree = ast.parse(sanitized_expr, mode='eval')
    except SyntaxError as e:
        raise FormulaError(f"Could not parse expression: {e}") from e
    try:
        return _eval_ast(tree, placeholders)
    except (ArithmeticError, TypeError, ValueError) as e:
        if isinstance(e, FormulaError):
            raise
        raise FormulaError(f"{type(e).__name__}: {e}") from e


def process_table_and_formulas(table_text, formula_text):
    errors = []
    lines = [l.strip() for l in table_text.strip().split('\n') if l.strip()]
    if len(lines) < 2:
        return table_text, errors

    # Parse headers and alignments
    header_cells = [c.strip() for c in lines[0].strip('|').split('|')]
    separator_line = lines[1]
    alignments = [c.strip() for c in separator_line.strip('|').split('|')]
    # A malformed separator row must not shift or crash the re-alignment pass.
    alignments = (alignments + [''] * len(header_cells))[:len(header_cells)]
    data_rows = [[c.strip() for c in line.strip('|').split('|')] for line in lines[2:]]

    for row in data_rows:
        if len(row) > len(header_cells):
            errors.append(
                f"Row has {len(row)} cells but the table has "
                f"{len(header_cells)} columns: {' | '.join(row)}"
            )

    # Parse formula definitions: Target Column = Expression
    formulas = []
    for line in formula_text.strip().split('\n'):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if '=' in line:
            target_col, expr = line.split('=', 1)
            target_col = target_col.strip().strip('`')
            expr = expr.strip()
            if target_col in header_cells:
                formulas.append((header_cells.index(target_col), expr))
            else:
                errors.append(
                    f"Formula targets a column that is not in the table header: "
                    f"'{target_col}' (headers: {', '.join(header_cells)})"
                )

    # Evaluate row by row
    for row in data_rows:
        row_dict = {}
        for idx, col in enumerate(header_cells):
            raw = row[idx].strip() if idx < len(row) else ''
            if not raw:
                row_dict[col] = 0
                continue
            val = parse_number(raw)
            row_dict[col] = val if val is not None else _Unparseable(col, raw)

        for col_idx, expr in formulas:
            try:
                res = eval_expression(expr, row_dict)
                row[col_idx] = format_number(res)
                row_dict[header_cells[col_idx]] = res
            except FormulaError as e:
                errors.append(
                    f"Formula '{expr}' failed on row "
                    f"[{' | '.join(row)}]: {e}"
                )

    # Re-align table columns
    col_widths = [len(h) for h in header_cells]
    for row in data_rows:
        for idx, cell in enumerate(row):
            if idx < len(col_widths):
                col_widths[idx] = max(col_widths[idx], len(cell))

    formatted_lines = []
    formatted_lines.append("| " + " | ".join(h.ljust(col_widths[i]) for i, h in enumerate(header_cells)) + " |")
    sep_cells = []
    for i, a in enumerate(alignments):
        w = max(col_widths[i], 3)
        if a.startswith(':') and a.endswith(':'):
            sep_cells.append(':' + '-' * (w - 2) + ':')
        elif a.endswith(':'):
            sep_cells.append('-' * (w - 1) + ':')
        elif a.startswith(':'):
            sep_cells.append(':' + '-' * (w - 1))
        else:
            sep_cells.append('-' * w)
    formatted_lines.append("| " + " | ".join(sep_cells) + " |")

    for row in data_rows:
        formatted_lines.append("| " + " | ".join(row[i].ljust(col_widths[i]) if i < len(row) else "".ljust(col_widths[i]) for i in range(len(header_cells))) + " |")

    return "\n".join(formatted_lines), errors


def process_text(content):
    """Evaluate every formula-backed table in a piece of markdown. Returns (new_content, errors).
    The same logic process_file applies to a file; the app uses it for table edits."""
    errors = []

    def replacer(match):
        table_text = match.group(1)
        formulas_full = match.group(2)
        m = FORMULA_BLOCK_REGEX.search(formulas_full)
        if not m:
            return match.group(0)
        formula_inner = m.group(1)
        updated_table, table_errors = process_table_and_formulas(table_text, formula_inner)
        errors.extend(table_errors)
        return f"{updated_table}\n\n{formulas_full}"

    return TABLE_AND_FORMULAS_REGEX.sub(replacer, content), errors


def process_file(file_path, check=False):
    path = Path(file_path)
    if not path.exists():
        return Result(False, [f"File not found: {file_path}"])

    content = path.read_text(encoding='utf-8')
    new_content, errors = process_text(content)

    for err in errors:
        print(f"{file_path}: {err}", file=sys.stderr)

    # A file with failing formulas is never written: a partially evaluated
    # table is worse than one that still visibly needs a run.
    if errors:
        return Result(new_content != content, errors)

    if new_content != content:
        if check:
            print(f"Stale: {file_path} (run without --check to update)", file=sys.stderr)
        else:
            path.write_text(new_content, encoding='utf-8')
            print(f"Updated formulas in {file_path}")
        return Result(True, [])

    print(f"No changes needed in {file_path}")
    return Result(False, [])


if __name__ == '__main__':
    argv = sys.argv[1:]
    check = False
    if argv and argv[0] == '--check':
        check = True
        argv = argv[1:]

    if not argv:
        print("Usage: uv run .hemvist/scripts/eval_tables.py [--check] <file.md> [file2.md ...]")
        sys.exit(1)

    stale = False
    failed = False
    for target in argv:
        result = process_file(target, check=check)
        if result.errors:
            failed = True
        elif result.changed and check:
            stale = True

    if failed:
        print("Formula errors above must be fixed before this file can be "
              "evaluated.", file=sys.stderr)
        sys.exit(2)
    if check and stale:
        sys.exit(1)
