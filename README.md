# JK-BMS Passive MQTT Bridge
**0.1.2-gaszu.1 — development / non-commercial**

Repository project: jk-bms-mqtt-bridge-rs485-wired.

A compact read-only bridge between JK-BMS and Home Assistant. No Node-RED,
dashboard, activation, BMS commands, or CAN controller. Current transport is
TCP carrying the unmodified RS485 serial byte stream. One bridge per bus,
up to 16 distinct addressed BMS identities (0 = master; 1–15).
Configured/measured cell count 1–16 per BMS.

```text
existing RS485 master (e.g. YamBMS) <--> JK-BMS #1, #2, ...
                         |
            receive-only RS485 gateway
                         |
                raw TCP byte stream
                         v
           passive JK-BMS MQTT bridge
                         |
               MQTT + MQTT Discovery
                         v
                 Home Assistant
```

## Sposób działania / protocol

- Existing master, inverter communications and BMS protections remain
  unchanged. The application opens one TCP client socket and **never transmits**
  through that gateway socket. The TCP stream is reassembled independently
  per connection, with bounded buffering and no poll/SETUP/DATA context
  carried into a new connection.
- DATA (type 2) is accepted only as a **308-byte** candidate with the actual
  JK 300-byte sum8 body and matching Modbus CRC16 ACK trailer carrying the
  address and correct function/register. SETUP (type 1) also requires its
  body address to match the ACK; it yields cell count, not commands.
  The framer waits for the next verified JK header/poll delimiter before
  emitting a complete candidate. The last unbounded candidate on disconnect
  is discarded. An embedded delimiter can cause conservative rejection;
  this version intentionally prioritizes avoiding attribution of bad data.
- 300-byte replies have no independent ACK identity; 310-byte candidates and
  other lengths are not interpreted in this version. We count these as
  **unsupported**, not as proven invalid protocol variants. No address is
  guessed from a preceding poll, neighbouring BMS or fixed slave list.
  A field layout supporting >16 cells is outside the initial scope.
- Current and temperature readings use the reference community DATA field
  offsets and scaling. Coverage: pack voltage, signed current, BMS-reported
  power, SOC/SOH, remaining and nominal capacity, cycle count/capacity,
  runtime, MOS and four temperature channels, balance current, read-only
  charging/discharging/balance/heating states, cell voltages, BMS-reported
  cell resistances and calculated cell spread/min/max/average. Missing
  cell readings suppress full-set calculations; unsupported binary codes
  and SOC/SOH >100 are not published. Resistance is reported in Ω; it is
  **not** an independent measurement of cell internal resistance or a
  writable compensation setting.
- Data is published only on validated DATA frames; MQTT state messages are
  not retained. Discovery configs and availability are retained with QoS 1.
  Per-BMS offline timeout/expiry defaults to 90 s (configurable); gateway
  disconnect immediately makes detected modules unavailable. On broker
  reconnect all possible BMS statuses are set offline before global online;
  fresh DATA is required to restore an individual module. HA birth message
  prompts discovery on the next sample. TCP reconnect delay 2 s; a gateway
  socket with no received bytes for the timeout is closed and reconnected.
- Logs show byte count and reason-based rejection counts once per minute;
  no raw frames, BMS passwords, credentials or sensitive dumps are logged.

## Sprzęt / hardware

A gateway must provide the **raw binary RS485 stream** from the bus, not
Modbus TCP conversion, JSON, or active polling. Only one existing active
RS485 master is permitted. With YamBMS, leave it in control and use a
separate receive-only sniffer. Confirm the adapter's electrical receive
mode, termination and serial parameters against the original installation.
Do not start a second gateway client if the device allows only one socket.

Candidate examples (interface documentation verified, not a qualification
claim for this new bridge):

- [Waveshare ESP32-S3-RS485-CAN](https://www.waveshare.com/wiki/ESP32-S3-RS485-CAN)
  with dedicated receive-only raw TCP sniffer firmware. Hardware has an
  isolated RS485 interface; generic vendor demos are **not** passive-sniffer
  firmware. Check the exact board revision and DE/RE circuit before wiring.
  The maintainer already uses this board in an existing passive sniffer;
  the new bridge has not yet been connected to that installation.
- [Waveshare RS485 TO ETH](https://www.waveshare.com/rs485-to-eth.htm),
  configured for transparent binary TCP server operation, not Modbus TCP
  or a custom registration/heartbeat payload. Verify passive electrical
  operation with its actual adapter/bus before connecting.
- Other transparent TCP gateways can be candidates under the same conditions.
  USB-RS485 directly attached to the add-on, UDP and CAN are not implemented
  yet. This software does not change the gateway firmware or its settings.

For a firmware variant, first obtain a passive capture from the already
working installation, redact private fields, and verify lengths, identity,
checksums, cell count and sign/scale against independent measurements.
Never infer hardware compatibility from the automated tests below.

## Configuration (standalone or HA add-on candidate)

Node.js 24+ and access to a local MQTT broker with Home Assistant MQTT
Discovery enabled. No privileged container, host mounts or inbound ports
required. Do not expose the unencrypted raw TCP gateway to the Internet.
MQTT over TLS is supported with the default certificate validation; choose
the matching broker port and set `mqtt_tls` to true. Use the broker's
dedicated credentials when configured, never commit them to Git.

```sh
npm ci --no-audit --no-fund
npm run verify
npm test
# Copy example-config.json to a private file, then set the host/port and
# credentials as needed.
JKBMS_CONFIG=/path/to/private-options.json npm start
```

The HA add-on candidate metadata is `config.yaml` (new slug
`jk_bms_passive_mqtt_bridge`); Supervisor reads its options at
`/data/options.json`. This is a new installation, not an upgrade of
SmartPhoton. The candidate is explicitly experimental and defaults to
manual startup during validation. No live Supervisor install has taken place.
The repository is currently private; an HA supervisor without repository access cannot install it directly. No production repository/release is published yet.
For Docker use the supplied Dockerfile and mount a private JSON options
file read-only to `/data/options.json`. Example configuration:

| Option | Meaning |
|---|---|
| `gateway_ip_port` | transparent TCP server, host:port |
| `mqttadresse_port` | MQTT broker, host:port |
| `mqttuser`, `mqttpass` | optional broker credentials |
| `mqtt_tls` | optional TLS, default false |
| `bridge_id` | stable unique name for the bus, e.g. local |
| `mqtt_discovery_prefix` | default homeassistant |
| `cell_count` | fallback 16; 1–16, validated SETUP overrides per BMS |
| `offline_seconds` | default 90, 10–3600 s |
| `legacy_ids` | default false; deliberate migration only |

## Encje / migration

Default example state topic:
`jkbms_bridge/local/BMS_1/Cell_1_volt`. A separate bridge_id isolates
multiple independent buses even if they reuse address 1. No discovery for
a BMS until its first identified valid DATA. Retained MQTT availability
for all possible addresses is merely reset on connection, not discovery.

When replacing an existing addon, stop it first and ensure no competing
publisher uses its topics. Set `legacy_ids: true` only if intentionally
reusing the upstream telemetry keys (e.g. `BMS_1/Cell_1_volt`, unique_id
`BMS_1_device_bms_Cell_1_volt_v4`). Configure this for at most one bus per
broker. Existing ids may match for supported metrics, but unsupported
metrics and HA registration/history may need manual review. The bridge
does not delete any retained discovery/state from another publisher.
Before switching from isolated to legacy names, remove only your own
stale isolated discovery entries through the broker/HA, then restart.
For rollback stop this bridge before restarting the original addon;
the current addon and live installations are untouched.

## Validation

- Pinned package-lock, source manifest and source-integrity check.
- Synthetic data/CRC, all TCP split points, bad checksums/addresses,
  unsupported frame lengths, reconnect boundaries, per-BMS isolation,
  signs/scales and MQTT identity tests.
- Real local CLI process, real MQTT.js client, only simulated TCP gateway
  and MQTT protocol server on 127.0.0.1; verifies telemetry/discovery,
  no outgoing gateway bytes, reconnects and retained availability reset.
- CI validates app, build, repository metadata and default options against
  the official pinned Home Assistant Supervisor 2026.12.4 schema, plus
  an isolated container start/stop smoke test with no network.
- **Not** verified against physical batteries, live HA, a full broker
  or an actual Supervisor installation. Alarm frame decoding is not included in this minimal version. No claim of support across all JK models,
  firmware variants or serial transports.

Future optional control must be a separate explicitly configured component
with validated commands, exclusive bus ownership and explicit authorisation.
Nothing in the current MQTT subscription path or TCP reader can trigger a BMS
write. See [NOTICE.md](NOTICE.md) for attribution and original licenses.
