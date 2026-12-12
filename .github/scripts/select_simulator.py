#!/usr/bin/env python3
"""Pick an available iPhone Pro Max or 13-inch iPad Pro simulator.

Prints shell assignments on stdout:

    SIM_UDID=...
    SIM_NAME=...
    SIM_DESTINATION=...
    SIM_SLUG=...

Prefer an iPhone 16 Pro Max when one is installed. Otherwise use the newest
iPhone Pro Max. The iPad choice is a 13-inch iPad Pro, and the process exits
2 when that device is not installed so screenshot capture can skip it.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from dataclasses import dataclass


@dataclass(frozen=True)
class Simulator:
    name: str
    udid: str
    runtime: str
    available: bool = True


def runtime_version(runtime: str) -> tuple[int, ...]:
    match = re.search(r"iOS-(\d+(?:-\d+)*)", runtime)
    if not match:
        return (0,)
    return tuple(int(part) for part in match.group(1).split("-"))


def iphone_pro_max_generation(name: str) -> int | None:
    match = re.fullmatch(r"iPhone (\d+) Pro Max", name.strip())
    if not match:
        return None
    return int(match.group(1))


def is_ipad_pro_13(name: str) -> bool:
    lowered = name.lower()
    if "ipad" not in lowered or "pro" not in lowered or "12.9" in lowered:
        return False
    return re.search(r"13\s*-?\s*inch", lowered) is not None


def choose_iphone(devices: list[Simulator]) -> Simulator | None:
    pro_max = [
        device
        for device in devices
        if device.available and device.udid and iphone_pro_max_generation(device.name) is not None
    ]
    exact = [device for device in pro_max if iphone_pro_max_generation(device.name) == 16]
    pool = exact or pro_max
    if not pool:
        return None
    return max(
        pool,
        key=lambda device: (
            iphone_pro_max_generation(device.name) or 0,
            runtime_version(device.runtime),
            device.name,
        ),
    )


def choose_ipad(devices: list[Simulator]) -> Simulator | None:
    matches = [
        device
        for device in devices
        if device.available and device.udid and is_ipad_pro_13(device.name)
    ]
    if not matches:
        return None
    return max(matches, key=lambda device: (runtime_version(device.runtime), device.name))


def simulators_from_payload(payload: dict) -> list[Simulator]:
    devices: list[Simulator] = []
    for runtime, entries in payload.get("devices", {}).items():
        for entry in entries:
            devices.append(
                Simulator(
                    name=str(entry.get("name", "")),
                    udid=str(entry.get("udid", "")),
                    runtime=str(runtime),
                    available=bool(entry.get("isAvailable", True)),
                )
            )
    return devices


def destination(device: Simulator) -> str:
    return f"platform=iOS Simulator,id={device.udid}"


def slug(name: str) -> str:
    lowered = name.lower()
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", lowered))


def shell_exports(device: Simulator) -> str:
    def quote(value: str) -> str:
        return "'" + value.replace("'", "'\\''") + "'"

    lines = [
        f"SIM_UDID={quote(device.udid)}",
        f"SIM_NAME={quote(device.name)}",
        f"SIM_DESTINATION={quote(destination(device))}",
        f"SIM_SLUG={quote(slug(device.name))}",
    ]
    return "\n".join(lines)


def load_simulators() -> list[Simulator]:
    raw = subprocess.check_output(
        ["xcrun", "simctl", "list", "devices", "available", "-j"],
        text=True,
    )
    return simulators_from_payload(json.loads(raw))


def self_check() -> None:
    iphone_16_old = Simulator("iPhone 16 Pro Max", "old-16", "com.apple.CoreSimulator.SimRuntime.iOS-18-0")
    iphone_16_new = Simulator("iPhone 16 Pro Max", "new-16", "com.apple.CoreSimulator.SimRuntime.iOS-18-5")
    iphone_17 = Simulator("iPhone 17 Pro Max", "17", "com.apple.CoreSimulator.SimRuntime.iOS-19-0")
    iphone_15 = Simulator("iPhone 15 Pro Max", "15", "com.apple.CoreSimulator.SimRuntime.iOS-18-5")
    iphone_pro = Simulator("iPhone 16 Pro", "pro", "com.apple.CoreSimulator.SimRuntime.iOS-18-5")
    unavailable = Simulator(
        "iPhone 16 Pro Max",
        "down",
        "com.apple.CoreSimulator.SimRuntime.iOS-18-6",
        available=False,
    )
    chosen = choose_iphone([iphone_15, iphone_16_old, iphone_16_new, iphone_17, iphone_pro, unavailable])
    assert chosen is not None and chosen.udid == "new-16"

    fallback = choose_iphone([iphone_15, iphone_pro, Simulator("iPhone 14 Pro Max", "14", "iOS-18-5")])
    assert fallback is not None and fallback.udid == "15"
    assert choose_iphone([iphone_pro]) is None

    ipad_11 = Simulator("iPad Pro 11-inch (M4)", "11", "iOS-18-5")
    ipad_129 = Simulator("iPad Pro (12.9-inch) (6th generation)", "129", "iOS-17-5")
    ipad_13_old = Simulator("iPad Pro 13-inch (M4)", "13-old", "iOS-18-4")
    ipad_13_new = Simulator("iPad Pro (13-inch) (M4)", "13-new", "com.apple.CoreSimulator.SimRuntime.iOS-18-5")
    ipad = choose_ipad([ipad_11, ipad_129, ipad_13_old, ipad_13_new])
    assert ipad is not None and ipad.udid == "13-new"
    assert choose_ipad([ipad_11, ipad_129]) is None
    assert slug("iPhone 16 Pro Max") == "iphone-16-pro-max"
    assert "id=new-16" in destination(iphone_16_new)
    assert runtime_version("iOS-18-5") > runtime_version("iOS-18-4")
    assert runtime_version("iOS-18-4") > runtime_version("iOS-17-5")


def main(argv: list[str]) -> int:
    if len(argv) >= 2 and argv[1] == "--self-check":
        self_check()
        print("select_simulator self-check passed")
        return 0
    if len(argv) != 2 or argv[1] not in {"iphone", "ipad"}:
        print("usage: select_simulator.py iphone|ipad|--self-check", file=sys.stderr)
        return 2

    devices = load_simulators()
    if argv[1] == "iphone":
        chosen = choose_iphone(devices)
        if chosen is None:
            names = sorted({device.name for device in devices if device.available and "iPhone" in device.name})
            print(
                "No iPhone Pro Max simulator is available. Installed iPhones: "
                + (", ".join(names) if names else "(none)"),
                file=sys.stderr,
            )
            return 1
    else:
        chosen = choose_ipad(devices)
        if chosen is None:
            print("No 13-inch iPad Pro simulator is available.", file=sys.stderr)
            return 2

    print(f"Selected {chosen.name} ({chosen.runtime})", file=sys.stderr)
    print(shell_exports(chosen))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
