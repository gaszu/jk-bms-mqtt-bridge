# GASZU – JK-BMS MQTT Bridge – konfiguracja HAOS

Samodzielny add-on pasywnego odczytu JK-BMS. Odbiera surowy strumień RS485
przez TCP, dekoduje 308-bajtowe DATA/SETUP z niezależnym ACK, publikuje
encje do natywnej integracji MQTT Home Assistant. Nie wysyła komend do BMS.
YamBMS pozostaje istniejącym masterem. Nie jest to integracja HACS,
nie wymaga Node-RED, dashboardu ani aktywacji.

[Schemat sprzętu, przewody i przykład YAML](HARDWARE.md).

## Pierwsze uruchomienie

Dodatek eksperymentalny (manual start). Nie uruchamiaj równolegle z
dotychczasowym publisherem na tym samym gateway/brokerze. Sprawdź:

- `gateway_ip_port`: adres i port istniejącego, transparentnego sniffera TCP.
- `mqttadresse_port`: adres i port brokera MQTT.
- `mqttuser`, `mqttpass`: dane brokera, jeśli wymagane. Tylko w opcjach HA.
- `mqtt_tls`: zgodnie z konfiguracją brokera.
- `bridge_id`: stabilne, unikalne oznaczenie magistrali (np. local).
- `mqtt_discovery_prefix`: zgodnie z HA (domyślnie homeassistant).
- `ha_status_topic`: opcjonalny topic birth/will HA, zwykle pozostaw pusty.
- `cell_count`: 1–16, zastępowane przez zwalidowane SETUP.
- `offline_seconds`: limit świeżości, domyślnie 90 s.
- `legacy_ids`: false podczas pierwszego testu, true tylko przy świadomej
  migracji konkretnych encji z poprzedniego dodatku.

Po uruchomieniu log powinien pokazać połączenie gateway. Sprawdź po 60 s
`validData` i powody odrzuceń. 300/310 B jeszcze nie interpretujemy;
nie modyfikuj sprzętu i adresów na próbę. W natywnej integracji MQTT powinny
pojawić się urządzenia o nazwach `JK-BMS <bridge_id> <adres>` i encje tylko po
zwalidowanych danych. Porównaj niezależnie pomiary i działanie YamBMS.

Urządzenie diagnostyczne JK-BMS bridge <bridge_id> pokazuje osobno stan MQTT,
HA online/offline/unknown, połączenie gateway, przyczynę oraz czas i wiek
DATA. Brak komunikatu HA oznacza unknown; utrata świeżości oznacza
niedostępność encji, nie podstawienie zera lub poprzedniego pomiaru.

**Nie odinstalowuj starego dodatku przed zakończeniem testów.** W razie
problemu zatrzymaj nowy mostek i uruchom poprzedni działający monitoring.
Nie usuwaj starych danych Recorder ani całych przestrzeni MQTT. Szczegółowa
mapa czujników, mechanizm, konfiguracja, instalacja ze sprawdzonego
commitu, migracja i rollback znajdują się w [TECHNICAL.md](TECHNICAL.md).
Kod: [gaszu/jk-bms-mqtt-bridge](https://github.com/gaszu/jk-bms-mqtt-bridge).

Źródła, autorstwo i licencja niekomercyjna: [NOTICE.md](../NOTICE.md),
[LICENSE](../LICENSE), [LICENSING.md](../LICENSING.md).
