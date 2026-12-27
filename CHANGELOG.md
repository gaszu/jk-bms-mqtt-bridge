# Changelog

## 0.1.3-gaszu.1 — development documentation

- Full technical PL/EN architecture, module boundaries, precise protocol,
  hardware scope, MQTT mappings, configuration, migration/rollback and
  verified-source HAOS installation plan.
- Add-on documentation and source comments explain passive limits,
  identity, checksum/field semantics, freshness and lifecycle decisions.
- Development standards enforce docs/code/manifest synchronization;
  regression verifies that all current decoded fields are documented.
- No runtime functionality change except displayed version; no HA deployment.

## 0.1.2-gaszu.1 — development HAOS candidate

- Fully qualified base image accepted by the Supervisor build schema.
- Explicit experimental/manual-start candidate; no ports, host network,
  elevated privileges, mounts or BMS command option.
- Authentic pinned Home Assistant Supervisor schema/default-option tests
  and built container startup/shutdown smoke check, no actual HAOS access.
- Bound MQTT shutdown even if pending acknowledgements stall.

## 0.1.1-gaszu.1 — development integrity

- Exclude private local options, logs, .env and key material from Docker
  context and Git.
- Verify automatically enumerated package and Git tracked files, including
  rejecting accidentally tracked private files. Preserve prior per-file
  version for unchanged files.
- Negative tests cover extra root files, local files and tracked overrides.

## 0.1.0-gaszu.1 — development (2026-12-27)

- Standalone passive TCP reader with strict 308-byte addressed reply gate,
  bounded framing and per-connection context.
- Basic telemetry from the reference community DATA layout and separate
  MQTT Discovery identities. Optional explicit legacy topic migration.
- MQTT availability, automatic reconnect, fresh DATA requirement.
- Minimal HA add-on candidate and standalone Node/Docker configuration;
  no Node-RED runtime or Premium code.
- Synthetic protocol regressions and real loopback CLI/MQTT test.
