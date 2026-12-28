# Zatwierdzony standard GASZU
Panel w HA pokazuje **schemat procesu jako żywy interfejs**, nie statyczny zrzut. Zachować logo GASZU (ciemna zieleń i złoty wieniec), górny status i konkretną przyczynę, YamBMS master, cztery węzły BMS na wspólnej RS485-2 z SoC/napięciem/prądem/wiekiem danych, osobną pasywną bramkę, mostek, broker MQTT i HA. Linie kierunku tylko odbiór z magistrali; brak przycisków sterowania. Układ 5 węzłów poziomo desktop, master i 2x2 magazyny na telefonie; reaguje na szerokość kontenera. Brak danych nie jest zerem. Nieaktualne dane >=15 s ostrzeżenie, >=90 s błąd; wiek z czasu ostatniej ramki, nie zegara odświeżenia strony. Szczegóły przy problemie; bez zmian YamBMS i BMS. Lokalne pliki HA i osobny dashboard, bez zależności zewnętrznych. Klient HA nie jest częścią kontrolera.

Style v2 (same as approved EMS): background #091210, diagram #0e241c, node #194b38, central gateway and bridge #196347, status #1e5435, 53 px universal GASZU mark, green #b0f2c8, gold #e7dfc7. Same topology and runtime.

## GASZU Royal — wspólny standard wszystkich projektów
Logo GASZU, szmaragdowa zieleń/czerń/złoto, spójna hierarchia typografii i statusów oraz żywe diagramy procesowe. Mobilnie równie czytelne jak na komputerze. Dokładne tokeny EMS: background #091210; surface #0e241c; node #194b38; highlighted node #196347; border #337b5e; text #e0fff3; muted #a6c4be; gold #e7dfc7; numeric reading #b5ed9c; confirmed flow #93e5ad; unconfirmed #739d87; logo gradient #206a5a → #12453e. Problemy mają niezależne kolory ostrzeżeń/błędów, bez fałszywych zer i bez pogorszenia kontrastu. V2 używa tych tokenów, a runtime, topologia i dane pozostają bez zmian. Rollback: zasób v1.js.

Aktualny standard GASZU Royal v1.1 w docs/brand/GASZU-Royal.md.

Nazwa widoku mostka: JK-BMS RS485 Bridge; MQTT oznacza transport danych do HA, nie nazwę fizycznego interfejsu.
