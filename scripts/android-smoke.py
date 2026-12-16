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
    return (w, h, sunset, health), raw[offset:]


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
        print(f"{name}: dimensions, sunset and health samples {frame}", flush=True)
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


def running(w, h, sunset, health):
    return w > h and sunset > w*h*.0005 and health > w*h*.00005


if __name__ == "__main__":
    print(adb("shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity").decode())
    sleep(5)  # The activity is launched before WebView finishes its cold start.
    w, h, initial, hp = verify("game", running)
    adb("shell", "input", "tap", int(w - h*.096), int(h*.084))
    verify("pause", lambda w, h, sky, red: sky < initial*.23 and red < hp*.25)
    # Android can consume Escape before WebView receives a key event.
    # Test the same Resume button a player actually uses on a phone.
    adb("shell", "input", "tap", int(w*.67), int(h*.82))
    verify("resumed", running)
    assert adb("shell", "pidof", PACKAGE).strip()
    print("Android OK: landscape, live scene, touch pause, resume")
