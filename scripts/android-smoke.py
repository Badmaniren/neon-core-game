"""Verify an actual launch and touch response on a disposable emulator."""
from pathlib import Path
from subprocess import check_output, TimeoutExpired
from time import monotonic, sleep
import struct
import zlib

PACKAGE = "com.arseniy.neoncore"
shots = Path("test-results")
shots.mkdir(exist_ok=True)


def adb(*args):
    return check_output(["adb", *map(str, args)], timeout=25)


def capture():
    # screencap with no -p returns RGBA or RGBX on the Android 15 emulator.
    # 'exec-out screencap' can truncate large frames on busy emulators.
    # The sync protocol checks the length before the frame is decoded.
    remote = "/data/local/tmp/ashen-frame.raw"
    local = shots / "frame.raw"
    adb("shell", "screencap", remote)
    adb("pull", "-Z", remote, local)
    raw = local.read_bytes()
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
    # Track the red scarf in a strip above the ground. Exclude the touch
    # controls, HUD, and the first enemies beyond the entrance. This checks
    # movement through a real WebView with no test hooks inside the game.
    scarf = []
    for y in range(int(h*.66), int(h*.86), 2):
        for x in range(int(h*.45), min(w, int(h*1.16)), 2):
            i = (y*w+x)*4 + offset
            r, g, b = raw[i:i+3]
            if r > 150 and g < r*.42 and b < r*.55:
                scarf.append(x)
    position = round(sum(scarf)/len(scarf)) if len(scarf) > 16 else 0
    # A blank WebView during task switching can also hide the sky and HUD.
    # Require the light lettering on the pause panel itself.
    title = 0
    for y in range(int(h*.16), int(h*.30), 2):
        for x in range(int(w*.43), int(w*.57), 2):
            i = (y*w+x)*4 + offset
            r, g, b = raw[i:i+3]
            if r > 216 and g > 193 and b > 152:
                title += 1
    return (w, h, sunset, health, position, title), raw[offset:]


def verify(name, check):
    end = monotonic() + 75
    while True:
        sleep(.6)
        try:
            frame, pixels = capture()
        except TimeoutExpired:
            if monotonic() >= end:
                raise
            print("Emulator busy during screenshot, retrying", flush=True)
            continue
        print(f"{name}: dimensions, sunset, health, scarf X, title {frame}", flush=True)
        if check(*frame):
            save(name, frame[:2], pixels)
            return frame
        if monotonic() >= end:
            save("unexpected", frame[:2], pixels)
            raise RuntimeError("Android display did not reach " + name)


def save(name, size, pixels):
    # Reuse the frame we inspected. A separate screencap may show a later state.
    width, height = size

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    header = struct.pack(">2I5B", width, height, 8, 6, 0, 0, 0)
    stride = width * 4
    scanlines = b"".join(b"\x00" + pixels[j:j+stride] for j in range(0, len(pixels), stride))
    (shots / f"{name}.png").write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(scanlines)) + chunk(b"IEND", b""))


def running(w, h, sunset, health, scarf, title):
    return w > h and sunset > w*h*.0005 and health > w*h*.00005 and h*.45 < scarf < h*.68


def launch():
    print(adb("shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity").decode())


if __name__ == "__main__":
    launch()
    sleep(5)  # The activity is launched before WebView finishes its cold start.
    w, h, initial, hp, _, _ = verify("game", running)

    def paused(width, height, sky, red, scarf, title):
        return (width == w and height == h and sky < initial*.23 and red < hp*.25
                and not scarf and title > 30)

    adb("shell", "input", "tap", int(w - h*.096), int(h*.084))
    verify("pause", paused)
    # Android can consume Escape before WebView receives a key event.
    # Test the same Resume button a player actually uses on a phone.
    adb("shell", "input", "tap", int(w*.67), int(h*.82))
    verify("resumed", running)
    # Return to the same activity and expect a real pause before continuing.
    pid = adb("shell", "pidof", PACKAGE).strip()
    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    sleep(2)
    launch()
    verify("foreground", paused)
    assert pid and adb("shell", "pidof", PACKAGE).strip() == pid
    adb("shell", "input", "tap", int(w*.67), int(h*.82))
    *_, start_x, _ = verify("continued", running)
    # Software rendering can deliver both ends of a timed swipe before
    # the next WebView frame. Hold a real pointer through the observation.
    x, y = int(h*.30), int(h*.79)
    adb("shell", "input", "touchscreen", "motionevent", "DOWN", x, y)
    try:
        adb("shell", "input", "touchscreen", "motionevent", "MOVE", int(h*.345), y)
        verify("walk", lambda w, h, sky, red, scarf, title: red > 0 and scarf > start_x + h*.12)
    finally:
        adb("shell", "input", "touchscreen", "motionevent", "UP", int(h*.345), y)
    assert adb("shell", "pidof", PACKAGE).strip()
    print("Android OK: landscape, live scene, touch pause, HOME, foreground pause, resume, stick movement")
