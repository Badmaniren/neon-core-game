"""Verify an actual launch and touch response on a disposable emulator."""
from pathlib import Path
from subprocess import check_output, CalledProcessError, TimeoutExpired
from time import monotonic, sleep
import json
import os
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


def complete_frame(size, pixels):
    # On return from HOME one AVD frame contained just the left square
    # of a landscape surface. The scarf and HP are both inside it.
    # Sample the whole frame, including the opposite action buttons.
    w, h = size
    for row in range(4):
        for col in range(8):
            visible = 0
            for j in range(4):
                y = (row * 8 + 2*j + 1) * h // 32
                for i in range(4):
                    x = (col * 8 + 2*i + 1) * w // 64
                    offset = (y*w+x)*4
                    if max(pixels[offset:offset+3]) > 8:
                        visible += 1
            if visible < 12:
                return False
    return True


def ritual_panel(size, pixels):
    # Identify the illustration, heading, gold ash row and the wide red
    # action button independently of typeface or Android text scaling.
    w, h = size
    def rgb(x, y):
        i = (w*y+x)*4
        return pixels[i:i+3]

    eclipse = heading = gold = 0
    for y in range(int(.10*h), int(.42*h), 3):
        for x in range(int(.14*w), int(.38*w), 3):
            r, g, b = rgb(x, y)
            eclipse += r > 216 and g > 110 and b < 160
        for x in range(int(.48*w), int(.94*w), 3):
            r, g, b = rgb(x, y)
            heading += r > 208 and g > 192 and b > 152
    rows = []
    band = range(int(w*.57), int(w*.84), 4)
    for y in range(int(.55*h), int(.94*h), 2):
        red = 0
        for x in band:
            r, g, b = rgb(x, y)
            red += 74 < r < 160 and g < 70 and r > 1.35*b
        if red > .66*len(band):
            rows.append(y)
    # On WebView the thin rule under the results can also be red. Count
    # only the interiors of solid bands, preserving the gap for lettering.
    solid = [mid for lo, mid, hi in zip(rows, rows[1:], rows[2:]) if hi-lo == 4]
    button = 0
    if len(solid) > .027*h and solid[-1]-solid[0]+4 < .19*h:
        button = (solid[0]+solid[-1])//2
        for y in range(int(.46*h), solid[0]-2-int(.055*h), 2):
            for x in range(int(.46*w), int(.95*w), 2):
                r, g, b = rgb(x, y)
                gold += r > 215 and 140 < g < 221 and b < 154
    return w, h, eclipse, heading, gold, button


def summon_screen(results):
    def check(w, h, eclipse, heading, gold, button):
        panel = w > h and eclipse > 40 and heading > 45
        if results:
            return panel and gold > 32 and .71*h < button < .94*h
        return panel and gold < 12 and .57*h < button < .79*h
    return check


def verify(name, check, measure=None):
    end = monotonic() + 75
    while True:
        sleep(.6)
        try:
            frame, pixels = capture()
        except (TimeoutExpired, CalledProcessError) as error:
            if monotonic() >= end:
                raise
            # Retry only frame acquisition, not assertions or invalid pixels.
            print(f"Emulator screenshot transfer failed, retrying: {error}", flush=True)
            continue
        if measure:
            frame = measure(frame[:2], pixels)
        print(f"{name}: {check.__name__} {frame}", flush=True)
        if check(*frame):
            if complete_frame(frame[:2], pixels):
                save(name, frame[:2], pixels)
                return frame
            print(f"{name}: incomplete surface, waiting for a full frame", flush=True)
            save(name + "-partial", frame[:2], pixels)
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


def restart(name):
    # Let the WebView's asynchronous disk writer commit. Kill the process,
    # without using HOME, uninstalling or clearing the application's data.
    sleep(6)
    adb("shell", "am", "force-stop", PACKAGE)
    try:
        adb("shell", "pidof", PACKAGE)
    except CalledProcessError as error:
        if error.returncode != 1:
            raise
    else:
        raise RuntimeError("Activity process was not stopped")
    launch()
    sleep(5)
    return verify(name, summon_screen(True), ritual_panel)


def inspect(action):
    output = check_output(["node", "scripts/android-profile.cjs", PACKAGE, action], timeout=45)
    return json.loads(output)


if __name__ == "__main__":
    launch()
    sleep(5)  # The activity is launched before WebView finishes its cold start.
    width, height, *_, button_y = verify("first-summon", summon_screen(False), ritual_panel)
    instrumented = inspect("seed-optional")
    if not instrumented and os.environ.get("ASHEN_REQUIRE_PROFILE") == "1":
        raise RuntimeError("Debug WebView is required for this verification")
    adb("shell", "input", "tap", int(width*.705), button_y)
    w, h, initial, hp, _, _ = verify("game", running)
    assert (w, h) == (width, height)

    def paused(width, height, sky, red, scarf, title):
        return (width == w and height == h and sky < initial*.23 and red < hp*.25
                and not scarf and title > 30)

    def resumed(width, height, *stats):
        return (width, height) == (w, h) and running(width, height, *stats)

    adb("shell", "input", "tap", int(w - h*.096), int(h*.084))
    verify("pause", paused)
    # Android can consume Escape before WebView receives a key event.
    # Test the same Resume button a player actually uses on a phone.
    adb("shell", "input", "tap", int(w*.67), int(h*.82))
    verify("resumed", resumed)
    # Return to the same activity and expect a real pause before continuing.
    pid = adb("shell", "pidof", PACKAGE).strip()
    for suffix in ("", "-2", "-3"):
        adb("shell", "input", "keyevent", "KEYCODE_HOME")
        sleep(2)
        launch()
        verify("foreground" + suffix, paused)
        assert pid and adb("shell", "pidof", PACKAGE).strip() == pid
        adb("shell", "input", "tap", int(w*.67), int(h*.82))
        verify("continued" + suffix, resumed)

    # The visual launch and force-stop checks also run on an AVD that
    # does not expose a debug WebView. With one, verify non-zero amounts.
    active = inspect("clear") if instrumented else None
    returned = restart("interrupted")
    if active:
        checkpoint = active["checkpoint"]
        assert checkpoint["clearedRoom"] == 1 and checkpoint["ash"] > 0
        interrupted = inspect("read")
        p = interrupted["profile"]
        assert interrupted["checkpoint"] is None and p["interrupted"] == 1 and p["deaths"] == 0
        assert p["lastRun"] == {**checkpoint, "outcome": "interrupted"}
        assert p["ash"] == p["totalAsh"] == checkpoint["ash"]
        print("Interrupted attempt credited", p["ash"], "ash", flush=True)
        assert inspect("seed") is True
        adb("shell", "input", "tap", int(w*.705), returned[-1])
        verify("restored", resumed)
        death = inspect("death")
        verify("death", summon_screen(True), ritual_panel)
        q = death["profile"]
        assert q["started"] == 2 and q["deaths"] == 1 and q["completed"] == 1
        assert q["lastRun"]["outcome"] == "death" and q["lastRun"]["ash"] > 0
        assert q["ash"] == q["totalAsh"] == p["ash"] + q["lastRun"]["ash"]
        returned = restart("after-death")
        assert inspect("read") == death
        print("Death survived a second force-stop with", q["ash"], "ash and no duplicate", flush=True)
    else:
        repeated = restart("interrupted-again")
        assert repeated == returned
    adb("shell", "input", "tap", int(w*.705), returned[-1])
    *_, start_x, _ = verify("revived", resumed)
    # Software rendering can deliver both ends of a timed swipe before
    # the next WebView frame. Hold a real pointer through the observation.
    x, y = int(h*.30), int(h*.79)
    adb("shell", "input", "touchscreen", "motionevent", "DOWN", x, y)
    try:
        adb("shell", "input", "touchscreen", "motionevent", "MOVE", int(h*.345), y)
        verify("walk", lambda width, height, sky, red, scarf, title:
               (width, height) == (w, h) and red > 0 and scarf > start_x + h*.12)
    finally:
        adb("shell", "input", "touchscreen", "motionevent", "UP", int(h*.345), y)
    assert adb("shell", "pidof", PACKAGE).strip()
    print("Android OK: first summon, landscape, touch pause, 3 HOME pauses, 2 force-stops, return, stick movement")
