"""Regenerate test fixtures with pysyncleo 0.4.2 and synthetic keys only."""
from types import SimpleNamespace
from unittest.mock import patch
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from pysyncleo.encoding import CryptoV2Encoder
from pysyncleo.enums import FrameType
from pysyncleo.commands import CmdTargetTemperature, CmdSpeed, CmdProgramData, CmdMode, CmdAmount

secret = X25519PrivateKey.from_private_bytes(bytes(range(32)))
remote = X25519PrivateKey.from_private_bytes(bytes(range(32,64)))
dev = SimpleNamespace(device_pubkey=remote.public_key().public_bytes_raw()[::-1], device_token=bytes(range(16)))
with patch('pysyncleo.encoding.X25519PrivateKey.generate',return_value=secret):
    client = CryptoV2Encoder(dev)
print('remote',dev.device_pubkey.hex())
print('hello',client.generate_handshake().hex())
for n,cmd in enumerate([CmdSpeed(4), CmdTargetTemperature(16), CmdMode(3),
                         CmdProgramData(bytes([1,2,0,3]),1), CmdAmount(5)]):
    body = bytes([cmd.command_type.value]) + cmd.serialize()
    print('client',body.hex(),client.encode(171+n, FrameType.CMD, body).hex())
print('ack', client.encode(5, FrameType.ACK,b'').hex())
client.encoutkey, client.encinkey = client.encinkey, client.encoutkey
print('device', client.encode(9, FrameType.CMD, bytes([2,16,0])).hex())
