"""Tests for contrast.py. Run: uv run .hemvist/modules/design/test_contrast.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import contrast  # noqa: E402


class ContrastTest(unittest.TestCase):
    def test_extremes(self):
        self.assertAlmostEqual(contrast.ratio("#000", "#fff"), 21.0, places=2)
        self.assertAlmostEqual(contrast.ratio("ffffff", "FFFFFF"), 1.0, places=2)

    def test_order_does_not_matter(self):
        self.assertEqual(contrast.ratio("#767676", "#fff"), contrast.ratio("#fff", "#767676"))

    def test_known_value(self):
        # #767676 on white is the classic grey that just passes AA.
        self.assertAlmostEqual(contrast.ratio("#767676", "#ffffff"), 4.54, places=2)

    def test_exit_codes(self):
        self.assertEqual(contrast.main(["#000", "#fff"]), 0)
        self.assertEqual(contrast.main(["#999", "#fff"]), 1)
        self.assertEqual(contrast.main(["#000"]), 2)
        self.assertEqual(contrast.main(["#00g", "#fff"]), 2)


if __name__ == "__main__":
    unittest.main()
