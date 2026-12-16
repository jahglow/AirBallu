"""Run under Python 3.14 with tools/check_lan.py's dependencies. No network access."""
from pathlib import Path
import runpy
from unittest.mock import patch
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from pysyncleo.encoding import CryptoV2Encoder
from pysyncleo.enums import FrameType
from pysyncleo.models import SyncleoUdpDevice

tool = runpy.run_path(str(Path(__file__).parent.parent / "tools/check_lan.py"))
parse, probe = tool["parse"], tool["probe"]
mac, token, device_type = parse("rusklimat://device-share/rusclimate/59/123456abcdef?token="+"0a"*16)
private = X25519PrivateKey.generate()
advert = {"public": private.public_key().public_bytes_raw()[::-1].hex(),
          "curve": "29", "devtype": "59", "protocol": "3"}

class Sim:
    def __init__(self):
        self.ack = 0

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def settimeout(self, seconds):
        pass

    def connect(self, address):
        pass

    def send(self, raw):
        if raw[:4] == bytes([0, 1, 49, 0]):
            with patch.object(X25519PrivateKey, 'generate', return_value=private):
                self.device = CryptoV2Encoder(SyncleoUdpDevice(mac, ("127.0.0.1", 1), device_pubkey=raw[5:37]))
            self.device.encinkey, self.device.encoutkey = self.device.encoutkey, self.device.encinkey
            self.commands = iter(enumerate([bytes([0,2,0,1,15,0])+token, bytes([66,0,1,1]), bytes([1,1]),
                                             bytes([2,16,0]), bytes([15,2]), bytes([66,1,0,2,1,3])]))
        else:
            assert self.device.decode(raw)[1:] == (FrameType.ACK, b"")
            self.ack += 1

    def recv(self, size):
        seq, body = next(self.commands)
        return self.device.encode(seq, FrameType.CMD, body)

sim = Sim()
with patch("socket.socket", return_value=sim), patch("time.monotonic",side_effect=[0,0,0,0,1,2,3,4,5,10]):
    state = probe(("127.0.0.1", 1, advert), mac, token, device_type)
    assert state == dict(reported_fw="1.15", heater=1, mode=1, speed=2, target_C=16.0, power_block=True)
    assert sim.ack == 6
    print("Probe handshake and passive read passed.")
ac = parse("rusklimat://device-share/rusclimate/20/123456abcdef?token="+"0a"*16+"&attributes_model=ballu_olympio_legend")
assert probe(("127.0.0.1", 1, advert), *ac) == "Unsupported encrypted profile"
sim = Sim()
with patch("socket.socket", return_value=sim), patch("time.monotonic",side_effect=[0,0,0,0,1,2,3,4,5,10]):
    state = probe(("127.0.0.1", 1, dict(advert, devtype="20")), *ac)
    assert state == dict(reported_fw="1.15", mode=1, speed=2, target_C=16.0, clean=0, quiet=2)
    assert sim.ack == 6
    print("Conditioner profile separation passed.")
