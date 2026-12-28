# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Public manufacturer's numerical example, not a live capture."""

import unittest
from read_exchange import InvalidExchange, ReadOnlyExchange, crc_modbus, verify_exchange

# JKBMS General RS485 Modbus V1.1, p.4 (PDF page index 3), §5 example.
REQUEST = bytes.fromhex("01 03 00 05 00 02 D4 0A")
REPLY = bytes.fromhex("01 03 04 11 22 33 44 4B C6")


def with_crc(payload):
    """Synthetic test construction only; no communication interface."""
    return payload + crc_modbus(payload).to_bytes(2, "little")


class OfficialExampleTests(unittest.TestCase):
    def test_published_example(self):
        self.assertEqual(verify_exchange(REQUEST, REPLY),
                         ReadOnlyExchange(1, 5, (0x1122, 0x3344)))

    def test_standard_crc_check(self):
        self.assertEqual(crc_modbus(b"123456789"), 0x4B37)

    def test_reject_partial_corrupted_wrong_pair(self):
        for invalid in (
            REPLY[:-1],
            REPLY[:-1] + bytes([REPLY[-1] ^ 1]),
            with_crc(bytes([2]) + REPLY[1:-2]),
            with_crc(REPLY[:2] + bytes([2]) + REPLY[3:-2]),
            REPLY + bytes(8),
        ):
            with self.assertRaises(InvalidExchange):
                verify_exchange(REQUEST, invalid)

    def test_no_write_or_unaddressed_response(self):
        write = with_crc(bytes([1, 6, 0, 5, 0, 0]))
        broadcast = with_crc(bytes([0]) + REQUEST[1:-2])
        for request in (write, broadcast, b"", bytes(308)):
            with self.assertRaises(InvalidExchange):
                verify_exchange(request, REPLY)

    def test_no_308_byte_fallback(self):
        with self.assertRaises(InvalidExchange):
            verify_exchange(REQUEST, bytes(308))


if __name__ == "__main__":
    unittest.main()
