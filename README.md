# BANYA

**Barátok Automatizált Nyaralásasszisztense** – a közös nyaralások tervezéséhez.

## Sprint 1 – Alapok (v0.1.0)

- Saját arculat, magyar nyelvű, mobilbarát felület.
- Áttekintés és nyaralások navigáció.
- Új nyaralás létrehozása: kötelező név, opcionális úti cél és dátumok.
- Aktív, korábbi és összes út szűrése.
- Út adatlapja, szerkesztés, lezárás és újranyitás.
- Helyi mentés (localStorage); három mintaút az első megnyitáskor.
- A szállás, időpontok, költségek, programok, étkezések és bevásárlás előnézete; ezek még nem működő modulok.

## Helyi indítás Windows alatt

A Windows beépített PowerShell környezetében fut; nincs szükség Node.js vagy npm telepítésére.

Kattints duplán a `start.cmd` fájlra. A szerver megkeresi a szabad portot 8780-tól, megnyitja a böngészőt és kiírja a pontos URL-t. A 8780 elkülöníti a BANYA-t a GymTime alapértelmezett 8080-as címétől és annak böngészőcache-étől. Hagyd nyitva a terminált, amíg használod. Leállítás: Ctrl+C.

Fejlesztőknek alternatív indítás: `node server.js` (Node.js 20 vagy újabb szükséges). Ekkor kézzel nyisd meg a kiírt URL-t.

Automatizált fejlesztői tesztelés: `node --test` (Node.js szükséges).

**Fontos:** a helyi adatok böngészőhöz és URL-hez/porthoz kötődnek. Másik porton, eszközön vagy böngészőben nem ugyanaz az adat jelenik meg. A Sprint 1-ben még nincs fiók, megosztás, felhőszinkron, éles mobiltelepítés vagy offline service worker. A PWA manifest és ikonok előkészítésként szerepelnek.

## Technológiai mérföldkövek

HTML, CSS és moduláris JavaScript, beépített Windows PowerShell helyi szerver (alternatívaként Node.js). A GymTime bevált megközelítéséhez igazodó szabad port, Supabase PostgreSQL/Auth/Realtime integráció, HTTPS-es PWA publikálás, Android/iOS telepítési útmutató legkésőbb a Sprint 3 technológiai mérföldkövében. A helyi prototípus adatait nem szinkronizáljuk automatikusan.

## Fejlesztési munkafolyamat

Külön sprintág, tesztelés, felhasználói elfogadás (`/accepted`), majd main integráció. A GitHub-tároló bekötése szükséges.
