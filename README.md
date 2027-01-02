# BANYA

Az út Áttekintés lapján a Saját nézet automatikusan vált. Indulás előtt a tervezés, az érkezéstől a hazautazás napjának végéig az utazás, utána az elszámolás és a képek kapnak elsőbbséget. Dátum nélkül tervezést, csak kezdődátummal az indulástól utazást mutat. A szervező által lezárt út alapból lezárt nézetben nyílik. A kézi választást az adott böngésző fiókonként és utanként menti. Az Automatikus opció törli a felülbírálást. A jogosultságok és a közös állapot változatlanok.

[Terv](ROADMAP.md) · [Változások](CHANGELOG.md) · [Felépítés](docs/architecture.md) · [Tesztek](docs/testing.md) · [Kiadás](docs/release.md)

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
6. A Sprint 3 HTTPS címét a következő publikálási útmutató szerint engedélyezd.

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

## Sprint 3 - Mobilos PWA és GitHub Pages (v0.3.0)

- Telepíthető alkalmazás Androidon, iOS-en és támogatott asztali böngészőkben.
- A service worker a publikált alkalmazás nyilvános fájljait tárolja; a Supabase kéréseket, válaszokat és felhasználói adatokat nem gyorsítótárazza. Internet kell a nyaralások megnyitásához és mentéséhez.
- Verziójelzés, telepítési útmutató, internetkapcsolati állapot és új verzió esetén frissítési gomb.
- Helyi fejlesztéskor a service worker nem gyorsítótáraz, így a legfrissebb fájlokat tölti be.
- A már működő Sprint 2 Supabase adatbázis változatlan; új SQL nem szükséges.

### GitHub Pages egyszeri beállítása

1. A BANYA GitHub-repóban Settings → Pages → Build and deployment → Source: Deploy from a branch.
2. Teszteléskor válaszd a `sprint-3-mobile-pwa` ágat, mappának `/(root)`-ot, majd Save. Elfogadás és main-be integrálás után állítsd vissza a publikálási ágat `main`-re.
3. Várd meg a sikeres Pages deploymentet. Az alkalmazás címe: https://juhasztamasnak.github.io/BANYA/
4. Supabase → Authentication → URL Configuration: a Site URL legyen `https://juhasztamasnak.github.io/BANYA/`. Ugyanezt add a Redirect URLs listához, a meglévő helyi címeket (pl. `http://127.0.0.1:8780/`) hagyd meg, hogy a PC-s regisztráció is működjön.
5. Nyisd meg az HTTPS címet, jelentkezz be meglévő fiókoddal. Teszteld a másik fiókkal a meghívót és a szinkronizálást.

### Android telepítés

1. Nyisd meg a fenti HTTPS címet Chrome-ban.
2. Válaszd az alkalmazás alján az **Alkalmazás telepítése** gombot, vagy a Chrome ⋮ menüjében az Alkalmazás telepítése / Hozzáadás a kezdőképernyőhöz lehetőséget.
3. Erősítsd meg; indítsd a BANYA-t az ikonjáról és jelentkezz be.

### iOS (iPhone/iPad) telepítés

1. Nyisd meg az HTTPS címet Safari-ban.
2. Megosztás → Hozzáadás a főképernyőhöz → Hozzáadás. Ha megjelenik a webalkalmazásként való megnyitás opció, legyen bekapcsolva.
3. Indítsd a BANYA-t az ikonjáról és jelentkezz be; a Safari és a telepített alkalmazás munkamenete eltérhet.

### Frissítés és mobilos ellenőrzés

- Új kiadásnál zárd be és nyisd meg újra a telepített alkalmazást, vagy válaszd a megjelenő **Frissítés most** gombot. A frissítés ellenőrzése aktív használatkor is megtörténik. A mobil böngészőnek időbe telhet az új verzió észlelése.
- Az ikon újratelepítése általában nem szükséges. A verzió az oldal alján látható.
- Alapértelmezésben a munkamenet sessionStorage-ban van. A v0.5.5-től a „Maradjak bejelentkezve” opció ugyanazon a webcímen tartósan megőrzi a munkamenetet (localStorage); nem ment jelszót. Kijelentkezés törli a tárolt munkamenetet. Csak saját, megbízható eszközön használd.
- PC-n hozz létre dátum nélküli utat, telefonon jelentkezz be ugyanazzal a fiókkal, ellenőrizd az utat, majd szerkeszd a dátumokat mobilról. A másik eszköz aktív lapján legfeljebb 15 másodperces lekérdezési idő után vagy a Frissítés gombbal jelennek meg a módosítások.
- Repülő üzemmódban a korábban betöltött publikált alkalmazás kerete megnyitható, de felhőművelet nem menthető offline. A helyi szerver nem publikus mobilos cím.
- Fejlesztőknek: minden publikált alkalmazásváltozáskor növeld a `sw.js` VERSION értékét, a `package.json` verzióját és az oldal láblécében a verziót, hogy a régi gyorsítótár ne akadályozza a frissítést. A cache a BANYA saját URL-scope-jára korlátozódik.

## Sprint 4 - Időpont- és időtartam-szavazás (v0.4.0)

- Bárki javasolhat érkezési és hazautazási dátumot, és javaslatonként szavazhat: Megfelel / Megoldható / Nem felel meg.
- Az eredmények résztvevőnként és összesítve jelennek meg. A legnépszerűbb javaslat a legtöbb „Megfelel”, majd a legtöbb „Megoldható”, végül a legkevesebb „Nem felel meg” alapján kerül kiemelésre; holtversenyben több javaslat is kiemelhető.
- Minden tag egy módosítható időtartam-szavazatot adhat le (1–60 nap, az érkezési és hazautazási napot is beleértve).
- Bármely résztvevő véglegesíthet egy időpontjavaslatot, amely átkerül az út adatlapjára, és lezárja a szavazást. Ekkor a tagok visszaigazolhatják a részvételüket, vagy jelezhetik, hogy nem vesznek részt.
- A szervező újranyithatja az egyeztetést (a javaslatok és szavazatok megmaradnak, a végleges dátum és visszaigazolások törlődnek). A véglegesített dátum kézi módosítása szintén érvényteleníti a döntést és a visszaigazolásokat.
- Lezárt nyaralásoknál csak megtekintés engedélyezett. Az adatok Supabase-ben tárolódnak, a meglévő utak megmaradnak.

### Egyszeri adatbázis-frissítés

A már használt BANYA Supabase projekt SQL Editor felületén futtasd le a teljes `supabase/sprint4.sql` fájlt. Ez kiegészítő migráció, nem törli a korábbi utakat vagy tagságokat. A Sprint 2 SQL újrafuttatása nem szükséges.

### Tesztelés

1. A Sprint 4 ágon indítsd a `start.cmd` fájlt; mobilteszthez ideiglenesen válaszd a `sprint-4-date-voting` ágat a GitHub Pages beállításában.
2. Két fiókkal ugyanabban az aktív nyaralásban hozzatok létre két javaslatot, szavazzatok különböző értékekkel, és adjatok meg eltérő időtartamot. Ellenőrizzétek a szinkronizálást (aktív lapon 15 másodperc, vagy Frissítés).
3. A nem szervező tag véglegesítsen egy időpontot; ellenőrizzétek a nyaralás dátumát és a lezárt szavazást. Mindketten igazoljátok vissza a részvételt.
4. A szervező nyissa újra az egyeztetést; a javaslatok és szavazatok megmaradnak, a visszaigazolások eltűnnek. A nem csatlakozott fiók nem férhet hozzá az adatokhoz.

## Sprint 5 – Szállásjavaslatok és szavazás (v0.5.0)

- Bármely résztvevő javasolhat szállást: név, helyszín, weboldal, teljes ár és pénznem, férőhely, hálószobák, opcionális HTTPS-képlink és megjegyzés.
- A módosítható Tetszik / Elfogadható / Nem tetszik szavazatok és az összehasonlító táblázat minden tag számára láthatók. Kiemelés: legtöbb pozitív, majd elfogadható, végül legkevesebb negatív szavazat.
- Ár/fő, ár/éj és ár/fő/éj becslés a tagok (kivéve a végleges időpontot elutasítókat) és az érkezés/hazautazás közötti éjszakák alapján. Nincs devizaátváltás. Hiányzó dátumnál az éjszakánkénti ár nem jelenik meg.
- Bárki véglegesíthet szállást, és frissítheti annak foglalási állapotát, felelősét, fizetési határidejét. A szervező újranyithatja az egyeztetést: a javaslatok és szavazatok megmaradnak, a foglalási adatok törlődnek.
- A képek külső HTTPS-linkről töltődnek be, nincs képfeltöltés vagy automatikus Booking/Airbnb keresés. Lezárt utakon minden csak olvasható.

### Egyszeri adatbázis-frissítés

A meglévő BANYA Supabase projekt SQL Editor felületén futtasd le a teljes `supabase/sprint5.sql` fájlt. A Sprint 2 és 4 SQL újrafuttatása nem szükséges, a korábbi adatok megmaradnak.

### Tesztelés

1. Válts a `sprint-5-accommodation` ágra, indítsd a `start.cmd` fájlt. Mobilon a Pages ideiglenesen ugyanezt az ágat publikálhatja.
2. Két fiókkal adjatok hozzá két szállást, szavazzatok, ellenőrizzétek az árakat és a szavazatok szinkronizálását.
3. A nem szervező tag véglegesítsen egy szállást; ellenőrizzétek a lezárt szavazást és a foglaláskövetést.
4. A szervező nyissa újra az egyeztetést. A javaslatok és szavazatok maradjanak meg, a foglalási adatok törlődjenek. A nem csatlakozott fiók nem férhet hozzá.


## Sprint 5.1 – Szállásszerkesztés és kép előnézete (v0.5.1)

- Aktív, még nem véglegesített szállásjavaslatot minden résztvevő szerkeszthet. A korábbi szavazatok megmaradnak; véglegesítés után a szervezőnek előbb újra kell nyitnia a szavazást.
- A szállás képéhez közvetlen, HTTPS képlink adható meg. A fotó helyi menüjében válaszd a kép címének másolását, majd illeszd be a Kép linkje mezőbe. A Kép előnézete gombbal ellenőrizhető; a kép mentés után a kártyán jelenik meg. A külső webhely megakadályozhatja a kép betöltését; fájlfeltöltés még nincs.
- A meglévő Supabase projekt SQL Editorában futtasd le egyszer a `supabase/sprint5.1.sql` fájlt. Az előző migrációkat nem kell megismételni.


## Sprint 5.3 – Több szálláskép (v0.5.3)

- Szállásjavaslatonként legfeljebb hat közvetlen HTTPS-képhivatkozás adható meg, külön sorokban. Az előnézetben és a kártyán minden kép látszik, az eredeti képarány megmarad. Szerkesztéssel hozzáadható vagy törölhető kép. A régi egyképes javaslatok változatlanul megjelennek.
- Futtasd le egyszer a meglévő Supabase projektben a `supabase/sprint5.3.sql` fájlt a Sprint 5.1 migráció után. Nincs szükség a korábbi SQL-ek újrafuttatására.


## Sprint 5.6 – Szállásjavaslat törlése (v0.5.6)

- A nyaralás szervezője aktív út és nyitott szállásszavazás esetén megerősítés után törölhet szállásjavaslatot. A javaslat szavazatai és képlinkjei is törlődnek. Véglegesítés után előbb újra kell nyitni az egyeztetést.
- Futtasd le egyszer a meglévő BANYA Supabase projektben a `supabase/sprint5.6.sql` fájlt. Korábbi migráció nem szükséges újra.

## Sprint 6 - Közös költségek és elszámolás (v0.6.0)

- Bármely résztvevő költséget rögzíthet: megnevezés, összeg, kategória, pénznem, fizető és érintettek. A részesedés egyenlő vagy egyedi összegű; egyenlő megosztásnál a legkisebb pénzegységnyi maradék azonosító szerint kerül kiosztásra.
- A pénznemeket külön számoljuk, átváltás nélkül. HUF és JPY egész egységben, a többi támogatott pénznem két tizedesjeggyel. Az összegek egész számként, a legkisebb pénzegységben tárolódnak.
- Pénznemenként összes kiadás, személyenkénti egyenleg és egyszerűsített átutalási javaslat látható. A javaslat a legnagyobb tartozást és követelést párosítja; nem garantálja matematikailag a minimális számú utalást.
- A ténylegesen teljesített utalást bármely tag rögzítheti a Rendezve gombbal; a művelet nem indít banki átutalást. A rögzítő vagy a szervező szerkesztheti/törölheti a kiadást, illetve visszavonhatja a rendezést. A kiadások módosítása után az egyenlegek újraszámolódnak, a korábban rögzített utalások megmaradnak.
- A szállásjavaslatban szereplő becsült ár nem kerül automatikusan a költségek közé, nehogy duplán legyen rögzítve. Lezárt utak csak olvashatók.

### Egyszeri adatbázis-frissítés

Futtasd le a meglévő BANYA projekt Supabase SQL Editor felületén a teljes `supabase/sprint6.sql` fájlt. A korábbi migrációk maradjanak változatlanul; a Sprint 6 új táblákat és RPC-ket hoz létre.

### Tesztelés

1. A Sprint 6 ágon indítsd a `start.cmd` fájlt.
2. Két taggal rögzítsetek egy HUF és egy EUR kiadást eltérő fizetővel, majd egyedi és egyenlő megosztással. Ellenőrizzétek a két pénznem külön egyenlegét.
3. Rendezzetek egy javasolt tartozást, majd vonjátok vissza. Ellenőrizzétek, hogy az összes kiadás nem változik. Szerkesszetek és töröljetek egy költséget.
4. A nem csatlakozott fiók nem férhet hozzá; lezárt úton a módosítás tilos.

## Sprint 6.1 - Nyaraláson belüli navigáció (v0.6.1)

- A bal oldali navigációban külön almenü nyílik: Áttekintés, Időpont, Szállás, Költségek, Programok, Étkezések és Bevásárlás. Mobilon a felső navigáció alatt jelennek meg az almenük.
- Egyszerre csak a kiválasztott modul látható. A résztvevők, meghívó és az út szerkesztése az Áttekintés oldalon marad. A későbbi modulok előkészített menüpontok.
- Az almenük saját URL-részlettel rendelkeznek; frissítéskor és a böngésző vissza/előre gombjaival is működnek. A meglévő adatok nem változnak, nem kell új SQL-t futtatni.

## Sprint 6.2 - Mobilos, nem rögzített fejléc (v0.6.2)

- Mobilon (640 px szélességig) a fejléc és a nyaralás almenüi a tartalommal együtt görgethetők, nem foglalnak állandóan helyet a képernyőn. Az asztali, bal oldali navigáció megmarad. Új SQL nem szükséges.

## Sprint 7 - Programtervezés és szavazás (v0.7.0)

- A BANYA összehozza a társaságot, de nem kényszeríti mindenkire ugyanazt a nyaralási menetrendet. Minden programnak eltérő résztvevői lehetnek, és párhuzamos programok is szervezhetők.
- Dátum nélkül is létrehozható programjavaslat: név, kategória, helyszín, link, becsült ár/fő és pénznem, időtartam, legfeljebb hat közvetlen HTTPS-képhivatkozás és megjegyzés. A becsült ár nem kerül automatikusan a költségek közé.
- Minden tag szavazhat: Szívesen részt vennék / Nekem mindegy / Kihagynám. A sorrend pozitív, semleges, majd negatív szavazatok alapján alakul; a szavazatok személyenként láthatók.
- Bármely tag véglegesíthet és ütemezhet programot; a pozitív szavazók előre kijelöltek, a résztvevők utána saját maguk csatlakozhatnak vagy kiléphetnek. A foglalási állapot és felelős módosítható. A létrehozó vagy szervező törölhet; a szervező újranyithatja a szavazást.
- Az összecsukható útiterv napok szerint rendezett; az átfedések figyelmeztetnek, de nem blokkolják a párhuzamos programokat. Az egy napon belüli időintervallumokhoz kezdés és befejezés egyaránt szükséges. A dátum nélküli elfogadott programok külön listában maradnak. Lezárt utak csak olvashatók.

### Egyszeri adatbázis-frissítés

A meglévő BANYA Supabase projekt SQL Editorában futtasd le a teljes `supabase/sprint7.sql` fájlt. Az előző migrációkat nem kell megismételni.

### Tesztelés

1. Indítsd a `start.cmd` fájlt, a Programok menüben adj hozzá dátum nélküli programot, majd másik fiókkal szavazz rá.
2. Véglegesíts programot eltérő résztvevőkkel, ütemezz két átfedő programot. Az útiterv jelezze az ütközést, de mindkettőt mentse. Ellenőrizd a csatlakozást/kilépést, foglalást, szerkesztést, törlést, valamint két fiók szinkronját.
3. Lezárt útnál ne legyen módosítás; kívülálló fiók ne láthassa az adatokat. Mobilon ellenőrizd a három összecsukható szekciót. GitHub Pages tesztág: `sprint-7-activities`.

## Sprint 8 - Étkezések és menütervezés (v0.8.0)

- Bármely résztvevő javasolhat reggelit, ebédet, vacsorát vagy egyéb étkezést (közös főzés, étterem, grillezés, egyéni étkezés, rendelés). Név, opcionális dátum/idő, helyszín, becsült ár/fő és pénznem, link és megjegyzés adható meg.
- Szavazás: Szívesen ennék belőle / Nekem mindegy / Kihagynám. Bármely tag véglegesíthet; a pozitív szavazók előre kijelöltek, mindenki szabadon csatlakozhat vagy kiléphet. A párhuzamos étkezések megengedettek. A szervező újranyithatja a szavazást; a részvétel és a feladatvállalások törlődnek, a szavazatok és az étkezés adatai megmaradnak.
- Napokra és étkezési típusra rendezett, összecsukható menüterv, dátum nélküli elfogadott étkezések külön listában. A létszám és becsült összköltség látható, automatikus költségrögzítés nincs.
- A véglegesített étkezések feladataira (bevásárlás, főzés, előkészületek, mosogatás, asztalfoglalás) bárki önként jelentkezhet, több felelős is lehet. Mindenki csak a saját vállalását módosíthatja.
- A tagok saját, opcionális étrendi igényeiket és megjegyzésüket oszthatják meg a nyaralás résztvevőivel, vagy törölhetik azokat. Az információ nem helyettesíti az allergének személyes ellenőrzését.
- Étkezésenként legfeljebb 40 strukturált hozzávaló (név, teljes mennyiség, mértékegység). A mennyiséget nem skálázzuk automatikusan; a Sprint 9-ben épülhet rá a bevásárlólista. Lezárt utak csak olvashatóak. A korábbi modulok változatlanok.

### Egyszeri adatbázis-frissítés

A meglévő BANYA Supabase projekt SQL Editorában futtasd le a teljes `supabase/sprint8.sql` fájlt. Az előző migrációkat nem kell megismételni.

### Tesztelés

1. Indítsd a `start.cmd` fájlt. Az Étkezések menüpontban adj hozzá dátum nélküli étkezést, hozzávalókat, majd két fiókkal szavazzatok.
2. Véglegesíts egy étkezést, állíts be dátumot/időt és ellenőrizd a napi tervet. Hozz létre egy másik, párhuzamos étkezést, és módosítsátok a részvételt.
3. Két tag vállalja ugyanazt a feladatot; az egyik vonja vissza saját vállalását. Adjatok meg és töröljetek étrendi igényeket. Ellenőrizzétek a két fiók szinkronját és a lezárt út írásvédelmét.
4. Mobilon ellenőrizd a napi tervet, a lenyitható kártyákat és a hozzávaló-űrlapot. GitHub Pages tesztág: `sprint-8-meal-planning`.

## Sprint 9 - Közös bevásárlólista (v0.9.0)

- Bármely résztvevő hozzáadhat, szerkeszthet, törölhet és kipipálhat kézi tételeket (név, mennyiség, egység, kategória, megjegyzés).
- A véglegesített étkezések hozzávalói automatikusan megjelennek a listán, dátum nélkül is. Azonos név (kis- és nagybetűtől függetlenül) és azonos mértékegység esetén összeadódnak, a forrásétkezések láthatók. Különböző egységeket nem váltunk át, a kézi tételek külön maradnak. Nincs automatikus létszámszorzás.
- A beszerzett tételek kivehetők a jelölésből; a megváltozott szükségletek újra beszerzendővé válnak. Az étkezésből származó tétel az Étkezések menüpontban módosítható. A megvett rész összecsukható.
- Minden tételhez kijelölhető egy felelős a nyaralás résztvevői közül. Kategóriák, előrehaladás és mobilon is használható kipipálás. A már meglévő közös költségekhez nem készül automatikus kiadás.
- Lezárt utak csak olvashatók; a felhőadatokat kizárólag a nyaralás tagjai érhetik el, a szinkronizálás a korábbi modulokkal megegyezik.

### Egyszeri adatbázis-frissítés

A meglévő BANYA Supabase projekt SQL Editorában futtasd le a teljes `supabase/sprint9.sql` fájlt a Sprint 8 migráció után. A korábbi migrációk újrafuttatása nem szükséges.

### Tesztelés

1. A `sprint-9-shopping-list` ágon indítsd a `start.cmd` fájlt. A Bevásárlás menüben adj hozzá kézi tételt, módosítsd, pipáld ki, állíts be felelőst, majd töröld.
2. Két véglegesített étkezés azonos nevű és egységű hozzávalói adódjanak össze; eltérő egységnél maradjanak külön. Szavazás alatt álló étkezés ne jelenjen meg.
3. Pipálj ki automatikus tételt, majd módosítsd a forrás mennyiségét; a tétel újra legyen beszerzendő. Ellenőrizd a másik fiókban a frissítést és a lezárt út írásvédelmét.
4. Mobilteszteléshez a GitHub Pages ideiglenesen a sprintágat publikálhatja.

## Sprint 10 - Közös fényképalbum (v0.10.1)

- Nyaralásonként külön **Fényképek** menüpont, több kép feltöltése egyszerre (1–20 kép). A tagok láthatják és letölthetik a nyaralás képeit. Nagy nézet, torzítás és képkivágás nélkül.
- A böngésző feltöltés előtt JPG-vé alakítja a képet, a hosszabb oldal legfeljebb 2560 pixel (kisebb képet nem nagyít). Elsőként 92%-os JPEG minőséget kér, 3 MiB felett 88%, majd 84% következik. Ha így is nagyobb, a feltöltés elutasítja a képet. A fájlméret képenként változik. Az eredeti fájl érintetlen marad, az eredeti EXIF/GPS adatok nem kerülnek át a vászonból újrakódolt fájlba.
- JPEG, PNG, WebP, AVIF és böngésző által olvasható HEIC/HEIF (legfeljebb 50 MiB bemenet); az átlátszó részek fehérek. Ha egy telefon nem tudja a HEIC-et dekódolni, JPG-t kell választani.
- Privát Supabase Storage bucket: `banya-photos`. Csak az adott nyaralás tagjai olvashatják, aktív úton feltölthetnek, saját képet törölhetnek; a szervező bármely képet törölhet. Lezárt utakon csak megtekintés és letöltés. A képek nem kerülnek a PWA gyorsítótárába, a letöltés hitelesített, az előnézet csak a látható képeket tölti be. Nincs külön eredeti vagy bélyegkép-tárhely.
- A nagy nézetben bal/jobb nyíllal vagy billentyűzettel az album összes képén lehet lapozni. A Diavetítés véletlen sorrendben, körönként ismétlés nélkül, három másodpercenként vált (a kép betöltése hálózatfüggő); megállítható és újraindítható. A kézi lapozás szünetelteti a vetítést.
- Kijelölési módban több törölhető fotó választható ki, több galériaoldalon is; az aktuális oldal kijelölhető egyben. Törlés előtt megerősítés szükséges. A meglévő jogosultságok érvényesek; a v0.10.1 frissítéshez nem kell új SQL.

### Egyszeri adatbázis-frissítés

A meglévő BANYA Supabase projekt SQL Editorában futtasd le a teljes `supabase/sprint10.sql` fájlt a Sprint 9 után. Létrehozza a privát Storage bucketet, hozzáférési szabályokat és a v10 listázó RPC-t; a korábbi modulok és adatok nem változnak. A bucketet ne állítsd nyilvánosra. Korábbi migrációkat nem kell megismételni.

### Ellenőrzés

1. A `sprint-10-photos` ágon indítsd a `start.cmd` fájlt; a Fényképek menüben válassz több álló és fekvő fotót, töltsd fel, nyisd meg nagy méretben, töltsd le.
2. Másik taggal ellenőrizd a frissítést és a jogosultságokat; kívülálló fiók ne láthassa a képeket. Csak a feltöltő és a szervező törölhessen. Lezárt útnál ne legyen feltöltés/törlés.
3. Mobil teszteléshez a GitHub Pages ideiglenesen a sprintágat publikálhatja. Az eredeti képek minőségét és méretét az eszközödön ellenőrizheted.

## Helyi indítás Windows alatt

A Windows beépített PowerShell környezetében fut; nincs szükség Node.js vagy npm telepítésére.

Kattints duplán a `start.cmd` fájlra. A szerver megkeresi a szabad portot 8780-tól, megnyitja a böngészőt és kiírja a pontos URL-t. A 8780 elkülöníti a BANYA-t a GymTime alapértelmezett 8080-as címétől és annak böngészőcache-étől. Hagyd nyitva a terminált, amíg használod. Leállítás: Ctrl+C.

Fejlesztőknek alternatív indítás: `node server.js` (Node.js 20 vagy újabb szükséges). Ekkor kézzel nyisd meg a kiírt URL-t.

Automatizált fejlesztői tesztelés: `node --test` (Node.js szükséges).

**Fontos:** a felhőadatok fiókhoz kötöttek. A Sprint 1 böngészőben tárolt adatai nincsenek migrálva. A PWA csak az alkalmazás keretét tárolja offline, az adatokhoz internet szükséges.

## Technológiai mérföldkövek

HTML, CSS és moduláris JavaScript, beépített Windows PowerShell helyi szerver (alternatívaként Node.js). Szabad helyi port, Supabase PostgreSQL/Auth integráció (15 másodperces lekérdezés), HTTPS-es PWA publikálás, Android/iOS telepítési útmutató. A helyi prototípus adatait nem szinkronizáljuk automatikusan.

## Fejlesztési munkafolyamat

Külön sprintág, tesztelés, felhasználói elfogadás (`/accepted`), majd main integráció. A GitHub-tároló bekötése szükséges.


## Sprint 11 - Világos és sötét mód (v0.11.0)

- A fejléc nap/hold kapcsolójával azonnal válthatsz világos és sötét megjelenítés között, bejelentkezés előtt is.
- Alapértelmezés a korábbi világos téma. A választás a böngészőben, az adott webcímen marad meg, újratöltés és kijelentkezés után is.
- A sötét megjelenítés a menüket, modulokat, űrlapokat, szavazásokat és galériákat is érinti. A képek színe nem változik.
- A másik eszközön külön választható téma; nincs új Supabase-migráció.

## Sprint 12 – privát bélyegképek (B01, 0.12.0)

Előbb külön tesztprojektben, a Sprint 10 után futtasd a [Sprint 12 SQL-t](supabase/sprint12.sql). Az SQL meglévő képeket nem ír át. Telepítéséig a felület az eddigi képeket használja. Az új feltöltés először a változatlan minőségű nagy JPEG-et, majd legfeljebb 480 képpontos, legfeljebb 96 KiB-os előnézetet ment ugyanabba a privát tárolóba. A nagy nézet és a letöltés mindig a nagy JPEG-et használja.

A **Saját előnézetek pótlása** aktív úton egyszerre legfeljebb 20 saját képet tölt le és dolgoz fel jóváhagyás után. Érdemes Wi-Fi-t használni. Más feltöltő képeit a feltöltő pótolhatja. Lezárt útnál nincs írás. A hiányzó előnézet nem akadályozza a megtekintést.

A törlés két kérésből áll. Az előnézet törlése megelőzi a nagy képét. Megszakítás után frissíts és szükség esetén ismételd meg a törlést. A régi kliens csak a nagy képet törli, így maradhat nem olvasható előnézet a tárhelyen. A régi verzióra visszaállás előtt állítsd le az új feltöltéseket. A bővített SQL a régi felülettel is használható.

## Sprint 13 – Modulonkénti frissítés

A Sprint 12 után külön tesztprojektben futtasd a `supabase/sprint13.sql` fájlt. Újratöltés után a kezdőlap csak összefoglalókat kér, az út megnyitásakor pedig a kiválasztott lapot tölti le. Régi adatbázison a korábbi teljes lekérdezés marad használatban.

A Realtime csak változásjelzést küld. A kliens újra lekéri az érintett lapot. Aktív kapcsolat mellett körülbelül percenként, kapcsolat nélkül, a listán és a fotóknál 15 másodpercenként ellenőriz. Rejtett lapon a figyelés szünetel. Visszatéréskor az oldal frissít. A privát képek tárolási szabályai változatlanok.
## Sprint 14 – Személyes áttekintés

A Sprint 13 után külön tesztprojektben futtasd a `supabase/sprint14.sql` fájlt. Az új kezdőlap az aktív utakból választ, a teendőknél az összes aktív utat figyeli. Az elszámolás a Költségek nézet javaslata, a sor megnyitása nem rögz fizetést. Az időpontok a készülék helyi idejét követik. A balatoni illusztráció közös háttér. Régebbi adatbázison az utak személyes feladatok nélkül is elérhetők.
