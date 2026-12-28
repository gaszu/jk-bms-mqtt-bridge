# GASZU – JK-BMS MQTT Bridge

![Logo GASZU – JK-BMS MQTT Bridge](logo.png)

**1.2.2 · Community**

Pasywny odczyt JK-BMS przez RS485/TCP i publikacja encji w Home Assistant przez MQTT. Bez sterowania BMS.

Passive JK-BMS monitoring over RS485/TCP with Home Assistant MQTT entities. Read-only.

**Nasze rozwiązania / Features**

- RX-only, YamBMS pozostaje masterem.
- Ramki 308 B: suma, CRC i adres; 300/310 B odrzucane bez zgadywania.
- Osobne BMS i sesje TCP, automatyczne ponowne połączenie.
- MQTT Discovery bez Node-RED; LWT, status bramki i HA.
- Każdy BMS: świeżość i przyczyna niedostępności, nie sztuczne zero.
- Cztery BMS sprawdzone w jednej rzeczywistej instalacji HA.

![Schemat pasywnego podłączenia Waveshare ESP32-S3-RS485-CAN do RS485-2, MQTT i Home Assistant](docs/hardware-diagram.png)

[Pełna dokumentacja / Full documentation](https://github.com/gaszu/jk-bms-mqtt-bridge/blob/main/docs/TECHNICAL.md) ·
[Sprzęt i schemat / Hardware wiring](https://github.com/gaszu/jk-bms-mqtt-bridge/blob/main/docs/HARDWARE.md) ·
[Integracja HA: GASZU – JK-BMS RS485 Bridge](docs/INTEGRATION.md) ·
[Instalacja / Installation](https://github.com/gaszu/jk-bms-mqtt-bridge/blob/main/docs/HAOS.md) ·
[Historia wersji / Changelog](https://github.com/gaszu/jk-bms-mqtt-bridge/blob/main/docs/CHANGELOG.md)

[Licencje: MIT / PolyForm Noncommercial](https://github.com/gaszu/jk-bms-mqtt-bridge/blob/main/docs/LICENSE-SCOPE.md) ·
[Autorstwo / Attribution](https://github.com/gaszu/jk-bms-mqtt-bridge/blob/main/NOTICE.md)
