# GASZU – JK-BMS MQTT Bridge

![GASZU – JK-BMS MQTT Bridge](../logo.png)

**1.2.2 · Community**

[English overview](#english-overview) · [Schemat](#architektura) ·
[Konfiguracja](#konfiguracja) · [Encje](#telemetria-i-encje-mqtt) ·
[Instalacja i migracja](#instalacja-i-migracja-haos) · [Rozwój](#rozwój-i-walidacja)

Własny, samodzielny mostek między magazynami energii JK-BMS a Home Assistant,
rozwijany w repozytorium [gaszu/jk-bms-mqtt-bridge](https://github.com/gaszu/jk-bms-mqtt-bridge).
Jego jedyny cel to odbiór surowych ramek RS485, sprawdzenie ich integralności,
dekodowanie pomiarów i wystawienie encji poszczególnych magazynów przez MQTT
Discovery. Nie potrzebuje Node-RED, dashboardu dostawcy ani aktywacji.
Nie zarządza ładowaniem, rozładowaniem, balansowaniem ani parametrami ochrony BMS.

Kod jest oparty na wiedzy protokołu i publicznej części Community projektu
Jean-Luc Martinelli / SmartPhoton, nie na jego płatnych elementach.
Zobacz [NOTICE.md](../NOTICE.md) i [LICENSE](../LICENSE). Dekoder i
pozostała część Community nadal mają licencję **PolyForm Noncommercial**.
Niezależne komponenty GASZU, karta Royal i autorska marka wskazane w
[zakresie plików MIT](LICENSE-SCOPE.md) mają osobną licencję. Nie oznacza
to zgody na zastosowanie komercyjne całego mostka.

## Architektura

```text
   istniejący master RS485, np. YamBMS  <====>  JK-BMS 1 ... N
                                          |
                           niezależny pasywny sniffer RS485
                                          |
                                  surowy strumień TCP
                                          v
+---------------------------------------------------------------+
| Home Assistant OS – nasz add-on (jeden proces Node.js)          |
| config -> TCP RX -> Framer -> walidacja -> DATA/SETUP decoder  |
|                                      |                        |
|                       identyfikacja adresu i telemetria         |
|                                      v                        |
|                 MQTT (discovery, state, availability)         |
+---------------------------------------------------------------+
                                          |
                                  broker MQTT
                                          |
                                          v
              natywna integracja MQTT w Home Assistant
                           |                         |
                    urządzenie BMS_1         urządzenie BMS_N
                           |                         |
                        encje                      encje
```

**Podział odpowiedzialności:**

- Sniffer sprzętowy tylko odbiera RS485 i przekazuje niezmienione bajty na TCP.
  Nie jest częścią Home Assistanta; jego firmware pozostaje osobnym projektem.
- Nasz add-on HAOS uruchamia własny decoder z tego repozytorium. Technicznie
  jest to aplikacja Supervisora, a nie komponent HACS/custom_components.
  Ten sam kod można uruchomić samodzielnie poza HAOS.
- Broker MQTT (np. Mosquitto) transportuje pomiary. Natywna integracja MQTT
  Home Assistanta rejestruje urządzenia/sensory na podstawie Discovery;
  nie instalujemy drugiego decodera ani osobnego komponentu HACS.
- YamBMS pozostaje istniejącym masterem. Na RS485 nie dokładamy drugiego
  mastera. Główna komunikacja BMS–falownik, zabezpieczenia sprzętowe i nastawy
  magazynów pozostają niezależne od mostka. Jeżeli magistrala nie ma aktywnego
  ruchu, pasywny mostek nie wygeneruje pomiarów sam z siebie.

Nie ma kodu nadawania ładunku aplikacyjnego do TCP sniffera ani subskrypcji
MQTT poleceń. W przyszłości ewentualna obsługa sterowania będzie odrębnym,
domyślnie wyłączonym i osobno zwalidowanym modułem, z wyłącznym dostępem
do właściwego kanału BMS i wyraźną zgodą na wdrożenie. To osobny zakres,
nie funkcja 0.1.x.

## Moduły źródłowe

| Plik | Odpowiedzialność / responsibility |
|---|---|
| `src/main.cjs` | Punkt wejścia, wczytanie konfiguracji, uruchomienie klienta MQTT, LWT i obsługa SIGINT/SIGTERM. |
| `src/config.cjs` | Walidacja wartości i endpointów, domyślne parametry, spójność z HA `config.yaml`. Nie zawiera danych instalacji. |
| `src/protocol.cjs` | Buforowanie odbieranych bajtów, identyfikacja delimitera, sum8, CRC16, walidacja DATA/SETUP i mapowanie pomiarów. Bez sieci i MQTT. |
| `src/discovery.cjs` | Stabilne identyfikatory urządzenia/encji, tematy MQTT, klasy/typy/jednostki, osobna przestrzeń magistrali. |
| `src/bridge.cjs` | Cykl życia TCP/MQTT, osobna sesja każdego połączenia, routing zwalidowanych ramek, liczba cel per BMS, freshness i dostępność; brak nadawania do RS485. |
| `config.yaml`, `build.yaml`, `repository.yaml`, `Dockerfile` | Natywny add-on HAOS, architektury amd64/aarch64, opcje i budowanie minimalnego obrazu. |
| `package.json`, `package-lock.json` | Jedna bezpośrednia zależność wykonawcza: MQTT.js przypięty do 5.15.2; zamknięte drzewo zależności. |
| `test/` | Testy syntetyczne, integralność, rzeczywisty proces loopback TCP/MQTT oraz walidacja metadanych oficjalnym Supervisor. |
| `verify.cjs`, `community-versions.json` | Wersjonowanie poszczególnych plików, SHA-256, kontrola kompletności źródeł i plików śledzonych przez Git. |

Takie rozdzielenie pozwala niezależnie rozwijać format ramek, mechanizm
transportowy i publikację MQTT, zamiast przepisywać dużą aplikację po każdej
zmianie jednej warstwy.

## Protokół RS485 i zasady dekodowania

Wejście musi być niezmienionym binarnym strumieniem RS485 przesyłanym przez
TCP. Granica pakietu TCP nie jest granicą ramki. `Framer` utrzymuje bufor
na bieżącą sesję TCP, rozpoznaje nagłówek JK `55 AA EB 90` oraz zwalidowane
11-bajtowe zapytania Modbus o rejestry `161E` / `1620`, o funkcji `10`
(hex). Kandydat kończy się przed następnym rozpoznanym nagłówkiem/zapytaniem.
Otwartego kandydata na zamknięciu połączenia nie przenosimy do kolejnej sesji.
Fałszywy delimiter może spowodować konserwatywne odrzucenie danych, nie próbę
odgadywania granic. Bufor nierozstrzygniętego kandydata >16 KiB jest czyszczony;
krótkie kandydaty <180 B są odrzucane.

| Długość / length | Polityka / policy |
|---|---|
| 308 B | Obsługiwany profil: 300 B JK + 8 B Modbus ACK. Walidacja nagłówka, typu, sum8, zakresu adresu, struktury i CRC ACK. |
| 300 B | Brak niezależnego ACK z adresem; w tej wersji nie publikujemy. |
| 310 B | Niezidentyfikowany wariant/dodatkowe bajty; w tej wersji nie publikujemy. Nie twierdzimy, że to zawsze błędna ramka. |
| Inna | Niewspierana długość lub fragment, liczony jako odrzut. |

Dla 308 B: bajty 0–298 sumujemy modulo 256 i porównujemy z bajtem 299.
ACK zajmuje 300–307: adres 0–15, funkcja `10`, rejestr `161E` dla SETUP
lub `1620` dla DATA, wartość ilości 1 i CRC16-Modbus z bajtów 300–305
(wielomian `A001`, inicjalizacja `FFFF`, CRC little-endian w 306–307).
Typ SETUP = 1, DATA = 2. SETUP dodatkowo wymaga zgodności adresu uint32 LE
w bajtach 270–273 z adresem ACK. SETUP dostarcza liczbę cel i nie wystawia
poleceń ani zapisów ustawień; liczba <1 albo >16 wyłącza publikację danych
dla tego adresu w bieżącej sesji do następnego poprawnego SETUP lub reconnect.
Przy braku SETUP używamy jawnie skonfigurowanej liczby cel (domyślnie 16).

Adres 0 nazywamy `BMS_master` wyłącznie w nomenklaturze MQTT; nie oznacza to,
że instalacja musi mieć sprzętowy master JK-BMS. Adresy 1–15 to odrębne
urządzenia. **Nie** przypisujemy adresu na podstawie poprzedniego zapytania,
kolejności magazynów, numeru BMS z innej sesji ani domyślnej listy. Obsługa
300/310 B jest możliwym kierunkiem rozwoju dopiero po uzyskaniu zanonimizowanej
rzeczywistej próbki i dowodu jednoznacznego przypisania tożsamości.

## Sprzęt i topologia

[Sprawdzony przykład podłączenia, schemat i YAML Waveshare ESP32-S3-RS485-CAN](HARDWARE.md).

| Rozwiązanie | Stan wsparcia |
|---|---|
| JK-BMS z ruchem RS485 odpowiadającym opisowi 308 B, 1–16 cel | Protokół i decoder przetestowane syntetycznie; Potwierdzona pierwsza instalacja HAOS z czterema JK-BMS; pełna kwalifikacja sprzętowa nadal przed nami. |
| [Waveshare ESP32-S3-RS485-CAN](https://www.waveshare.com/wiki/ESP32-S3-RS485-CAN) z firmware pasywnego sniffera | Wykorzystane w działającej pierwszej instalacji z czterema BMS; szersza kwalifikacja innych rewizji przed nami. Moduł ma izolowany RS485; nie mylić firmware pasywnego z dwukierunkowym demo producenta. |
| [Waveshare RS485 TO ETH](https://www.waveshare.com/rs485-to-eth.htm) | Potencjalny sprzęt z transparentnym TCP Server. Niezweryfikowana współpraca z nowym mostkiem; wymaga sprawdzenia trybu odbioru i elektryki. |
| Inny transparentny gateway RS485/TCP | Potencjalny, jeżeli daje cały niezmieniony strumień binarny i nie konkuruje z masterem. |
| Bezpośredni USB-RS485, UDP, Modbus TCP, CAN, BLE, active polling | Poza aktualną implementacją. Nie są wymogiem obecnej topologii. |

Można używać jednego mostka na jedną magistralę. Kolejne niezależne
magistrale muszą mieć różne `bridge_id` oraz własne endpointy TCP.
Przy wspólnym brokerze nie wolno używać dwóch klientów z identycznym
`bridge_id`. Gateway musi udostępniać surowe ramki, nie konwertować ich
na MQTT/JSON/protokół Modbus TCP ani dopisywać handshake/heartbeat.
Przed podłączeniem sprawdzamy oryginalny YAML/firmware, rewizję płytki,
tryb odbioru nadajnika RS485, parametry UART i terminację istniejącej
instalacji. Nie narzucamy uniwersalnego pinoutu ani prędkości RS485.
W przypadku pojedynczego klienta TCP nie uruchamiamy drugiego nasłuchu
równolegle. Nie modyfikujemy firmware sniffera tylko po to, aby instalować
nasz add-on.

## Konfiguracja

HAOS: opcje Supervisora z `config.yaml` zapisywane do `/data/options.json`.
Standalone: duplikat `example-config.json` jako plik prywatny, np.
`JKBMS_CONFIG=/path/to/private-options.json`. Node.js >=24.
Urządzenie TCP i broker muszą być osiągalne z sieci kontenera; nie udostępniaj
niezaszyfrowanego portu TCP sniffera w Internecie.

| Parametr | Domyślnie | Zasada |
|---|---|---|
| `gateway_ip_port` | `192.0.2.10:502` (**placeholder**) | Surowy TCP server sniffera, host:port. Port 1–65535; IPv6 w nawiasach kwadratowych. |
| `mqttadresse_port` | `core-mosquitto.local.hass.io:1883` | Broker MQTT; wpisz faktyczny host i port swojej instancji. |
| `mqttuser`, `mqttpass` | puste | Opcjonalne dedykowane dane brokera. Tylko lokalnie, nigdy Git lub log. |
| `mqtt_tls` | false | True wybiera MQTT over TLS i standardową weryfikację certyfikatu; podaj odpowiadający port brokera. |
| `bridge_id` | `local` | Stabilny, unikalny identyfikator magistrali i klienta MQTT; 1–31 znaków, małe litery, cyfry, `_`, `-`; pierwszy znak alfanumeryczny. Nie zmieniaj bez migracji. |
| `mqtt_discovery_prefix` | `homeassistant` | Musi odpowiadać ustawieniu MQTT Discovery HA; jeden segment tematu z liter, cyfr, `_`, `-`. |
| `ha_status_topic` | puste → `<mqtt_discovery_prefix>/status` | Topic birth/will HA, jeśli skonfigurowano inny niż standardowy. Wyłącznie literalny topic bez wildcardów, nie własna przestrzeń mostka. |
| `cell_count` | 16 | Fallback 1–16, do momentu poprawnego adresowanego SETUP per BMS w tej sesji. |
| `offline_seconds` | 90 | 10–3600 s: limit braku danych z BMS, timeout ciszy TCP oraz `expire_after` encji. |
| `legacy_ids` | false | Jawna migracja do kompatybilnych identyfikatorów starego dodatku na jednej magistrali; nie używać równolegle ze starym publisherem. |

Wprowadzamy tylko te opcje; brak opcji aktywnego zapisu, CAN czy UART
w runtime. W kodzie rozpoznawane są dodatkowo błędne stare wartości
`use_gateway: false`, `bms_broadcasting: false`, `CAN_bus_usage: true`
i konfiguracja jest odrzucana zamiast uruchomienia nieobsługiwanego trybu.
Nie importujemy całej konfiguracji starego add-on. Kopiujemy wyłącznie
potrzebne hosty/porty i dane brokera na danej instancji, bez kopiowania
sekretów do repozytorium.

## Telemetria i encje MQTT

Domyślny schemat, np. mostek `local`, adres BMS 1:

- `jkbms_bridge/local/BMS_1/<pole>` – scalar state topic (case-sensitive),
  np. `jkbms_bridge/local/BMS_1/Cell_1_volt`.
- `homeassistant/sensor/jkbms_local_bms_1_<pole_malymi_literami>/config`
  lub `homeassistant/binary_sensor/...` – MQTT Discovery.
- Proponowany `entity_id`, np. `sensor.jkbms_local_bms_1_cell_1_volt`;
  faktyczny ID przydziela rejestr HA, może być zmieniony ręcznie lub mieć
  sufiks w przypadku istniejącej kolizji.
- `unique_id=jkbms_local_bms_1_cell_1_volt`,
  identyfikator urządzenia `jkbms_local_bms_1`, nazwa urządzenia
  `JK-BMS local 1`. Dla adresu 0 używany jest `bms_master`.
- `jkbms_bridge/local/availability` i
  `jkbms_bridge/local/BMS_1/availability` – globalna i per-BMS dostępność,
  obie muszą być online.

Jeśli włączone `legacy_ids`, stan przykładowego pola to
`BMS_1/Cell_1_volt`, config `homeassistant/sensor/bms_1_bms_Cell_1_volt/config`,
`unique_id=BMS_1_device_bms_Cell_1_volt_v4`. Nazwa i identyfikator
urządzenia odpowiadają publicznemu staremu publisherowi.
Dostępność nadal pozostaje w niezależnej przestrzeni mostka. Tryb legacy nie
jest gwarancją przejęcia CAŁEJ starej integracji ani zachowania automatycznie
historii rejestratora: tylko zgodne obsługiwane pola można zweryfikować.

**Mapa aktualnie dekodowanych danych / current fields.** Nazwa poniżej to
ostatni segment state topic; w domyślnym `entity_id` zmieniana na małe litery.
Skróty u/i oznaczają unsigned/signed integer, format wielobajtowy little-endian;
offset liczony od początku ciała JK. Pole `{i}` oznacza indeks 1–16 w
granicach ustalonej liczby cel. Wartość = odczyt raw / dzielnik.

| Pole MQTT / topic key | Znaczenie PL / EN | Typ, offset, skala | Jednostka |
|---|---|---|---|
| `Tension_Totale_volt` | napięcie pakietu / pack voltage | u16 @234 /100 | V |
| `Courant_total` | prąd ze znakiem / signed current | i32 @158 /1000 | A |
| `Puissance_Totale` | moc raportowana BMS / reported power | u32 @154 /1000 | W |
| `SOC_pourcentage` | stan naładowania / SOC | u8 @173 /1 | % |
| `SOH_pourcentage` | raportowana kondycja / SOH | u8 @190 /1 | % |
| `Capacite_restante` | pozostała pojemność / remaining capacity | i32 @174 /1000 | Ah |
| `Capacite_batterie` | pojemność raportowana / nominal capacity | i32 @178 /1000 | Ah |
| `Nombre_Cycle` | liczba cykli / cycle count | i32 @182 /1 | licznik |
| `Cycle_Capacite` | pojemność cykli / cycle capacity | i32 @186 /1000 | Ah |
| `Total_runtime` | czas pracy / uptime | u32 @194 /1 | s |
| `Mos_temp` | MOSFET / MOS temperature | i16 @144 /10 | °C |
| `Sonde_1_temp`, `Sonde_2_temp` | temperatury 1/2 / probes 1/2 | i16 @162 /10, @164 /10 | °C |
| `Sonde_3_temp`, `Sonde_4_temp` | temperatury 3/4 / probes 3/4 | i16 @258 /10, @256 /10 | °C |
| `Balance_courant` | prąd balansowania / signed balance current | i16 @170 /1000 | A |
| `Balance_Action` | aktywność balansowania / balancing active | u8 @172, 0 lub 100 -> 0/1 | binary_sensor |
| `Switch_Charge`, `Switch_Decharge`, `Switch_Balance` | stany ładowania, rozładowania i zezwolenia balansowania / switch states | u8 @198, @199, @200 tylko 0/1 | binary_sensor |
| `Heating` | stan ogrzewania / heating status | u8 @215 tylko 0/1 | binary_sensor |
| `Heating_Current` | prąd ogrzewania / heating current | i16 @236 /1000 | A |
| `charge_status_time` | czas statusu ładowania / charge status time | u16 @278 /1 | s |
| `charge_status` | kod stanu ładowania / charge status code | u8 @280 /1 | kod raw |
| `Cell_{i}_volt` | napięcie celi / cell voltage | u16 @6+2·(i−1) /1000 | V |
| `Cell_{i}_ohm` | rezystancja raportowana przez BMS / BMS reported resistance | i16 @80+2·(i−1) /1000 | Ω |
| `cell_count_used` | użyta liczba cel / cell count | SETUP lub konfiguracja | licznik |
| `cell_voltage_average`, `cell_voltage_delta` | średnia i różnica max−min / average and delta | obliczone z pełnego zestawu | V |
| `cell_voltage_min_value`, `cell_voltage_max_value` | minimum i maksimum / extremes | obliczone | V |
| `cell_voltage_min_number`, `cell_voltage_max_number` | numery cel min/max / cell indexes | obliczone | indeks od 1 |

Wartości liczbowe są sensorami; stany binarne mają payload 1/0, nie są
przełącznikami sterującymi. SoC/SOH >100 i nieznane wartości binarne
pomijamy. Nie publikujemy napięcia celi <=0 ani jej rezystancji w takim
przypadku; rezystancja ujemna także jest pomijana. Brak któregokolwiek
napięcia wyklucza obliczenie pełnego min/max/delta/średniej dla tej ramki.
Nie oznacza to zerowego pomiaru, a poprzednie stany w HA wygasają poprzez
`expire_after`. Rezystancja BMS **nie** jest niezależnym DCIR celi ani
edytowalną wartością kompensacji. Znaczenie znaku prądu, skala i kody
`charge_status` wymagają porównania na konkretnym firmware; nie odwracamy
ich ani nie przypisujemy nieudokumentowanych nazw. Nie dekodujemy alarmów,
DRY ani innych formatów spoza tej tabeli.

### Odświeżanie i dostępność

Po połączeniu MQTT ustawiamy retained global offline oraz wszystkie
dopuszczalne 16 adresów offline i czekamy na potwierdzenia QoS1 przed
global online. To **nie** tworzy phantom devices: Discovery dopiero po
pierwszej poprawnej ramce DATA danego adresu. Dostępność globalna oznacza
gotowość MQTT mostka, a per-BMS aktualną telemetrię. Discovery i availability
QoS1, retained; pomiary QoS0, **bez retain**, żeby restart HA/brokera nie
odtwarzał starych pomiarów jako świeżych. Birth MQTT
`<ha_status_topic>=online` (domyślnie `homeassistant/status`) od HA czyści cache discovery,
następna poprawna DATA ponawia deklarację. To jedyna subskrypcja.

Rozłączenie TCP ustawia wykryte urządzenia offline, odrzuca kontekst ramki
i liczbę cel z SETUP; reconnect od 2 s z ograniczonym backoff do 30 s przy kolejnych nieudanych próbach. Jedna sesja i jeden timer, bez kolejki prób. Brak bajtów przez
`offline_seconds` zamyka socket i ponawia połączenie. Każdy BMS może
wygasnąć niezależnie, nawet gdy inny nadal wysyła poprawne dane. MQTT
reconnect wymaga nowej ramki DATA; LWT global offline przy awarii procesu.
SIGTERM zatrzymuje socket/timery i ogłasza offline, z ograniczeniem
czasu zamknięcia MQTT do 2 s w przypadku zawieszonego potwierdzenia.

Co 60 s logowana jest skumulowana diagnostyka `bytes`, `validData`,
`validSetup`, `drops` i konkretne powody, np. `checksum`, `ack_crc`,
`setup_address_mismatch`, `unsupported_300`, `unsupported_310`,
`unsupported_other_length`, `unsupported_cell_count`, `short_candidate`,
`buffer_limit`. Sam przyrost `bytes` nie oznacza poprawnej telemetrii.
Nie logujemy treści ramek, sekretów ani pełnych zrzutów urządzeń. Powtarzające
się błędy połączenia logujemy maksymalnie co minutę per rodzaj błędu.

### Diagnostyka połączenia HA – bridge – gateway

Osobne encje diagnostyczne (bez zmiany istniejących identyfikatorów pomiarów):

| Encja (przykład `bridge_id=local`) | Znaczenie |
|---|---|
| `binary_sensor.jkbms_local_bridge_diag_mqtt_connected` | Gotowość połączenia publikującego MQTT (global online/offline, LWT). Jeżeli padnie sam broker, natywna integracja MQTT HA oznacza encje jako niedostępne; nie ma alternatywnej drogi alarmu przez niedostępny broker. |
| `sensor.jkbms_local_bridge_diag_ha_status` | `online`, `offline` albo `unknown`, na podstawie odebranego komunikatu HA na jego topic birth/will. Brak retained status = unknown, nie automatycznie offline. |
| `sensor.jkbms_local_bridge_diag_ha_signal_received` | Timestamp odebrania ostatniego statusu HA (także retained); unknown przed pierwszym sygnałem. To nie jest cykliczny heartbeat ani czas faktycznej awarii HA. |
| `sensor.jkbms_local_bridge_diag_gateway_status` | TCP: connecting, connected lub disconnected, niezależnie od HA i MQTT. |
| `sensor.jkbms_local_bridge_diag_reason` | Ludzki opis, np. HA status unknown, brak świeżych danych, gateway rozłączony, ostatni odrzut CRC lub niewspierany format; liczba BMS ze świeżymi danymi. |
| `sensor.jkbms_local_bridge_diag_last_data_at`, `sensor.jkbms_local_bridge_diag_last_data_age` | Rzeczywisty czas i wiek ostatniej zwalidowanej DATA dla wszystkich adresów; niedostępne przed pierwszą poprawną ramką. |
| `sensor.jkbms_local_bms_1_diag_reason`, `sensor.jkbms_local_bms_1_diag_last_data_at`, `sensor.jkbms_local_bms_1_diag_last_data_age` | Przyczyna stanu, czas i wiek ostatniej zwalidowanej DATA konkretnego adresu. Dostępne diagnostycznie nawet przy braku świeżej telemetrii. Powstają tylko po poprawnie rozpoznanym BMS, nie na podstawie uszkodzonej ramki. |

Aktualizacja diagnostyki przy zmianach stanu i co 10 s; wiek jest w sekundach,
a znaczniki czasu ISO-8601 UTC. To nie fikcyjne pomiary: nie wysyłamy 0 ani
poprzedniego pomiaru jako zastępstwa brakującej/nieważnej DATA. Stan BMS
unavailable po utracie gateway lub timeout, niezależnie od pozostałych BMS.
Błędnej ramki bez wiarygodnej tożsamości nie przypisujemy do konkretnego
magazynu: log i opis mostka pokazują przyczynę, pomiar wygasa normalnie.
Osobne retained deklaracje i dostępność diagnostyczna są resetowane przed
global online, żeby stare znaczniki czasu nie wyglądały na świeże po restarcie.

## Instalacja i migracja HAOS

Opcjonalna [natywna integracja GASZU – JK-BMS RS485 Bridge](INTEGRATION.md) korzysta z
istniejącego dodatku i nie zastępuje MQTT Discovery.

Dokumentacja opisuje **plan do wykonania po uzyskaniu zgody**, a nie
przeprowadzoną instalację. Nasz addon ma nowy slug `jk_bms_passive_mqtt_bridge`,
architektury amd64/aarch64, stage experimental i boot manual. Nie wymaga
host network, otwierania portu, ingress, USB/UART, mapowania konfiguracji HA,
uprzywilejowania ani Supervisor API.

### Instalacja ze źródła naszego GitHuba

Repozytorium jest publiczne, nadal na licencji niekomercyjnej. W HAOS
wejdź w Ustawienia → Aplikacje → Sklep → Repozytoria, dodaj
`https://github.com/gaszu/jk-bms-mqtt-bridge`, a następnie wybierz
**GASZU – JK-BMS MQTT Bridge**. Przed instalacją sprawdź wersję i zielone
CI. Repo można pobrać anonimowo; nie podawaj tokenów w URL.

Alternatywnie: kontrolowana instalacja lokalnego add-on z przypiętego commitu.

1. Na autoryzowanym komputerze sprawdź, który commit naszego repo ma zielone
   CI i został zatwierdzony do testu. Użyj jego pełnego SHA; nigdy nie instaluj
   niezweryfikowanej zmiennej gałęzi. Eksport zawiera tylko śledzone pliki.
   Poniżej przykład poleceń na komputerze z uprawnieniami do naszego repo,
   z SHA wpisanym z zatwierdzonego wyniku (placeholder celowy):

   ```sh
   git clone https://github.com/gaszu/jk-bms-mqtt-bridge.git
   cd jk-bms-mqtt-bridge
   BRIDGE_COMMIT='<zweryfikowany pełny SHA commitu>'
   git checkout --detach "$BRIDGE_COMMIT"
   npm ci --no-audit --no-fund
   npm run verify
   npm test
   git archive --format=tar.gz -o ../jk-bms-passive-mqtt-bridge.tar.gz "$BRIDGE_COMMIT"
   ```

   Nie eksportuj `.git`, `node_modules`, lokalnych opcji i logów. GitHub jest
   naszym jednym źródłem kodu; lokalna kopia ma być identyczna ze sprawdzonym
   commitem, a nie osobno poprawianą wersją.
2. Przenieś ten eksport przez dozwolony lokalny dostęp do HAOS, rozpakowując
   do nowego folderu udostępnianego jako
   `/local_apps/jk_bms_passive_mqtt_bridge/` (w starszym HAOS/SSH alias
   `/addons/jk_bms_passive_mqtt_bridge/`; sprawdź istniejący mount). Nie
   dubluj instalacji w obu ścieżkach i nie nadpisuj
   folderu starego add-on. Powinien zawierać własne `config.yaml`,
   `build.yaml` i Dockerfile. Zobacz
   [oficjalny opis lokalnych app](https://developers.home-assistant.io/docs/apps/tutorial/).
   Odśwież sklep aplikacji Supervisora, zainstaluj lokalnego kandydata,
   nie uruchamiaj go jeszcze. Wprowadzaj tylko opcje z tabeli, porównane
   z działającą instalacją; sekret brokera pozostaje w opcjach HA.
3. W sklepie app używamy wyłącznie własnego publicznego URL. Nie wskazujemy repozytorium Jean-Luca ani
   starego forka jako źródła nowego dodatku. Aktualizacja z naszego źródła
   ma być po zmianie wersji, zielonym CI i akceptacji instalacji.
   W trybie lokalnym następny eksport przygotowujemy z nowego przypiętego
   commitu, zachowujemy folder poprzedniej wersji i dane opcji do rollbacku;
   nie nadpisujemy ręcznie działającego obrazu bez przebudowania go.

### Przejęcie od dwóch starych dodatków

Celem jest pozostawienie w HA wyłącznie **naszego nowego add-on + istniejącej
natywnej integracji MQTT**, bez dodatku Jean-Luca ani naszej poprawionej
wersji starego forka. YamBMS i niezależne urządzenia ESPHome pozostają.
Nie usuwamy obu starych dodatków przed zweryfikowaniem zamiennika.

1. Zapisz wersje, opcje, status obu starych addonów i ich faktyczne
   identyfikatory w danej instancji, zrób kopię konfiguracji/backup.
   Ustal używane tematy MQTT, istniejące wpisy rejestru encji, zależności
   dashboardów, EMS i automatyzacji. Nie usuwaj istniejących danych Recorder.
   Ustal, czy gateway obsługuje więcej niż jednego klienta.
2. Nowy add-on domyślnie `legacy_ids: false`, stabilne `bridge_id` dla
   danej magistrali. Na czas przełączenia zatrzymaj obserwujące stare
   addony, aby nie rywalizować o socket lub ten sam broker. Nie zatrzymuj
   YamBMS ani BMS–falownik. Uruchom nowy mostek, poczekaj na poprawne DATA.
3. Sprawdź log gateway connected i liczniki po 60 s. W HA MQTT powinno
   zostać odkryte dokładnie tyle urządzeń BMS, ile zaobserwowano jako
   poprawne adresy. Porównaj napięcie pakietu i cel, SoC, prąd ze znakiem,
   minimum/maksimum, temperatury z niezależnym działającym źródłem
   (np. YamBMS/aplikacja JK). Pojedyncze 0 B, brak ramek lub wyłącznie
   `unsupported_300/310` nie znaczy, że można zmienić adresy/CRC na próbę.
   Przerwij, zbierz zanonimizowany materiał do analizy protokołu osobno.
4. Sprawdź, że YamBMS i CAN do falownika działają nieprzerwanie, że podczas
   działania mostka nie wysyłamy poleceń na magistralę, a odczyty i
   dostępność wracają po kontrolowanym restarcie nowego add-on lub
   nieinwazyjnym rozłączeniu jego własnego TCP. Nie przerywaj RS485
   mastera ani pracy magazynu do testu aplikacji.
5. Ustal sposób zastąpienia encji: zostaw odrębne IDs i skieruj do nich
   dashboard/EMS/automatyzacje, albo przetestuj `legacy_ids: true` tylko
   dla zgodnych pól jednej magistrali na broker. W drugim wariancie
   najpierw zatrzymaj własny nowy add-on, zapisz listę jego własnych
   odrębnych discovery, usuń **wyłącznie** jego niepotrzebne retained
   discovery po upewnieniu się co do właściciela, potem uruchom legacy.
   Nie czyść globalnie MQTT i nie usuwaj historii HA; nie zakładaj
   bijekcji wszystkich starych encji z mapą tego mostka.
6. Po okresie bezbłędnej obserwacji i akceptacji użytkownika można osobno
   odinstalować oba niepotrzebne stare addony, ewentualnie wycofać ich
   repozytoria ze sklepu (jeżeli nie obsługują niczego innego), a zidentyfikowane
   pozostałości ich własnego retained Discovery usunąć punktowo.
   Nie odinstalowujemy systemowej integracji MQTT, brokera, EMS, ESPHome
   ani YamBMS. Rozwiązanie docelowe pozostaje w naszym repo.

**Rollback:** zatrzymaj nowy bridge, przywróć dokładną poprzednią
konfigurację opcji/encje zależne i uruchom poprzedni działający monitoring
(tylko jeden aktywny publisher dla danej magistrali). Przy podmienianiu
retained discovery przywróć go z kopii lub uruchom poprzedni publisher
i zweryfikuj odtworzenie jego encji. Nie usuwaj w ciemno wpisów rejestru
ani starej historii. Przy rollbacku aktualizacji samego mostka: wróć do
poprzedniego zatwierdzonego SHA/obrazu i poprzedniego config, potem
zweryfikuj komunikację. Żadna z tych operacji nie dotyka nastaw BMS.

### Uruchomienie poza HAOS

```sh
npm ci --no-audit --no-fund
npm run verify
npm test
JKBMS_CONFIG=/path/to/private-options.json npm start
```

Alternatywnie buduj dołączonym Dockerfile i montuj prywatny plik opcji
tylko do odczytu do `/data/options.json`. Nie kopiuj sekretów do kontekstu
budowania; `.gitignore` i `.dockerignore` blokują prywatne opcje, logi,
pliki .env, klucze i foldery secrets. Retained konfiguracji MQTT nie usuwamy
automatycznie z brokera.

## Rozwój i walidacja

- Od 1.0.0 każda wersja ma zwykły numer SemVer `x.y.z`, bez dopisku,
  oraz wpis CHANGELOG. Historia `-gaszu.N` zachowana. Zmienione
  pliki otrzymują własny numer wersji i SHA-256 w
  `community-versions.json`; niezmienione zachowują poprzedni numer.
  `npm run verify` sprawdza każdą ścieżkę, hash, bieżącą wersję i indeks Git
  w checkout, odrzuca nawet wymuszone dodanie lokalnego sekretu. Nie
  generuje automatycznie nowych hashy.
- Testy protocol/core: CRC niezależnym wektorem, wszystkie pozycje podziału
  jednego strumienia TCP, identyfikacja danych, złe sumy/CRC/adresy, 300/310,
  izolacja sesji, liczba cel, jednostki i rejestracja MQTT. Testy integralności
  odrzucają zmianę źródeł, nieujęty moduł, dodatkowy plik i prywatną
  ścieżkę dodaną do indeksu.
- Realny proces Node.js oraz realna MQTT.js działają na symulatorach
  TCP i MQTT wyłącznie po 127.0.0.1. Weryfikujemy transport, publikację
  discovery/state, brak bajtów wysyłanych do gateway, reconnect TCP/MQTT
  i dostępność, sygnały HA offline/rebirth, cztery poprawne adresy i
  niezależne wygaśnięcie jednego BMS przy ruchu drugiego. To nadal nie są
  fizyczne magazyny ani pełny broker.
- CI instaluje lockfile, sprawdza manifest, uruchamia testy, waliduje
  app/build/repository/options oficjalnym obrazem Home Assistant
  Supervisor 2026.12.4, buduje amd64/arm64 i sprawdza start/stop obrazu z
  `/data/options.json` przy wyłączonej sieci. Nie publikuje obrazu ani release.
- Stan bazowy przed wydaniem dokumentacji: 0.1.2-gaszu.1, commit
  [51daf251](https://github.com/gaszu/jk-bms-mqtt-bridge/commit/51daf25140eb6663c56f0635a49cf7f77da137c6),
  [CI zakończone sukcesem](https://github.com/gaszu/jk-bms-mqtt-bridge/actions/runs/52178905192).
  Stan aktualnego commitu sprawdzamy w Actions. Potwierdzono działanie wcześniejszych wersji w jednej rzeczywistej
  instalacji Home Assistant z czterema JK-BMS. Nie oznacza to
  kwalifikacji wszystkich fizycznych BMS, bramek, brokerów, modeli i firmware.
- Następne etapy: dalsze testy na rzeczywistych instalacjach, weryfikacja
  profili i pomiarów, a dopiero później rozszerzenie dekodowania lub dodatkowego
  sprzętu w osobnych modułach. Każdy nowy profil potrzebuje udokumentowanej
  próbki i dowodu tożsamości. Komentarze w źródłach wyjaśniają decyzje
  protokołu, zakresy, skalowanie, granice sesji i zasady MQTT.

## English overview

This independent, non-commercial HAOS app decodes a passive raw RS485/TCP
stream from JK-BMS batteries and exposes each addressed BMS through the
native Home Assistant MQTT integration. No Node-RED, CAN, additional RS485
master, command topics, activation or dashboard. The existing master
(e.g. YamBMS) continues unchanged. The current supported protocol candidate
is a 308-byte JK DATA/SETUP reply with independently addressed CRC-verified
ACK; 300/310-byte variants are counted but not interpreted. 1–16 cells per
BMS; addresses 0–15. See the shared [module map](#moduły-źródłowe),
[configuration table](#konfiguracja), [bilingual field mapping](#telemetria-i-encje-mqtt)
and [installation/migration/rollback plan](#instalacja-i-migracja-haos).
The public repository is the sole source. Add the repository URL to the
HAOS Store and select GASZU – JK-BMS MQTT Bridge, or test a pinned, green
commit as a local HAOS app before retiring either old add-on. MQTT identities remain
isolated by default; optional migration of matching legacy IDs requires
an exclusive publisher. A first live HAOS installation with four JK-BMS devices is operational;
  broad hardware qualification is still pending. CI checks the actual Supervisor schema, loopback process
and dual-architecture container builds; future control requires a separate,
explicitly enabled and validated module. Upstream attribution and the
original noncommercial [license](../LICENSE) are preserved. Only the
explicitly listed independent GASZU components use [MIT](LICENSE-SCOPE.md).
