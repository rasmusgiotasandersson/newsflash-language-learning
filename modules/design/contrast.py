"""Contrast ratios between text and background colours, by the WCAG 2 formula.

Usage: uv run .hemvist/modules/design/contrast.py TEXT BACKGROUND [TEXT BACKGROUND ...]

Colours are hex codes (#rgb or #rrggbb, the # optional). For each pair it prints the ratio and
whether it meets AA (4.5:1 for body text, 3:1 for large text and interface shapes) and AAA (7:1
for body text). Exits 1 if any pair is below 4.5:1, so it can guard a check.
"""
import sys


def parse(colour):
    h = colour.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) != 6 or any(c not in "0123456789abcdefABCDEF" for c in h):
        raise ValueError(f"not a hex colour: {colour}")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def luminance(rgb):
    def linear(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (linear(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = sorted((luminance(parse(a)), luminance(parse(b))), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def main(args):
    if not args or len(args) % 2:
        print(__doc__.strip())
        return 2
    failed = False
    for text, background in zip(args[::2], args[1::2]):
        try:
            r = ratio(text, background)
        except ValueError as e:
            print(e)
            return 2
        verdict = "AAA" if r >= 7 else "AA" if r >= 4.5 else "AA large text only" if r >= 3 else "fails"
        failed |= r < 4.5
        print(f"{text} on {background}: {r:.2f}:1  {verdict}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
