# Attribution and boundaries

GASZU – JK-BMS MQTT Bridge, version 1.2.2.

Copyright notices and the noncommercial license of the original project are preserved.
Protocol knowledge, checksum/ACK layout, public community frame field mapping and
optional legacy MQTT identifiers derive from
[Jean-Luc Martinelli / Simply Home Energy / SmartPhoton, upstream JK-BMS RS485/CAN Add-on](https://github.com/jean-luc1203/jkbms-rs485-addon).
Reference checkpoint:
[gaszu/jkbms-rs485-addon f6214023c96432ecdbb22f24d72671a8aa71d858](https://github.com/gaszu/jkbms-rs485-addon/commit/f6214023c96432ecdbb22f24d72671a8aa71d858).
Specifically, the reference community Broadcast framer/strict reply rules and
the community DATA buffer parser node e1e32d6c66126190 plus its DATA MQTT
telemetry publisher node 39f7fd7720e246a1 were inspected. The bridge implements
a standalone protocol/transport and Home Assistant discovery path.

This package does not contain the original Node-RED graph, Premium
dashboards, assets, templates, generation code, license checks, activation
mechanisms, or any BMS control function. No commercial license is granted.
The exact original LICENSE and licensing notices are included, unmodified.
This is a noncommercial community development; a separate commercial
agreement would be required for professional, installer or business use.

Original GASZU victory-laurel artwork was created for this bridge; no upstream
Premium or third-party image assets were copied.

## Independent GASZU portions

The original GASZU native configuration companion, Royal dashboard, artwork,
brand tokens and independent tests explicitly enumerated in license-scope.json
are MIT licensed; their copyright notices and license texts are included.
The original upstream attribution and noncommercial scope above continue to
apply to the remaining Community source, including the Node decoder/runtime.
No MIT grant is made for upstream or uncertain material; combined use remains
subject to applicable licenses. See docs/LICENSE-SCOPE.md.
