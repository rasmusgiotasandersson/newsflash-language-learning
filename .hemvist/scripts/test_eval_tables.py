#!/usr/bin/env python3
"""
.hemvist/scripts/test_eval_tables.py

Run with: uv run .hemvist/scripts/test_eval_tables.py
"""

import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent))
from eval_tables import eval_expression, FormulaError, process_file, process_text


class TestEvalExpression(unittest.TestCase):
    def test_basic_arithmetic(self):
        row = {"Hourly Rate (SEK)": 2000, "Hours / Week": 8}
        result = eval_expression("`Hourly Rate (SEK)` * `Hours / Week` * 4.2", row)
        self.assertEqual(result, 67200)

    def test_similarly_named_columns_do_not_collide(self):
        # "Rate" is a substring of "Hourly Rate (SEK)" -- must not confuse them.
        row = {"Rate": 10, "Hourly Rate (SEK)": 2000}
        result = eval_expression("`Rate` + `Hourly Rate (SEK)`", row)
        self.assertEqual(result, 2010)

    def test_unknown_column_raises(self):
        with self.assertRaises(FormulaError):
            eval_expression("`Does Not Exist` * 2", {"Hours": 8})

    def test_unquoted_bare_name_raises(self):
        # Column references must be backtick-quoted; bare names are rejected
        # rather than silently matched.
        with self.assertRaises(FormulaError):
            eval_expression("Hours * 2", {"Hours": 8})

    def test_disallowed_call_raises(self):
        with self.assertRaises(FormulaError):
            eval_expression("__import__('os').system('echo hi')", {})

    def test_disallowed_attribute_access_raises(self):
        with self.assertRaises(FormulaError):
            eval_expression("().__class__", {})

    def test_whitelisted_functions_work(self):
        row = {"A": 3.456, "B": -5}
        self.assertEqual(eval_expression("round(`A`, 1)", row), 3.5)
        self.assertEqual(eval_expression("abs(`B`)", row), 5)


class TestProcessFileIdempotent(unittest.TestCase):
    def test_running_twice_is_a_no_op(self):
        import tempfile

        content = (
            "| Rate | Hours | Total |\n"
            "| :--- | :---- | :---- |\n"
            "| 100  | 8     | 0     |\n"
            "\n"
            "<!-- FORMULAS:\n"
            "Total = `Rate` * `Hours`\n"
            "-->\n"
        )
        with tempfile.NamedTemporaryFile("w", suffix=".md", delete=False) as f:
            f.write(content)
            path = f.name

        try:
            first = process_file(path)
            self.assertTrue(first.changed)
            self.assertEqual(first.errors, [])
            first_pass = Path(path).read_text()

            second = process_file(path)
            second_pass = Path(path).read_text()

            self.assertFalse(second.changed)
            self.assertEqual(first_pass, second_pass)
            self.assertIn("800", first_pass)
        finally:
            Path(path).unlink()


class TestCheckMode(unittest.TestCase):
    def _write_table(self, content):
        import tempfile

        with tempfile.NamedTemporaryFile("w", suffix=".md", delete=False) as f:
            f.write(content)
            return f.name

    def test_check_detects_stale_table_without_writing(self):
        stale_content = (
            "| Rate | Hours | Total |\n"
            "| :--- | :---- | :---- |\n"
            "| 100  | 8     | 0     |\n"
            "\n"
            "<!-- FORMULAS:\n"
            "Total = `Rate` * `Hours`\n"
            "-->\n"
        )
        path = self._write_table(stale_content)
        try:
            self.assertTrue(process_file(path, check=True).changed)
            # check mode must not write
            self.assertEqual(Path(path).read_text(), stale_content)
        finally:
            Path(path).unlink()

    def test_check_passes_on_up_to_date_table(self):
        stale_content = (
            "| Rate | Hours | Total |\n"
            "| :--- | :---- | :---- |\n"
            "| 100  | 8     | 0     |\n"
            "\n"
            "<!-- FORMULAS:\n"
            "Total = `Rate` * `Hours`\n"
            "-->\n"
        )
        path = self._write_table(stale_content)
        try:
            process_file(path)  # bring it up to date
            self.assertFalse(process_file(path, check=True).changed)
        finally:
            Path(path).unlink()


class TestFormulaErrorsFailLoudly(unittest.TestCase):
    """Every case here used to pass silently, or crash with a traceback."""

    def _run(self, table, formulas):
        import tempfile

        content = f"{table}\n<!-- FORMULAS:\n{formulas}\n-->\n"
        with tempfile.NamedTemporaryFile("w", suffix=".md", delete=False) as f:
            f.write(content)
            path = f.name
        try:
            return process_file(path), Path(path).read_text(), content
        finally:
            Path(path).unlink()

    TABLE = (
        "| Rate | Hours | Total |\n"
        "| :--- | :---- | :---- |\n"
        "| 100  | 8     | 0     |\n"
    )

    def test_non_numeric_cell_is_an_error_not_a_zero(self):
        table = self.TABLE.replace("| 100  |", "| TBD  |")
        result, after, before = self._run(table, "Total = `Rate` * `Hours`")
        self.assertTrue(result.errors)
        self.assertIn("TBD", result.errors[0])
        self.assertEqual(after, before)  # never written

    def test_empty_cell_still_counts_as_zero(self):
        table = self.TABLE.replace("| 100  |", "|      |")
        result, _, _ = self._run(table, "Total = `Rate` * `Hours`")
        self.assertEqual(result.errors, [])

    def test_misspelled_target_column_is_an_error(self):
        result, _, _ = self._run(self.TABLE, "Totl = `Rate` * `Hours`")
        self.assertTrue(result.errors)
        self.assertIn("Totl", result.errors[0])

    def test_division_by_zero_is_reported_not_raised(self):
        result, _, _ = self._run(self.TABLE, "Total = `Rate` / (`Hours` - 8)")
        self.assertTrue(result.errors)
        self.assertIn("ZeroDivisionError", result.errors[0])

    def test_malformed_expression_is_reported_not_raised(self):
        result, _, _ = self._run(self.TABLE, "Total = `Rate` * * `Hours`")
        self.assertTrue(result.errors)

    def test_extra_cells_are_an_error_not_silently_dropped(self):
        table = self.TABLE.replace("| 100  | 8     | 0     |",
                                   "| 100  | 8     | 0     | stray |")
        result, after, before = self._run(table, "Total = `Rate` * `Hours`")
        self.assertTrue(result.errors)
        self.assertEqual(after, before)
        self.assertIn("stray", after)


class TestProcessText(unittest.TestCase):
    TABLE = "| Rate | Hours | Total |\n|---|---|---|\n| 100 | 8 | 0 |\n\n<!-- FORMULAS:\nTotal = `Rate` * `Hours`\n-->\n"

    def test_computes_and_aligns_without_a_file(self):
        out, errors = process_text(self.TABLE)
        self.assertEqual(errors, [])
        self.assertIn("| 100  | 8     | 800   |", out)
        self.assertTrue(out.endswith("<!-- FORMULAS:\nTotal = `Rate` * `Hours`\n-->\n"))

    def test_reports_errors_and_leaves_other_text_alone(self):
        bad = self.TABLE.replace("| 100 |", "| TBD |")
        out, errors = process_text("Intro\n\n" + bad + "\nOutro\n")
        self.assertTrue(any("non-numeric" in e for e in errors))
        self.assertTrue(out.startswith("Intro\n\n") and out.endswith("Outro\n"))

    def test_a_table_without_a_formula_block_is_untouched(self):
        plain = "| a | b |\n|---|---|\n| 1 | 2 |\n"
        self.assertEqual(process_text(plain), (plain, []))


if __name__ == '__main__':
    unittest.main()
