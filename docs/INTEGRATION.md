# GASZU – JK-BMS RS485 Bridge: natywna integracja Home Assistant (1.2.2)

**Nie jest wymagana do pasywnej pracy dodatku.** Istniejący
HAOS App i MQTT Discovery są nadal źródłami telemetrii. Nowa integracja służy
wyłącznie do konfiguracji oraz diagnostyki z **Ustawienia → Urządzenia i usługi**.

## Licencja / License

Ten niezależny komponent konfiguracji i karta Royal są MIT.
Dekoder/add-on publikujący MQTT pozostaje PolyForm Noncommercial; nie
zmieniamy licencji całego zestawu. [Dokładny zakres](LICENSE-SCOPE.md).
This independent configuration companion and Royal card are MIT; the
underlying Community decoder remains PolyForm Noncommercial. See the same
file-scope document.

## Instalacja i konfiguracja

1. Upewnij się, że GASZU – JK-BMS MQTT Bridge jest zainstalowany w HAOS App
   Store i ma poprawne opcje. Integracja korzysta z istniejącego dodatku,
   także wersji 1.0.0; nie instaluje, nie uruchamia i nie aktualizuje go.
2. Pobierz zweryfikowaną opublikowaną wersję/commit z GitHub. Skopiuj folder
   `custom_components/gaszu_jk_bms_bridge` do folderu konfiguracji Home
   Assistant (`/config/custom_components/gaszu_jk_bms_bridge/`). Nie
   nadpisuj `configuration.yaml` ani innych integracji. To instalacja
   ręczna; wpisanie repozytorium do App Store nie instaluje komponentu,
   a dostępność przez HACS nie jest jeszcze potwierdzona.
3. Po sprawdzeniu plików wykonaj autoryzowany restart **Core HA** wymagany
   do pierwszego wczytania custom component. Nie restartuj YamBMS ani BMS.
4. Ustawienia → Urządzenia i usługi → Dodaj integrację → wybierz
   **GASZU – JK-BMS RS485 Bridge**, następnie istniejący dodatek
   GASZU – JK-BMS MQTT Bridge.
5. Przy tej integracji wybierz **Konfiguruj** (OptionsFlow). Formularz
   odczytuje bieżące opcje dodatku. Dostępne pola:
   - `gateway_ip_port`: adres bramki host:port;
   - `mqttadresse_port`, `mqtt_tls`: adres brokera i TLS;
   - `cell_count`: domyślna liczba cel 1–16, nadal zastępowana przez poprawny SETUP;
   - `offline_seconds`: limit świeżości 10–3600 s;
   - `expected_bms`: 0–16, **oczekiwana liczba diagnostyczna**, 0 oznacza
     brak oczekiwania. Nie steruje liczbą wykrywanych BMS, nie filtruje ramek.
     Mostek autodetekuje zweryfikowane adresy 0–15 (do 16 możliwych adresów)
     z ramek 308 B. Test rzeczywisty z czterema BMS; większe instalacje
     wymagają odrębnej kwalifikacji.
6. Osobny formularz potwierdzenia pozwala zapisać ustawienia i opcjonalnie
   zrestartować **wyłącznie działający dodatek**, nie całe HA. Bez zaznaczenia
   restartu ustawienia obowiązują przy kolejnym uruchomieniu dodatku.
   Zmiana adresu brokera/TLS wymaga potwierdzenia, że użytkownik ufa nowemu
   połączeniu i chce użyć dotychczasowych danych logowania.
   Zmiany odczytywane są ponownie po zapisie; niepotwierdzony zapis/restart
   wymaga sprawdzenia ekranu aplikacji, nie jest automatycznie ponawiany.

## Granice, bezpieczeństwo i urządzenia

Integracja używa istniejącego komunikacyjnego HA Core API Supervisor
(`hassio.AddonManager`, zweryfikowane źródło HA 2026.12.3,
[addon_manager.py](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/hassio/addon_manager.py)).
W HA kontrola konfiguracji należy do administratora. Nie tworzymy dodatkowej
usługi HTTP, logowania, tokena, komend MQTT, połączenia TCP ani sondy
dostępności (bramka obsługuje jednego klienta). Hasła i nazwy użytkowników
pozostają w opcjach dodatku; nie są wyświetlane, logowane, przechowywane w
config entry ani eksportowane do diagnostyki. Zmiana danych logowania nadal
odbywa się bezpośrednio w ustawieniach dodatku. Zachowywane są wszystkie
niewymienione opcje, również MQTT identity i istniejące sekrety.
Porównujemy aktualne pola z odczytem z formularza i odmawiamy nadpisania
równoległej zmiany w tych polach; Supervisor nie oferuje tutaj atomowego
compare-and-swap z innym edytorem. Nie edytuj jednocześnie ustawień na dwóch
ekranach. Po błędzie sprawdź stan opcji przed ponowieniem.

Jeden config entry na dodatek i stabilny bridge ID. Zmiana nazwy w 1.2.1
nie zmienia domeny `gaszu_jk_bms_bridge`, slug ani identyfikatorów MQTT.
Migracja aktualizuje tylko stary, dokładnie wygenerowany tytuł, a własna
nazwa użytkownika pozostaje bez zmian. Nie trzeba usuwać wpisu integracji. Integracja rejestruje
**odrębne urządzenie konfiguracyjne** GASZU (Configuration), z jednym
sensorem oczekiwanej liczby magazynów. Nie rejestruje dodatkowych encji
telemetrii. HA 2026.12.3 posiada pojedynczego właściciela urządzenia w
rejestrze, dlatego nie współdzielimy identyfikatorów/adresów urządzeń
MQTT i nie przejmujemy istniejących BMS. Encje MQTT Discovery, ich
identyfikatory, dashboard i historia pozostają niezależne.
Diagnostyka integracji odczytuje istniejące encje po rejestrze MQTT (działa
także po zmianie entity_id), pokazuje zarejestrowane/świeże BMS, oczekiwanie
oraz statusy MQTT/bramki/HA. Brak danych nie jest zerem mierzonych wielkości.
Źródło: [HA device registry](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/helpers/device_registry.py).

HA OS z Supervisorem: obsługiwany wariant. HA Container/Core: integracja
odmawia konfiguracji; użyj dotychczasowego standalone JSON + MQTT.
Nie ma automatycznego wykrycia zdalnego dodatku, zdalnej administracji
czy sterowania BMS. Usuń samą integrację, jeśli chcesz wrócić do ustawień
App Store; nie odinstalowuj działającego mostka ani MQTT. Jeśli bridge_id
zmieniono poza integracją, wymagana jest świadoma migracja i ponowne
dodanie wyłącznie wpisu konfiguracji; nie zmieniamy MQTT ID automatycznie.

## Dashboard GASZU Royal

Opcjonalny [panel diagnostyki](../dashboard/DESIGN.md) działa wyłącznie na
istniejących encjach MQTT, niezależnie od integracji konfiguracyjnej.
Skopiuj `dashboard/gaszu-process-card-v2.js` i
`dashboard/gaszu-ems-mark.svg` do `/config/www/gaszu-bridge/`.
Dodaj zasób dashboardu typu JavaScript module:
`/local/gaszu-bridge/gaszu-process-card-v2.js`.
Utwórz osobny dashboard z [przykładowego YAML](../dashboard/dashboard-v2.yaml).
Dopasuj `prefix: jkbms_local` do faktycznego bridge_id,
`addresses` do wykrywanych adresów, a `offline_seconds` do opcji
dodatku; nie używaj przykładowego prefiksu w ciemno. Panel v2 przyjmuje listę adresów, domyślnie [1, 2, 3, 4],
nie wykrywa jej automatycznie. Układ graficzny zweryfikowano dla czterech
modułów, domyślnych niezmienionych entity_id (nie legacy_ids ani ręcznie
przemianowanych encji); inne liczby wymagają wizualnego testu i ewentualnego
dopasowania. Natywne encje MQTT nie mają tego ograniczenia układu. To oddzielny panel, nie zastępuje istniejącego dashboardu.

## English summary

The native HAOS companion named GASZU – JK-BMS RS485 Bridge adds
an administrator configuration flow and options
flow for an existing GASZU app. It uses Home Assistant's Supervisor AddonManager
and retains all unedited options and secrets. Explicit save, optional app-only
restart, readback, no network probe or BMS command. A separate configuration
device exposes expected BMS count; existing MQTT telemetry/identities and
history are unchanged. The MQTT-publishing app retains its existing name.
The 1.2.1 title-only migration preserves user-customized titles and stable
entry/device/entity identifiers. Core/Container uses the standalone reader
and MQTT.
The passive app auto-detects verified addresses 0–15 from 308-byte frames.
Four real BMS were verified; larger setups still require qualification.
Expected BMS count 0–16 is diagnostic only (0 = no expectation). The optional
Royal dashboard reads the existing MQTT entities, takes an explicit address
list (default [1, 2, 3, 4]), and its layout was validated for four modules only.
Other counts need visual validation. The native integration was tested against
pinned Core 2026.12.3 with a mocked Supervisor; the 1.2.1 display-name migration has not yet been deployed live.
