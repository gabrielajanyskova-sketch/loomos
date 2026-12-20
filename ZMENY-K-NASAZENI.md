# Změny čekající na nasazení

Změny se sbírají v `claude/relaxed-pascal-yq0b8i` a nasadí se najednou (jeden build v Cloudflare), až to majitelka odsouhlasí. Po nasazení se seznam vymaže.

Poslední hromadné nasazení: 17. 12. 2026 (technické SEO a feedy, pull request #58; datum změny v sitemapě, pull request #59; nová úvodní stránka a písmo EB Garamond, pull request #60).

Čeká na nasazení:

- 3D tisk na zakázku: oddíl o vícebarevném tisku (Creality K1C s CFS a Snapmaker U1), zákazník může rovnou poslat soubor k tisku. Větší modely STL a OBJ prohlížeč před odesláním zabalí (gzip), v administraci se stáhnou rozbalené; e-mailem přijdou jako `.stl.gz`.
- Úvodní stránka a stránka 3D tisku: výzva „Máte vlastní nápad nebo model?“ s odkazem na poslání souboru.

Ke kontrole majitelkou:

- Zboží.cz: zaregistrovat e-shop, zadat feed `https://loomos.cz/api/feed/zbozi.xml` a ověřit kódy dopravců (Zásilkovna, Balíkovna).
- Google Merchant Center: ověřit doménu, zadat feed `https://loomos.cz/api/feed/google.xml`, nastavit dopravu a vracení i v účtu.
- Search Console a Seznam Webmaster: znovu odeslat `https://loomos.cz/sitemap.xml`.

- Logo Balíkovny (pobočka) je z veřejného modulu jiného autora — ověřit, že odpovídá aktuálnímu logu; případně poslat oficiální.
- Heureka: po registraci ověřit adresu API pro Ověřeno zákazníky (v kódu `https://api.heureka.cz/shop-certification/v2/order/log`, dá se změnit proměnnou `HEUREKA_API_URL`).
- Nové lapače: doplnit velikost v adminu u každého motivu.
- Dílnička → Etikety → Nastavení tisku etiket na dno: doplnit **telefon** (CLP vyžaduje na etiketě jméno, adresu a telefon dodavatele).
