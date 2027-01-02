"""Regression images for the Android 15 return screen, sampled every two rows."""
from pathlib import Path
import runpy
import unittest
from unittest.mock import Mock, patch
from subprocess import CalledProcessError

smoke = runpy.run_path(str(Path(__file__).parents[1] / "scripts/android-smoke.py"))


class SummonPanel(unittest.TestCase):
    def panel(self, bars, gold):
        # Reproduce the geometry of the 1000 x 480 WebView without shipping screenshots.
        w, h = 1000, 480
        pixels = bytearray(w*h*4)

        def rect(left, top, width, height, color):
            for y in range(top, top+height):
                start = (w*y+left)*4
                pixels[start:start+width*4] = bytes([*color, 255])*width

        rect(190, 90, 80, 50, (255, 185, 97))
        rect(530, 90, 310, 12, (255, 234, 211))
        if gold:
            rect(470, 268, 85, 10, (255, 203, 130))
        for y, height in bars:
            rect(550, y, 310, height, (112, 39, 45))
        frame = smoke["ritual_panel"]((w, h), pixels)
        return (smoke["summon_screen"](False)(*frame),
                smoke["summon_screen"](True)(*frame), frame[-1])

    def test_interruption_rule_and_split_button(self):
        # In build 37 the horizontal rule at y=300 and both bands on either
        # side of the button text passed the red threshold.
        self.assertEqual(self.panel([(300, 1), (362, 22), (394, 18)], True), (False, True, 386))

    def test_first_summon_and_death(self):
        self.assertEqual(self.panel([(312, 50)], False), (True, False, 336))
        self.assertEqual(self.panel([(348, 46)], True), (False, True, 370))

    def test_lines_and_incomplete_panels_cannot_confirm_a_return(self):
        for bars in ([], [(300, 1)], [(y, 2) for y in range(354, 420, 4)], [(288, 118)]):
            self.assertEqual(self.panel(bars, True), (False, False, 0))
        self.assertFalse(self.panel([(362, 50)], False)[1])


    def test_frame_transfer_retries_but_bad_content_fails(self):
        verify = smoke["verify"]
        dims = (8, 8)
        pixels = bytes([128, 120, 110, 255]) * 64
        frame = (*dims, 1, 1, 1, 0)
        capture = Mock(side_effect=[CalledProcessError(1, ["adb", "pull"]), (frame, pixels)])
        save = Mock()
        with patch.dict(verify.__globals__, {"capture": capture, "sleep": lambda _: None, "save": save}):
            self.assertEqual(verify("retry", lambda *_: True), frame)
        self.assertEqual(capture.call_count, 2)
        save.assert_called_once_with("retry", dims, pixels)
        bad = Mock(side_effect=RuntimeError("Unexpected screencap format"))
        with patch.dict(verify.__globals__, {"capture": bad, "sleep": lambda _: None}):
            with self.assertRaisesRegex(RuntimeError, "Unexpected screencap format"):
                verify("bad", lambda *_: True)
        self.assertEqual(bad.call_count, 1)


if __name__ == "__main__":
    unittest.main()
