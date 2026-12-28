# GASZU RS485 MQTT Bridge — firmware (offline experiment)

**Development only: not an OTA image, not a supported replacement for the
current bridge until validated against actual raw captures and bench hardware.**
The proposed device reads an already active RS485-2 bus. YamBMS stays master.
The decoder and MQTT publisher run on the Waveshare board; no external TCP
reader, HA add-on, Node-RED or separate native config integration are required.
MQTT Discovery creates address-isolated devices in HA.

```
YamBMS (master) <====== RS485-2 ======> JK-BMS 0..15
                             |
                       isolated RX only
                             v
                   Waveshare ESP32-S3-RS485-CAN
                   UART -> validate -> decoder
                   -> MQTT publisher -> broker -> Home Assistant
```

The original gateway YAML in `docs/HARDWARE.md` of the production project
remains the rollback firmware. Never run two publisher configurations under
the same MQTT identity. The experimental namespace is deliberately separate.
No device writes, active polls, BMS commands, or command subscriptions are
provided. The board and its DE/RE circuit must be bench-verified during
power/reset/OTA before connecting a new firmware to a production bus. Native
MQTT uses the configured broker credentials, never in the repository. This
sample is intended for a trusted isolated network; TLS should be configured
and verified separately where the broker requires it.

## Migration (not performed)

1. Verify complete independently evidenced decoding on authorized private
   captures and a bench. Compare every field and identity used by the current
   HA MQTT devices with independent data. Incomplete evidence must omit the
   field, never fabricate zero or treat stale data as fresh.
2. Validate actual ESPHome configuration and compile the native firmware;
   verify RAM/CPU MQTT load and passive transceiver behavior. Test several
   BMS addresses, malformed input, MQTT loss/recovery, stale and reconnect.
3. With authorization, save exact hardware/YAML/config and production HA
   publisher settings as rollback. Stop the old publisher before the board
   is flashed, test in a separate MQTT namespace, compare all measurements.
4. Only after acceptance, agree on preservation of existing device/entity
   IDs and Recorder history. Never use global MQTT/Recorder purge. Retire the
   old HA add-on and native configuration companion only after the new
   architecture is proven. Preserve the old repository and release history,
   then add an explicit migration pointer and maintenance/end status.

The current production application is maintained until verified replacement;
no end-of-life announcement or source replacement has been made.

## Independent evidence and licensing

The new ESPHome adapter, MQTT lifecycle, and freshness tests are separately
written. The wire decoder must be based on primary device protocol facts and
an authorized real capture; a license/provenance review is required before
claiming the entire replacement MIT. Raw captures are private, never commit
or publish them. The original PolyForm runtime/source/license and historical
release are not relicensed or deleted by this experiment. Existing public
Modbus specs document a different request/reply protocol and do not establish
the proprietary broadcast envelope; do not assume interchangeability.

Primary references: [Waveshare](https://docs.waveshare.com/ESP32-S3-RS485-CAN),
[JK PB model specification](https://www.jkbms.com/product/jk-pb2a16s20p-jk-pb2a16s-20p/),
[JK RS485 Modbus V1.1](https://www.jkbms.net/downloads/files/manuals-2026.07/JKBMS-RS485-Modbus-Protocol-V1.1.pdf),
[ESPHome MQTT](https://esphome.io/components/mqtt/),
[ESPHome UART](https://esphome.io/components/uart/).

## Observed profile, not a generalized specification

Private authorized sample: 7,964 application bytes, one contiguous stream,
148 payload packets, approximately 23 seconds; no gaps. This analysis used
only the real sample, manufacturer register-page facts and independent BLE
observations. The author has seen earlier upstream work and does not claim
clean-room authorship. No capture bytes, private measurements, identifiers or
network addresses are included with the public test fixture.

- 24 transactions: 16 DATA (`0x1620`) and eight SETUP (`0x161e`), four
  observed addresses, four DATA records each. Each had an 11-byte standard
  request (function 0x10, one register), observed 300-byte record with
  repeated four-byte marker, and 8-byte acknowledgement. 24/24 accumulated
  8-bit checksums and both Modbus CRC16 checks matched, including the echoed
  first six address/function/register/count bytes; reject unpaired or
  mismatched records. Unsupported shorter/longer variants are not decoded.
  This receiver does not generate any of these requests.
- DATA six-byte prefix followed by a little-endian register-page layout
  corresponding to the manufacturer's V1.1 page 0x1200. Cell readings start
  at 6, presence bitmap at 70, pack voltage at 150 (u32 mV), signed current
  at 158 (i32 mA), SoC at 173 (u8 percent). Exact SoC agreement across 16
  records; pack voltage vs independently sampled BLE average absolute error
  about 9 mV. Cell sum vs pack voltage within 10 mV. Current changed during
  capture and BLE reference timestamps were not synchronized for all modules;
  one exact match and 15/16 pack-power magnitudes agree with V×|I| within
  1 mW. Sign convention on charge remains to be field-verified.
- The current implementation is restricted to the validated 16-cell presence
  bitmap; address 1..15 (only 1..4 observed), 0 excluded because independent
  unicast identity is not proven. It publishes only voltage/current/SoC,
  16 per-cell voltage readings, and computed min/max/delta: 22 fields. No
  assumption that other firmware, masks, frames or addressing modes work.
- Remaining telemetry and existing MQTT scalar topic/unique-ID compatibility
  are not yet implemented. In particular, resistance, temperatures,
  capacity/cycles/SOH, balance/switch/heating/status, and per-field diagnostics
  need further evidence; the prototype deliberately uses separate identities.

Run purely offline synthetic regressions (no actual RS485/MQTT hardware):

```sh
g++ -std=c++17 -Wall -Wextra -Werror -I components/gaszu_rs485_reader tests/wire.cpp -o /tmp/gaszu-wire-test
/tmp/gaszu-wire-test
g++ -std=c++17 -Wall -Wextra -Werror -I components/gaszu_rs485_reader tests/freshness.cpp -o /tmp/gaszu-freshness-test
/tmp/gaszu-freshness-test
```

A privately retained capture may be supplied instead as a local argument to
`/tmp/gaszu-wire-test`; it is not redistributed. The regression checks exact
accepted DATA/SETUP counts and address separation for this authorized sample.
File-level SPDX labels identify original adapter portions only; the wire
profile remains subject to provenance evaluation. `LICENSE-MIT.txt` is the proposed
MIT text for independently written files, not a blanket grant over wire
protocol or any old source. No release, live firmware installation or HA
state modification has been performed.

Additional host adapter regression with fake ESPHome UART/MQTT calls:

```sh
g++ -std=c++17 -Wall -Wextra -Werror -I tests/mock -I components/gaszu_rs485_reader tests/reader.cpp -o /tmp/gaszu-reader-test
/tmp/gaszu-reader-test
```

This tests discovery, isolation, freshness, reconnect and failed publication,
not a real MQTT broker or firmware. ESPHome 2026.12.2 configuration validation
passed, including a separate negative test confirming TX pin is forbidden.
Full firmware compilation and bench validation are distinct requirements.

### Offline validation result — experiment 0.0.1

- Actual target build **successful** with pinned ESPHome 2026.12.2,
  ESP-IDF 6.1.1 and `esp32-s3-devkitc-1`. Static RAM 103,903/341,760 B (30.4%),
  application image 812,555/1,835,008 B (44.3%). These are compile-time
  figures, not measured runtime heap or MQTT throughput. The bench build
  used placeholder credentials and a local-only output directory; binary is
  not part of this source distribution and must not be flashed as-is.
- Actual positive config validation and negative TX guard, C++ strict
  host synthetic regression, private real-stream replay and mock MQTT/UART
  adapter test succeeded. No real broker/ESP32 execution, physical master
  safety verification, or flash to device occurred.
- A broader independent BLE reference snapshot/capture remains unavailable.
  Required before retiring old monitoring: full-charge capacity, remaining
  capacity, SOH, cycle count/capacity, uptime, power, MOS/probe temperatures,
  independent per-cell wire resistance readings (not settings), balance
  current/state, charge and discharge switches, heating state/current and
  firmware-specific charge status/time. Confirmed BLE registry suffixes
  include `mosfet_temperature`, `full_charge_capacity`, `state_of_health`,
  `charging_cycles`, `total_charging_cycle_capacity`, `total_runtime`,
  `heating`, `heating_current`, `charging`, `discharging`,
  `temperature_sensor_1..4`, `min_cell_voltage` and `max_cell_voltage`.
  Others need exact registry and unit verification. The existing bridge's
  separate MQTT protocol/identity contract and diagnostics are also migration
  acceptance requirements. Do not equate this first 22-field proof to the
  complete old application.

**ESPHome name:** `gaszu-rs485-mqtt-bridge`, friendly name **GASZU RS485 MQTT
Bridge**. The previous working `jkbms-rs485-sniffer` remains unchanged and is
the rollback configuration. Renaming changes the mDNS/node identity and may
require separate HA/device pairing during an approved migration; it does not
change the isolated MQTT bench namespace `gaszu-esp32-bench`. The functional
firmware previously compiled under its temporary bench node name; the final
new name was independently validated by ESPHome 2026.12.2 config. No OTA.

Optional future control is a **disabled, commented design only**; see
[CONTROL-FUTURE.md](CONTROL-FUTURE.md). No command transport or subscription
is implemented in the current receive-only firmware. No new TX capability.
