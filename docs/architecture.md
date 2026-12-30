# BANYA – felépítés

Belépési pont: `index.html`

Az app.js kezeli a hash útvonalakat és a képernyő frissítését. A cloud.js kezeli a munkamenetet, az RPC hívásokat és a privát tárhelyet. A photos.js a helyi képátméretezés és a vetítés helye. Az adatbázis telepítési sorrendjét a tests.yml PostgreSQL feladata ellenőrzi.

## Megőrzendő működés

A mobil fejléc gördüljön el. Maradjon az oldalsó menü, a témaváltás és a nagy kép minősége. A privát fotókhoz ne készíts nyilvános URL-t.
