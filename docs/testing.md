# BANYA – ellenőrzés

A gyökérből, Bash alatt, tiszta tesztpéldányban futtasd. Python 3.12 mellett Node 22 szükséges.

```bash
set -e
python3 scripts/verify_release.py
node --test
```

## Kézi átvétel

Két tesztfiókkal lépj ugyanabba az útba. Egyik oldalon indíts vetítést, a másikon módosíts bevásárlási tételt. A vetítés maradjon aktív. Ellenőrizd külön vendéggel a hozzáférés megtagadását.

Jegyezd fel a commitot, az eszközt, a várt és a tényleges eredményt. Sikertelen teszt után ne publikálj.

A .github/workflows/tests.yml külön PostgreSQL 16 példányon futtatja a migrációkat és jogosultsági teszteket. Csak üres tesztadatbázist használj.
