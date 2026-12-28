# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Offline verification of an already captured standard Modbus RTU read.

Primary facts: Modbus Application Protocol 1.1b3 §6.3, Modbus Serial Line
Specification §2.5.1.2 and JKBMS General RS485 Modbus V1.1 §5.
Not a decoder for JK's 308-byte broadcast reply or an active master.
No sockets, writes, probes, serial API, or MQTT publication.
"""

from dataclasses import dataclass
import struct

class InvalidExchange(ValueError):
    """The supplied pair is not an unambiguous standard register read."""


def crc_modbus(payload):
    """Compute reflected CRC-16, init FFFF and polynomial A001 (serial spec)."""
    remainder = 0xFFFF
    for octet in payload:
        remainder ^= octet
        for bit in range(8):
            low_bit = remainder & 1
            remainder >>= 1
            if low_bit:
                remainder ^= 0xA001
    return remainder


def valid_crc(frame):
    return len(frame) >= 3 and crc_modbus(frame[:-2]) == int.from_bytes(frame[-2:], "little")


@dataclass(frozen=True)
class ReadOnlyExchange:
    """Factual result, not inferred identity or telemetry."""

    slave_address: int
    starting_register: int
    values: tuple[int, ...]


def verify_exchange(request, response):
    """Validate separately bounded, observed request and reply frames.

    The caller must establish that both frames were a pair from the same
    passive capture/session; no inference from unrelated raw streams.
    Never produce a request, transmit, or interpret a write operation.
    """
    if not isinstance(request, bytes) or not isinstance(response, bytes):
        raise InvalidExchange("complete binary request and response required")
    if len(request) != 8 or not valid_crc(request):
        raise InvalidExchange("invalid request boundary/CRC")
    slave, function, start, count = struct.unpack(">BBHH", request[:-2])
    if function != 3 or not 1 <= slave <= 247 or not 1 <= count <= 125:
        raise InvalidExchange("not a supported unicast holding-register read")
    if start + count > 65536:
        raise InvalidExchange("register range exceeds address space")
    if len(response) != count * 2 + 5 or not valid_crc(response):
        raise InvalidExchange("invalid response boundary/CRC")
    if response[:2] != request[:2] or response[2] != count * 2:
        raise InvalidExchange("response address/function/count mismatch")
    values = tuple(value for (value,) in struct.iter_unpack(">H", response[3:-2]))
    return ReadOnlyExchange(slave, start, values)
