# /// script
# requires-python = ">=3.14.2"
# dependencies = ["pysyncleo==0.4.2", "zeroconf>=0.145,<1"]
# ///
"""Type 59 and type 20 discovery and optional passive state check. No time, config or control writes."""
import argparse
import getpass
import ipaddress
import logging
import re
import socket
import time
from zeroconf import Zeroconf, ServiceBrowser, IPVersion
from pysyncleo.encoding import CryptoV2Encoder
from pysyncleo.enums import FrameType
from pysyncleo.models import SyncleoUdpDevice

SERVICE = "_syncleo._udp.local."
logging.disable(logging.CRITICAL)


def normal(address):
    return address.replace(":", "").replace("-", "").lower()


class Found:
    def __init__(self):
        self.items = {}

    def add_service(self, zc, name, key):
        info = zc.get_service_info(name, key, timeout=2200)
        if not info:
            return
        txt = {k.decode(errors="ignore").lower(): (v or b"").decode(errors="ignore")
               for k, v in info.properties.items()}
        mac = normal(txt.get("macaddr") or txt.get("mac", ""))
        for ip in info.parsed_addresses(IPVersion.V4Only):
            addr = ipaddress.ip_address(ip)
            if (re.fullmatch("[0-9a-f]{12}", mac) and addr.is_private
                    and not addr.is_loopback and not addr.is_link_local):
                self.items[mac] = (ip, info.port, txt)
                return

    update_service = add_service

    def remove_service(self, zc, name, key):
        pass


def compatible(txt):
    return (txt.get("devtype") in {"59", "20"} and txt.get("protocol") in {"2", "3"}
            and txt.get("vendor", "rusclimate").lower() == "rusclimate"
            and txt.get("curve") == "29" and re.fullmatch("[0-9a-fA-F]{64}", txt.get("public", "")))


def parse(text):
    match = re.search(r"rusklimat://device-share/rusclimate/(59|20)/([0-9a-fA-F:-]+)\?([^\s#]+)", text)
    if not match:
        raise ValueError()
    token = re.search(r"(?:^|&)token=([0-9a-fA-F]{32})(?:&|$)", match[3])
    if not token or not re.fullmatch("[0-9a-f]{12}", normal(match[2])):
        raise ValueError()
    return normal(match[2]), bytes.fromhex(token[1]), match[1]


def probe(endpoint, mac, token, device_type):
    ip, port, txt = endpoint
    if txt.get("devtype") != device_type or not compatible(txt):
        return "Unsupported encrypted profile"
    device = SyncleoUdpDevice(mac, (ip, port), "rusclimate", int(device_type), int(txt["protocol"]),
                              token, bytes.fromhex(txt["public"]))
    enc = CryptoV2Encoder(device)
    connected = False
    state = {}
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.settimeout(0.5)
        sock.connect((ip, port))
        hello = enc.generate_handshake()
        deadline = time.monotonic() + 9
        retry = 0
        while time.monotonic() < deadline:
            if not connected and time.monotonic() >= retry:
                sock.send(hello)
                retry = time.monotonic() + 1.5
            try:
                seq, kind, cmd = enc.decode(sock.recv(4096))
            except (TimeoutError, ValueError):
                continue
            if kind != FrameType.CMD or not cmd:
                continue
            if cmd[0] == 0 and len(cmd) >= 22:
                connected = True
                state["reported_fw"] = f"{cmd[3]}.{cmd[4]}"
            if not connected:
                continue
            sock.send(enc.encode(seq, FrameType.ACK, b""))
            if len(cmd) >= 2 and cmd[0] in (1, 15):
                state["mode" if cmd[0] == 1 else "speed"] = cmd[1]
            if len(cmd) >= 3 and cmd[0] == 2:
                state["target_C"] = cmd[1] + cmd[2]/100
            if device_type == "20":
                if len(cmd) >= 6 and cmd[:2] == bytes([66, 0]):
                    state.update(zip(("swing_h", "swing_v", "eco", "fungus"), cmd[2:6]))
                if len(cmd) >= 4 and cmd[:2] == bytes([66, 1]):
                    state.update(zip(("clean", "quiet"), cmd[2:4]))
                continue
            if len(cmd) >= 3 and cmd[:2] == bytes([66, 0]):
                state["heater"] = cmd[2]
            if len(cmd) >= 6 and cmd[:2] == bytes([66, 1]):
                state["power_block"] = True
    return state if connected else "No handshake. Check share access, Wi-Fi and local protocol."


def numeric(value):
    return value if re.fullmatch(r"[0-9.]{1,14}", value or "") else "?"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--read", action="store_true", help="Prompt privately for one share URL")
    args = parser.parse_args()
    credential = parse(getpass.getpass("Paste Hommyn share URL (hidden): ")) if args.read else None
    found = Found()
    print("Looking for Syncleo announcements on your local Wi-Fi…")
    with Zeroconf(ip_version=IPVersion.V4Only) as zc:
        browser = ServiceBrowser(zc, SERVICE, found)
        time.sleep(8)
        browser.cancel()
    print("Found", len(found.items), "Syncleo devices")
    for n, (_, _, txt) in enumerate(found.items.values(), 1):
        print(n, "type", numeric(txt.get("devtype")), "firmware", numeric(txt.get("firmware")),
              "protocol", numeric(txt.get("protocol")), "compatible fields", bool(compatible(txt)))
    if credential:
        mac, token, device_type = credential
        if mac in found.items:
            print(probe(found.items[mac], mac, token, device_type))
        else:
            print("No announcement matching that share. Check multicast and client isolation.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, EOFError):
        raise SystemExit("Check your type 59 or 20 share URL, public key and local network.")
