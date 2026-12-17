# Změny čekající na nasazení

Změny se sbírají v `claude/relaxed-pascal-yq0b8i` a nasadí se najednou (jeden build v Cloudflare), až to majitelka odsouhlasí. Po nasazení se seznam vymaže.

Poslední hromadné nasazení: 10. 12. 2026 (etikety na dno: samostatná mezera mezi řadami).

Čeká na nasazení:

- Návštěvnost (technické SEO): doprava a vracení v datech produktů, sitemap s datem změny a fotkami, robots.txt povoluje fotky z administrace a feedy, menší skripty na běžných stránkách, menší logo, 5min mezipaměť produktových stránek, nové feedy pro Zboží.cz a Google Merchant.

Ke kontrole majitelkou:

- Zboží.cz: zaregistrovat e-shop, zadat feed `https://loomos.cz/api/feed/zbozi.xml` a ověřit kódy dopravců (Zásilkovna, Balíkovna).
- Google Merchant Center: ověřit doménu, zadat feed `https://loomos.cz/api/feed/google.xml`, nastavit dopravu a vracení i v účtu.
- Search Console a Seznam Webmaster: znovu odeslat `https://loomos.cz/sitemap.xml`.

- Logo Balíkovny (pobočka) je z veřejného modulu jiného autora — ověřit, že odpovídá aktuálnímu logu; případně poslat oficiální.
- Heureka: po registraci ověřit adresu API pro Ověřeno zákazníky (v kódu `https://api.heureka.cz/shop-certification/v2/order/log`, dá se změnit proměnnou `HEUREKA_API_URL`).
- Nové lapače: doplnit velikost v adminu u každého motivu.
- Dílnička → Etikety → Nastavení tisku etiket na dno: doplnit **telefon** (CLP vyžaduje na etiketě jméno, adresu a telefon dodavatele).
