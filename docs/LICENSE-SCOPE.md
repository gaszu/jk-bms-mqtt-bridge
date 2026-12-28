# Licencje / License boundaries

**MIT dotyczy tylko wskazanych niezależnych części GASZU. Pozostały mostek
Community, zwłaszcza dekoder protokołu, nadal ma licencję PolyForm
Noncommercial 1.0.0.**

## Niezależne części GASZU — MIT

- `custom_components/gaszu_jk_bms_bridge/`: własna natywna integracja
  konfiguracji Home Assistant, formularze i walidacja, urządzenie
  konfiguracyjne, diagnostyka, tłumaczenia; [MIT](../custom_components/gaszu_jk_bms_bridge/LICENSE).
- `dashboard/`: własna karta GASZU Royal, przykładowy dashboard, jego opis oraz
  autorskie godło; [MIT](../dashboard/LICENSE).
- `artwork/`: autorskie pliki SVG godła i wordmarku; [MIT](../artwork/LICENSE).
  Ich zatwierdzone eksporty `icon.png` i `logo.png` także MIT, oznaczone
  towarzyszącymi plikami `.license`.
- `docs/brand/`: wspólny własny standard Royal i tokeny CSS; [MIT](brand/LICENSE).
- Wyłącznie własne testy `test/ha/test_model.py`, `test/ha/test_ha_api.py`
  `test/dashboard.test.cjs` i nowy `test/license-scope.test.cjs` oraz ten
  dokument i manifest zakresu: [MIT](../LICENSES/MIT.txt).
- Jedynie w tej eksperymentalnej gałęzi: [offline Modbus prototype](../experiments/official-modbus/README.md), własna implementacja standardowego odczytu bez powiązania z runtime.

Dokładny, maszynowo czytelny wykaz **konkretnych plików** znajduje się
w [license-scope.json](../license-scope.json). Nie ma domyślnej licencji MIT
dla przyszłych plików ani całego katalogu nadrzędnego. Nowy plik trzeba
najpierw sprawdzić pod kątem pochodzenia i jawnie dodać do wykazu.
MIT zezwala na użycie niezależnego kodu GASZU na warunkach własnego tekstu
licencji, w tym zachowania informacji o prawach autorskich. Nie przyznaje
praw do znaków towarowych, cudzych utworów ani nie oznacza patronatu GASZU.

## Pozostałe źródła Community — PolyForm Noncommercial 1.0.0

Oryginalny [LICENSE](../LICENSE) upstream i [NOTICE](../NOTICE.md)
pozostają obowiązujące. Zachowano oryginalny przegląd licencyjny
[LICENSING.md](../LICENSING.md) oraz [PREMIUM_LICENSE.md](../PREMIUM_LICENSE.md)
i [COMMERCIAL_LICENSE.md](../COMMERCIAL_LICENSE.md) jako notices upstream.
Te dwa ostatnie nie oznaczają obecności kodu Premium w tym repozytorium.

Pod PolyForm pozostaje cały `src/` i runtime Node/add-on, w tym parser,
checksum/ACK, mapowanie pól, publikacja MQTT i kompatybilność historycznych
identyfikatorów; też mieszana dokumentacja techniczna, protokołowe testy,
konfiguracja i narzędzia wydania, chyba że konkretny plik zostanie później
jednoznacznie wykazany jako niezależny. Nie usunięto używanego mechanizmu
ani istniejącej opcji `legacy_ids`, ponieważ nie ma podstawy do uznania
jej za niepotrzebną wszystkim użytkownikom. Nie kopiujemy Premium, aktywacji,
starego Node-RED graph ani jego dashboardów.

Niezależna karta i integracja mają własne licencje, ale używają udokumentowanego
interfejsu MQTT/Supervisora. **MIT tych plików nie zmienia licencji
zależnego dekodera ani nie przyznaje komercyjnego prawa do całego zestawu.**
Użycie całości stosuje warunki wszystkich właściwych licencji. Aby cały
mechanizm mógł mieć inną licencję, potrzebne byłoby udokumentowane uprawnienie
od odpowiednich twórców albo rzeczywiście niezależna implementacja z
dozwolonych źródeł (np. oficjalna specyfikacja i własne, legalnie pozyskane
ramki). Samo przepisanie kodu na podstawie istniejącego kodu upstream
nie jest dowodem niezależności. Zależności npm/HA nadal mają ich własne
licencje i informacje o autorstwie. Obraz wykonawczy Node zawiera tylko
Community runtime i jego zależności; zachowuje notices i informację o
zakresie repozytorium, ale nie pakuje niezależnej integracji/karty.

## Audyt pochodzenia / Provenance audit

Zakres aktualnego rozdzielenia ustalono z historii Git bieżącej wersji
v1.2.1 (97549e900a3b573f41817fcd04d381688af37197), porównania drzewa
referencyjnego legacy forka
[f6214023](https://github.com/gaszu/jkbms-rs485-addon/commit/f6214023c96432ecdbb22f24d72671a8aa71d858)
i przeglądu implementacji:

| Grupa | Pierwsze zapisanie w repo / dowód |
| --- | --- |
| Native HA, Royal card, standard Royal | [9d09250](https://github.com/gaszu/jk-bms-mqtt-bridge/commit/9d09250c7ecf0965d2962c16e1b06554ed187812), napisane dla własnej integracji i nowej karty; interfejs MQTT to kontrakt danych, nie kopia parsera. |
| Oryginalna marka GASZU i eksporty | [4b9cf7a](https://github.com/gaszu/jk-bms-mqtt-bridge/commit/4b9cf7afba724ae5b57c43eb6699570fc390df72), autorskie SVG/PNG utworzone dla projektu. |
| Własny test karty | [0a5fcd3](https://github.com/gaszu/jk-bms-mqtt-bridge/commit/0a5fcd3cf367c62baae50a7a714ea19c9d010751). |
| Parser, zasady walidacji, mapowanie/compatibility | [9cb0694](https://github.com/gaszu/jk-bms-mqtt-bridge/commit/9cb069442593e72fe23cae601f2c241ebb64c8f3), dokumentowana referencja upstream w NOTICE; zachowujemy PolyForm. |

24 dotychczasowe kandydaty niezależnych plików (native, dashboard, artwork,
marka, testy i dwa główne PNG) porównano po Git blob SHA ze 159 plikami
drzewa referencyjnego. Nie było wspólnych identycznych blobów; ta kontrola
jest pomocnicza, sama nie dowodzi niezależności. Istotna jest udokumentowana
historia tworzenia i przegląd zawartości. Mieszane/niepewne materiały
zachowują dotychczasową licencję; nie rościmy praw do protokołu JK-BMS
lub cudzej pracy. To opis zakresu licencji przyjętego przez projekt,
nie zewnętrzna opinia prawna.

## Plan niezależnego dekodera / Independent protocol implementation roadmap

1. **Specyfikacja i dowody:** pozyskać od producenta dozwoloną specyfikację
   RS485-2 dla konkretnych modeli/rewizji i firmware (ramki, granice,
   kierunki, identyfikacja adresu, długości, sumy kontrolne wraz z zakresem
   i endian, CRC ACK, typy/offsety/scaling i jednostki). Aktualna
   [dokumentacja sprzętu](HARDWARE.md) potwierdza złącze i parametry
   instalacji, ale nie jest niezależnym pełnym opisem danych 308 B.
2. **Próbki:** upoważnione, pasywne przechwyty z własnych urządzeń, bez
   wysyłania komend ani zakłócania YamBMS. Powiązać każdą próbkę z modelem,
   wersją sprzętu i firmware, niezależnym adresem i równoczesnymi odczytami
   napięcia/prądu/SoC/temperatur/cel. Zebrać DATA, SETUP, ACK, przypadki
   fragmentacji, wielu adresów, nieprawidłowej sumy i 300/310/308 B.
   Nie zapisywać publicznie numerów seryjnych, adresów sieci, sekretów ani
   prywatnych ramek; przed udostępnieniem uzyskać zgodę i anonimizować.
   W repo obecnie są syntetyczne testy referencyjnego dekodera, nie zestaw
   niezależnie pozyskanych i zwalidowanych próbek. Nie oznaczamy ich jako
   niezależnego źródła protokołu.
3. **Implementacja:** autor nowej warstwy korzysta z dozwolonej specyfikacji
   i własnych udokumentowanych danych, nie z kodu/diagramów/uporządkowania
   chronionej ekspresji upstream. Zapisujemy źródła i decyzje per pole,
   niezależne wektory testowe i historię implementacji; zachowujemy
   read-only, kontrolę integralności i jednoznacznego adresu. Brak dowodu
   oznacza pominięcie pola/formatu, a nie odgadywanie.
4. **Sprawdzenie:** porównanie wyniku z równoczesnymi pomiarami własnych
   BMS, regresja MQTT/HA (bez niejawnej zmiany ID) i recenzja pochodzenia/
   zgodności licencyjnej przed jakąkolwiek zmianą licencji. Dopóki brakuje
   tych dowodów albo zgody posiadacza praw, nowego pełnego MIT nie
   proklamujemy. Wersje/historyczne źródła PolyForm nadal zachowują notices.

This roadmap identifies missing authoritative wire-format material and
independently authorized captures; it is not a claim that a clean-room
replacement already exists. The existing derived decoder remains PolyForm
until an independent implementation and provenance/compliance review are
complete, or permission to relicense is obtained.

## English summary

The specifically enumerated original GASZU configuration companion, Royal
dashboard, branding and independent tests are MIT licensed. The root
LICENSE, licensing notices and upstream attribution are retained unchanged
in scope. All remaining Community source, including the complete Node
runtime, frame decoder, protocol mapping and legacy MQTT compatibility,
stays under PolyForm Noncommercial 1.0.0. The independent MIT parts do not
relicense the combined system or grant commercial rights to PolyForm source.
Third-party dependencies retain their respective licenses. See the exact
[scope manifest](../license-scope.json), [MIT text](../LICENSES/MIT.txt) and
[upstream license](../LICENSE).

Primary texts: [OSI MIT](https://opensource.org/license/mit) ·
[PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0).

### Direct ESP32 research branch

The [experimental firmware](../experiments/direct-esp32/README.md) is not
a replacement or license migration for the current add-on. Only explicitly
listed original ESPHome adapter/freshness files are MIT. The wire profile
is derived from primary factual specifications and a privately retained
authorized sample; author previously saw upstream, so this is not a
clean-room claim. Its remaining provenance is under review and not MIT.
No raw capture or actual private measurements are committed. The source
archive and tests contain synthetic data only. Production remains supported
until verified field equivalence, approved deployment and explicit migration.
