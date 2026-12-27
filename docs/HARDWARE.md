# Podłączenie / Hardware installation

GASZU – JK-BMS MQTT Bridge sam nie komunikuje się elektrycznie z BMS. Potrzebuje
pasywnej bramki UART → TCP. Poniżej przykładowa, sprawdzona topologia z jednym
masterem (YamBMS), czterema JK-BMS i urządzeniem Waveshare ESP32-S3-RS485-CAN.
Działa też inna liczba urządzeń, jeżeli przesyłają obsługiwane ramki.

![Schemat pasywnego podsłuchu RS485 i połączenia z Home Assistant](hardware-diagram.svg)

## 1. Magistrala i przewody

**Przed podłączeniem sprawdź dokładny model, rewizję i dokumentację BMS oraz płytki
interfejsowej. Poniższe przypisanie dotyczy JK-PB2A16S20P, złącza RS485-2
w udokumentowanej wersji V14.0. Jest to wersja specyfikacji producenta,
nie potwierdzenie zgodności każdej rewizji sprzętu ani firmware V15/V19.
Nie zakładaj go dla dowolnego RJ45.**

| Pin fizyczny RJ45, RS485-2 | Sygnał JK | Zacisk Waveshare | Kolor T568B |
| --- | --- | --- | --- |
| 1 | B2 | B− | biało-pomarańczowy |
| 2 | A2 | A+ | pomarańczowy |
| 7 | A2 | A+ (alternatywnie zamiast pinu 2) | biało-brązowy |
| 8 | B2 | B− (alternatywnie zamiast pinu 1) | brązowy |
| 3, 6 | GND | nie podłączamy w tym izolowanym module | — |
| 4, 5 | NC | nie podłączamy | — |

Wybierz **jedną skręconą parę**: 1/2 albo 7/8, po zweryfikowaniu pinów
multimetrem/odpowiednim testerem przewodu przy odłączonym sprzęcie. Zaciski
Waveshare opisane A+ i B− odpowiadają A2 i B2 z RS485-2. Nie podłączaj
drugiej pary równolegle. Fizyczne złącze RJ45 BMS nie jest Ethernetem.
Nie podłączaj go do switcha ani portu sieciowego komputera.

YamBMS pozostaje masterem magistrali. Podsłuch dokładamy równolegle, krótkim
odgałęzieniem, nie jako drugi master i nie zamiast istniejącego przewodu.
Nie łącz magistrali RS485-1 z RS485-2 ani CAN. Nie zmieniaj adresów czy nastaw
BMS w celu sprawdzenia mostka. Zachowaj istniejące zakończenia magistrali.
Waveshare ma zworkę rezystora 120 Ω; przy krótkim odgałęzieniu pośrednim
pozostaw ją w stanie bez terminacji. Terminację stosuj wyłącznie na właściwych
końcach magistrali, zgodnie z jej topologią.

## 2. Zasilanie i kierunek transmisji

Waveshare zasil niezależnym napięciem DC 7–36 V na zaciskach POWER albo 5 V
przez USB-C, zgodnie z dokumentacją producenta. **Nie podłączaj do baterii
48 V.** Nie mostkuj przewodu GND JK z minusem zasilania Waveshare. Zachowaj
izolację galwaniczną; złącze RS485 tego modułu ma tylko A+ i B−.

Producent dokumentuje GPIO18 (odbiór), GPIO17 (nadawanie) i GPIO21
(sterowanie kierunkiem RS485). W snifferze programowo skonfigurowano wyłącznie
GPIO18 jako RX, a GPIO21 ustawiono na LOW po uruchomieniu ESPHome. GPIO17
nie jest skonfigurowany jako TX i nie używamy automatycznego sterowania
kierunkiem. To zapobiega nadawaniu podczas normalnego działania tego
firmware. Sam zapis YAML **nie jest dowodem sprzętowego fail-safe w trakcie
resetu i rozruchu**. Przed podłączeniem do czynnej magistrali sprawdź na
stanowisku testowym, czy nadajnik pozostaje nieaktywny również przy
odłączeniu zasilania, restarcie i aktualizacji urządzenia. Jeśli nie, nie
podłączaj go do produkcyjnej magistrali.

## 3. ESPHome — przykładowy fragment rzeczywistej konfiguracji

Poniższy fragment przedstawia ustawienia działającej bramki. Usunięto prywatne
dane i elementy niezwiązane z odbiorem. Wymaga ESPHome z natywnym komponentem
`uart_tcp` (2026.10 lub nowsze); fragment po redakcji nie był osobno kompilowany.
Przed wgraniem zweryfikuj całą konfigurację i własną płytkę; zachowaj istniejące
ustawienia sieci, API i OTA.

```yaml
esphome:
  name: jkbms-rs485-sniffer
  on_boot:
    priority: 700
    then:
      - output.turn_off: rs485_de

esp32:
  board: esp32-s3-devkitc-1
  framework:
    type: esp-idf

logger:
  baud_rate: 0

output:
  - platform: gpio
    pin: GPIO21
    id: rs485_de

uart:
  id: uart_rs485_listen
  rx_pin: GPIO18
  baud_rate: 115200
  data_bits: 8
  parity: NONE
  stop_bits: 1
  rx_buffer_size: 4096

uart_tcp:
  - id: uart_tcp_rs485
    uart_id: uart_rs485_listen
    role: server
    port: 502
```

Nie dodawaj `tx_pin` ani `flow_control_pin`. Nie instaluj aktywnych przykładów
Modbus ani dodatkowego mastera. To surowy TCP, nie Modbus TCP, mimo portu 502.
Natywny komponent obsługuje jednego klienta TCP jednocześnie; poprzedni
monitoring trzeba odłączyć przed próbą nowego. Bez klienta odbierane bajty
są pomijane, nie powstaje archiwum ramek.

Połączenie surowego TCP nie ma uwierzytelnienia ani szyfrowania. Ogranicz jego
dostęp do zaufanej sieci lokalnej (izolowana sieć/VLAN lub reguły firewalla
dopuszczające wyłącznie HA); nie przekierowuj portu na Internet. Opcjonalne
filtrowanie adresów `allowed_ips` nie zapewnia uwierzytelniania. Ustaw lokalne
Wi-Fi przez własne sekrety ESPHome; nie umieszczaj ich w repozytorium.

## 4. Połączenie z mostkiem i kontrola

- Zainstaluj [nasz mostek w HAOS](HAOS.md), pozostaw dotychczasowe sterowanie
  YamBMS. W `gateway_ip_port` wpisz adres własnej bramki i port 502.
- Wpisz dane własnego brokera MQTT w opcjach HA, nie w Git. Użyj unikalnego
  `bridge_id`, a w pierwszej próbie pozostaw `legacy_ids: false`; upewnij się,
  że nie pracuje drugi publisher.
- Sprawdź log, stan połączenia MQTT i TCP, licznik poprawnych DATA, niezależne
  świeże pomiary adresów BMS oraz stan mastera. Brak danych nie jest zerem.
- Jeżeli nie odbierasz ramek, sprawdź właściwe RS485-2, A/B, istniejącą
  aktywność mastera, parametry UART i brak drugiego klienta. Nie dodawaj
  aktywnych zapytań. Wersja 1.0.0 dekoduje 308 B z niezależnym ACK/adresem;
  300/310 B są liczone, ale nieinterpretowane. [Pełna specyfikacja](TECHNICAL.md).

## English overview

The bridge needs a passive, isolated RS485-to-raw-TCP receiver. The example
uses Waveshare ESP32-S3-RS485-CAN, with YamBMS remaining the existing master.
For the documented JK-PB2A16S20P V14.0 RS485-2 interface only, physical RJ45 pin
1 (B2) connects to B− and pin 2 (A2) to A+; verify your exact board/revision
and use one twisted pair, never Ethernet. Avoid adding termination to an
intermediate tap. Supply the Waveshare board independently: 7–36 V DC or
5 V USB-C, never a 48 V battery. Do not join the isolated bus to power ground.
The YAML above has RX GPIO18, DE/RE GPIO21 driven low on boot, no TX or automatic
direction control. Bench-verify reset behavior before connecting to a live bus.
Native ESPHome UART TCP is unencrypted, unauthenticated, single-client, raw
serial data (not Modbus TCP), and intended for a trusted network only.
Configure the HA app, verify MQTT Discovery and independently fresh BMS data.
No control or active polling is supported.

## Źródła / Primary references

- [Waveshare ESP32-S3-RS485-CAN: złącza, GPIO, zasilanie i terminacja](https://docs.waveshare.com/ESP32-S3-RS485-CAN)
- [Waveshare schemat elektryczny](https://files.waveshare.com/wiki/ESP32-S3-RS485-CAN/ESP32-S3-RS485-CAN-Schematic.pdf)
- [JK-BMS, JK-PB2A16S20P: rozdziały 8/9, przypisanie pinów](https://www.jkbms.com/product/jk-pb2a16s20p-jk-pb2a16s-20p/)
- [ESPHome UART TCP: serwer i ograniczenia bezpieczeństwa](https://esphome.io/components/uart_tcp/)
