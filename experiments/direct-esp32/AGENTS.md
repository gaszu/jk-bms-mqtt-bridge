# GASZU direct firmware experiment — 0.0.1

- This is an offline prototype, not a release or installation candidate. No
  live changes, OTA, BMS commands, or second master without explicit user
  authorization; this project is strictly RX only. Preserve existing master.
- Keep independently verified wire facts separate from adapter and transport.
  No copying upstream decoder/paid code, no blanket MIT claim without reviewed
  provenance for all parts. MIT file headers cover original adapter/test code
  only; wire profile remains under review. Existing app licensing/history is
  preserved separately.
- Keep original YAML and migration/rollback documentation. Confirm exact
  device revision and GPIO before changes. No guesses: unsupported fields,
  addresses or malformed frames stay unavailable. No fake zero. Device IDs
  are stable and isolated; migrate existing IDs only under an approved plan.
- Source comments explain checksum coverage, timestamps, address matching,
  field types, MQTT reconnect and availability. Keep docs, version and tests
  synchronized. Save SHA-256 per file; never auto-rewrite digests during build.
- Never commit raw captures, secrets, private logs/data, compiled artifacts,
  local configs or identifiers. Only synthetic tests may be redistributed.
- Validate pinned ESPHome config including negative TX/flow tests, strict
  host C++ replay, actual target firmware compilation, separate bench/reset
  and hardware test before approval to run. No certification claims.
