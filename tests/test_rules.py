"""Checks the fall rules without a camera or a phone.

movements.json holds three movements of the wooden figure in docs/, as points in pixels, with what
rules.js decided for every picture. The Python rules have to decide the same.

    python -m unittest discover tests
"""
import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from fall_rules import ALARM_AFTER, FallRules, calculate_angle  # noqa: E402

MOVES = json.loads((HERE / "movements.json").read_text())


def play(name):
    rules = FallRules()
    return [(f, rules.update(f["nose"], f["shoulders"], f["hips"], f["ankles"], f["now"])) for f in MOVES[name]]


class Rules(unittest.TestCase):
    def test_same_as_the_browser(self):
        for name in MOVES:
            for picture, (frame, seen) in enumerate(play(name)):
                for key in ("status", "fallen", "remaining", "call"):
                    self.assertEqual(seen[key], frame[key], f"{name}, picture {picture}, {key}")

    def test_a_trip_calls_once_after_five_seconds(self):
        frames = play("trip")
        fell = next(f["now"] for f, seen in frames if seen["fallen"])
        calls = [f["now"] for f, seen in frames if seen["call"]]
        self.assertEqual(len(calls), 1)
        self.assertAlmostEqual(calls[0] - fell, ALARM_AFTER, delta=0.1)

    def test_getting_up_ends_the_alarm(self):
        self.assertFalse(play("trip")[-1][1]["fallen"])

    def test_sitting_and_lying_down_are_not_falls(self):
        for name in ("sit", "lie"):
            self.assertFalse(any(seen["fallen"] for _, seen in play(name)), name)
        self.assertIn("Person Lying Down", {seen["status"] for _, seen in play("lie")})

    def test_angle(self):
        self.assertAlmostEqual(calculate_angle((0, 0), (0, 10)), 90)
        self.assertAlmostEqual(calculate_angle((0, 0), (10, 0)), 0)
        self.assertAlmostEqual(calculate_angle((0, 0), (-10, 10)), 45)


if __name__ == "__main__":
    unittest.main()
