# Changelog

## 0.1.0-gaszu.1 — development (2026-12-27)

- Standalone passive TCP reader with strict 308-byte addressed reply gate,
  bounded framing and per-connection context.
- Basic telemetry from the reference community DATA layout and separate
  MQTT Discovery identities. Optional explicit legacy topic migration.
- MQTT availability, automatic reconnect, fresh DATA requirement.
- Minimal HA add-on candidate and standalone Node/Docker configuration;
  no Node-RED runtime or Premium code.
- Synthetic protocol regressions and real loopback CLI/MQTT test.
