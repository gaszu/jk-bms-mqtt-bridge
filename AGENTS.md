# JK-BMS Passive MQTT Bridge – development rules

Independent Community-only bridge, currently 0.1.0-gaszu.1. The original
legacy fork is a reference, not a runtime dependency. Preserve LICENSE,
licensing notices, upstream attribution and source history of the fork.
Do not copy or modify Premium assets, paid features, activation, licence
checks or restricted components. Do not publish/deploy without Adam's
explicit request or claim hardware qualification from synthetic testing.

Until further explicit approval, this is strictly receive-only: keep the
existing RS485 master, do not send any bytes to the serial gateway, do not
subscribe to MQTT command topics or modify BMS settings. No CAN support
or guessing identity. Validate every frame before deriving values. Use
distinct transport sessions and device identities; no automatic topic
migration, no raw packet/private credential logs. Document protocol and
hardware assumptions and the reason for every intentional restriction.
Future control must remain independently configured and separately validated.

Review original configuration and model before any change, avoid unnecessary
dependencies, keep source comments and README consistent, update version,
CHANGELOG and community-versions.json when code/config changes. Manifest
hashes regenerate deliberately, never during a build. Run npm test,
npm run verify, and entrypoint loopback tests before publishing a release.
No changes to live HA, MQTT or BMS until explicitly authorized.
