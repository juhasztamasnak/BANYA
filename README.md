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

## Sprint 2 – Supabase, fiókok és közös nyaralások (v0.2.0)

- E-mailes regisztráció és bejelentkezés, megjelenített név.
- Felhőben tárolt utak; nincs automatikus mintaút és nincs automatikus helyi adatimport.
- Szervezőként módosíthatod, lezárhatod és újranyithatod a saját utat.
- A szervező hét napig érvényes, lecserélhető meghívókódot oszthat meg; a belépett tagok látják a nyaralást és a résztvevők nevét.
- A jogosultságokat adatbázisoldali, hitelesített RPC-k ellenőrzik. A privát táblák nem érhetők el közvetlenül a kliensből.
- Frissítés 15 másodpercenként aktív lapon, ablakfókusznál és kézzel; nem Realtime push.
- A Sprint 1 helyi adatai megmaradnak a böngészőben, de nem jelennek meg a felhős nézetben.

### Egyszeri Supabase beállítás

1. A Supabase Dashboardon hozz létre egy **külön BANYA projektet**, ne a GymTime adatbázisát használd.
2. SQL Editor → New query: illeszd be a teljes `supabase/sprint2.sql` fájlt és futtasd. Ne adj hozzá demo adatokat.
3. A projekt URL-jét (https://...supabase.co) és a **publishable** (sb_publishable_...) kulcsot írd be a `cloud-config.js` fájlba. SOHA ne használj secret, service_role kulcsot vagy adatbázisjelszót.
4. Authentication → URL Configuration: a Site URL legyen a helyi alkalmazás címe (alapból http://127.0.0.1:8780/). Ha az indító másik szabad portot választ, add hozzá annak pontos URL-jét is a Redirect URLs listához. Az e-mailes regisztráció legyen engedélyezve.
5. Indítsd a `start.cmd` fájlt, regisztrálj, erősítsd meg az e-mail-címet, majd jelentkezz be. A visszaigazoló link után kézzel kell bejelentkezni. A munkamenet az adott böngészőlapon marad meg.
6. Sprint 3-ban adjuk hozzá a végleges HTTPS PWA címet és a mobilos telepítést.

### Ellenőrzés két fiókkal

1. A fiók: hozz létre egy utat, másold ki a meghívókódot.
2. B fiók külön böngészőben/inkognitóban: nem láthatja A útját csatlakozás előtt. A hibás kód elutasításra kerül. Érvényes kóddal csatlakozz, majd ellenőrizd a taglistát.
3. B csak résztvevő: a szerkesztés, lezárás és új kód kiadása nem engedélyezett. A tulajdonosnak a módosítások után a másik fiókban legfeljebb 15 másodperc alatt (aktív lap) meg kell jelenniük; használható a Frissítés gomb is.
4. A fiók: új kód kiadása, az előző kód érvénytelen; meglévő tagság megmarad. Kijelentkezéskor a nézet nem tartalmazhat utazási adatokat.
5. Harmadik, nem csatlakozott fiók ne láthassa az utat. A jogosultságok teljes éles ellenőrzése csak a saját Supabase projekt beállítása után lehetséges.

## Sprint 2.1 - Nyaralás létrehozása dátumok nélkül (v0.2.1)

- Új nyaralásnál csak a név kötelező, az úti cél opcionális. A kezdő- és végdátum mezői nem jelennek meg.
- A nyaralás időpontja egyeztetés alatt marad; a szervező a Szerkesztés menüben később megadhatja vagy törölheti a dátumokat.
- A meglévő utak dátumai változatlanok. Nem szükséges új Supabase SQL-t futtatni.
- Az időpont- és időtartam-szavazás későbbi sprintben készül el.

## Helyi indítás Windows alatt

A Windows beépített PowerShell környezetében fut; nincs szükség Node.js vagy npm telepítésére.

Kattints duplán a `start.cmd` fájlra. A szerver megkeresi a szabad portot 8780-tól, megnyitja a böngészőt és kiírja a pontos URL-t. A 8780 elkülöníti a BANYA-t a GymTime alapértelmezett 8080-as címétől és annak böngészőcache-étől. Hagyd nyitva a terminált, amíg használod. Leállítás: Ctrl+C.

Fejlesztőknek alternatív indítás: `node server.js` (Node.js 20 vagy újabb szükséges). Ekkor kézzel nyisd meg a kiírt URL-t.

Automatizált fejlesztői tesztelés: `node --test` (Node.js szükséges).

**Fontos:** a felhőadatok fiókhoz kötöttek. A Sprint 1 böngészőben tárolt adatai nincsenek migrálva. Éles mobiltelepítés és offline service worker még nincs; a PWA manifest és ikonok előkészítésként szerepelnek.

## Technológiai mérföldkövek

HTML, CSS és moduláris JavaScript, beépített Windows PowerShell helyi szerver (alternatívaként Node.js). A GymTime bevált megközelítéséhez igazodó szabad port, Supabase PostgreSQL/Auth/Realtime integráció, HTTPS-es PWA publikálás, Android/iOS telepítési útmutató legkésőbb a Sprint 3 technológiai mérföldkövében. A helyi prototípus adatait nem szinkronizáljuk automatikusan.

## Fejlesztési munkafolyamat

Külön sprintág, tesztelés, felhasználói elfogadás (`/accepted`), majd main integráció. A GitHub-tároló bekötése szükséges.
