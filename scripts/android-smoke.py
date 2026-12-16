"""Verify an actual launch and touch response on a disposable emulator."""
from pathlib import Path
from subprocess import check_output
from time import monotonic, sleep
import struct

PACKAGE = "com.arseniy.neoncore"
shots = Path("test-results")
shots.mkdir(exist_ok=True)


def adb(*args):
    return check_output(["adb", *map(str, args)], timeout=25)


def capture():
    # screencap with no -p returns RGBA or RGBX on the Android 15 emulator.
    raw = adb("exec-out", "screencap")
    w, h, fmt = struct.unpack_from("<III", raw)
    offset = len(raw) - 4 * w * h
    if fmt not in (1, 2) or offset not in (12, 16):
        raise RuntimeError(f"Unexpected screencap format {fmt}, {w}x{h}, offset {offset}")
    # Sample the visible sky in the upper middle and health bar in the
    # upper left. A black WebView, boot logo or status bar cannot pass.
    sunset = health = 0
    for y in range(0, h * 2 // 3, 5):
        for x in range(0, w * 3 // 4, 5):
            i = (y*w+x)*4 + offset
            r, g, b = raw[i:i+3]
            if w*.24 < x and h*.2 < y and r > 124 and r > g*1.26 and r > b:
                sunset += 1
            if x < w*.27 and y < h*.16 and r > 150 and r > g*2 and r > b*1.75:
                health += 1
    return w, h, sunset, health


def verify(name, check):
    end = monotonic() + 36
    while True:
        sleep(.6)
        frame = capture()
        print(f"{name}: dimensions, sunset and health samples {frame}", flush=True)
        if check(*frame):
            save(name)
            return frame
        if monotonic() >= end:
            save("unexpected")
            raise RuntimeError("Android display did not reach " + name)


def save(name):
    (shots / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


def running(w, h, sunset, health):
    return w > h and sunset > 550 and health > 50


if __name__ == "__main__":
    print(adb("shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity").decode())
    w, h, initial, hp = verify("game", running)
    adb("shell", "input", "tap", int(w - h*.096), int(h*.084))
    verify("pause", lambda w, h, sky, red: sky < initial*.23 and red < hp*.25)
    # Esc follows the same path as the pause menu's Resume button.
    adb("shell", "input", "keyevent", "KEYCODE_ESCAPE")
    verify("resumed", running)
    assert adb("shell", "pidof", PACKAGE).strip()
    print("Android OK: landscape, live scene, touch pause, resume")
