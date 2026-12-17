# LOOMOS

E-shop s ručně vyráběnými sójovými svíčkami. Běží celý na **Cloudflare**: statické stránky (Pages), serverové funkce (Pages Functions), databáze **D1** a e-maily přes **Resend**. Žádný vlastní server ani Python.

## Co e-shop umí

- Katalog čtyř vůní ve dvou velikostech; HTML se předgeneruje (SEO, funguje i bez JavaScriptu).
- **Zákaznické účty:** registrace, přihlášení, zapomenuté heslo e-mailem, změna údajů a hesla, historie objednávek, smazání účtu (GDPR).
- **Sleva 5 % pro přihlášené** na každou položku; v košíku je vidět původní cena, sleva i celková úspora.
- **Slevové kódy:** procenta nebo částka, minimální nákup, platnost od–do, limit použití.
- **Sklad:** počty kusů po velikostech, „Vyprodáno“ / „Poslední kusy“, automatické odečtení při objednávce a vrácení při zrušení.
- **Platba převodem s QR kódem** (český standard QR Platba / SPAYD) na webu i v e-mailu. Dobírka není. Platební brána je připravená jako další krok.
- **Zásilkovna:** výběr výdejního místa na mapě, zakládání zásilek z administrace. Osobní odběr zdarma.
- **E-maily:** potvrzení objednávky, upozornění obchodu, přijetí platby, odeslání, zrušení, registrace a obnova hesla.
- **Faktury v PDF:** při změně na „Zaplaceno“ se vystaví faktura (neplátce DPH, roční číselná řada `20270001…`, zkušební objednávky řada `TEST-…`) a odejde jako příloha e-mailu; zákazník i administrace ji mohou kdykoli stáhnout.
- **Tlačítko „Odstoupit od smlouvy zde“** (§ 1830a OZ, od 1. 1. 2027): v patičce každé stránky a u objednávky, formulář bez přihlášení se dvěma kroky (Pokračovat → Potvrdit odstoupení), potvrzení e-mailem s datem a časem, upozornění obchodu a přehled v administraci.
- **Administrace** (`/admin/`): přehled, objednávky a jejich stavy, sklad, registrovaní zákazníci (blokace, smazání) a slevové kódy.
- **Právní stránky:** obchodní podmínky, ochrana osobních údajů a cookies, údaje o prodejci v patičce.
- **Cloudflare Web Analytics** měří souhrnnou návštěvnost veřejných stránek bez analytických cookies. Google Analytics se nepoužívá.

## Dílnička (loomos.cz/dilnicka/)

Plánování výroby svíček pro majitelku, chráněné stejným heslem jako administrace (`ADMIN_PASSWORD`). Zadáte vůně, sklenice a počty kusů a Dílnička spočítá sójový vosk, vonný olej (v % z hmotnosti vosku, dodavatel doporučuje 6–8 %), rezervu na ztráty, sklenice a knoty. Režim **Bez UFI** (výchozí) u každé vůně sníží olej tak, aby hotová svíčka zůstala s 5% rezervou pod hranicí, do které dodavatel uvádí „bez UFI“; bez něj Dílnička na překročení upozorní. Upozorní také na vanilin (žloutnutí vosku). Uložené výroby lze označit „Hotovo“ a svíčky se přičtou na sklad e-shopu (podle velikosti nastavené u sklenice).

**Etikety na dno** hlídají pravidla vzhledu CLP (nařízení 2024/2865, očekávaná účinnost 1. 1. 2028): písmo aspoň 6,6 pt (výška malých písmen 1,2 mm), řádkování 120 %, výstražný symbol aspoň 1/15 plochy; náhled ukáže nejmenší kolečko pro každou vůni. **Etikety na dno:** Dílnička tiskne kulaté bezpečnostní etikety (název, hmotnost, „Obsahuje: …“ z dokumentů dodavatele, bezpečnostní pokyny, výrobce s telefonem a IČO). Průměr, písmo a rozložení archu se nastavují; náhled ukáže, jestli se text vejde.

Údaje o vonných olejích (bod vzplanutí, vanilin, UFI…) jsou v `data/oils.json` a nikdy se nezveřejňují — čte je jen přihlášená administrace.

Adresa je `loomos.cz/dilnicka/`. Subdoména `dilnicka.loomos.cz` jen přesměrovává (Cloudflare → Rules → Redirect Rules: `https://dilnicka.loomos.cz/*` → `https://loomos.cz/dilnicka/`, 301). Úvodní stránka tak nespouští žádnou funkci a načítá se jako statický soubor.

## Nastavení v Cloudflare (jednorázově)

1. **Databáze** `loomos` (D1) je připojená v `wrangler.jsonc` pod názvem `DB`. Tabulky se vytvoří samy při prvním požadavku. Soubor `wrangler.jsonc` je pro projekt zdrojem pravdy (výstupní složka `dist`, databáze), proto se proměnné v dashboardu zadávají jako **Secret**.
2. **Proměnné:** _Workers & Pages → projekt → Settings → Variables and Secrets → Add_, typ **Secret** (Encrypt):

| Název                  | Hodnota                                                                 |
| ---------------------- | ----------------------------------------------------------------------- |
| `ADMIN_PASSWORD`       | heslo do administrace a Dílničky, alespoň 12 znaků                      |
| `RESEND_API_KEY`       | API klíč z Resendu (Sending access, doména loomos.cz)                   |
| `BANK_ACCOUNT`         | číslo účtu, např. `123456789/0800` nebo `19-123456789/0100`             |
| `PACKETA_API_PASSWORD` | heslo API ze Zásilkovny (volitelné, pro zakládání zásilek)              |
| `PACKETA_SENDER`       | označení odesílatele ze Zásilkovny (volitelné)                          |
| `MAIL_FROM`            | volitelné, výchozí `LOOMOS <objednavky@loomos.cz>`                      |
| `SHOP_EMAIL`           | volitelné, kam chodí upozornění na objednávky; výchozí `info@loomos.cz` |
| `SHOP_LIVE`            | `1` = ostrý prodej (bez zkušebních upozornění)                          |

Pro sestavení (_Settings → Build → Variables_): `SITE_INDEXABLE=1` povolí indexaci; měření návštěvnosti se zapíná v Cloudflare Pages → Metrics → Web Analytics.

Po změně proměnných spusťte nový deploy (_Deployments → Retry deployment_). Build: příkaz `npm run build`, výstupní složka `dist`.

Bezpečnost: tajné hodnoty nikdy nepatří do Gitu, do kódu ani do chatu. Heslo API ze Zásilkovny a klíč Resendu jdou jen do Cloudflare.

## Vývoj

```bash
npm ci
npm run dev
```

Spustí web s funkcemi a lokální databází na `http://localhost:8788` (administrace s heslem `mistni-heslo-admin`). E-maily se lokálně neposílají, dokud nepřidáte `--binding RESEND_API_KEY=…`.

Kde co je:

- `data/products.json` — katalog a ceny (jediný zdroj cen pro web i server),
- `assets/js/site.mjs` — údaje o značce a prodejci, FAQ, klíč widgetu Zásilkovny,
- `assets/js/pricing.mjs` — výpočet cen, sleva 5 %, doprava (sdílí web i server),
- `assets/js/payment.mjs` — IBAN, QR Platba,
- `src/server/` — API (objednávky, účty, administrace, e-maily, Zásilkovna),
- `functions/api/[[route]].js` — vstup Cloudflare Functions,
- `scripts/build.mjs`, `scripts/seo.mjs` — sestavení, metadata, sitemap, hlavičky.

## Vlastní fotografie

Současné fotografie jsou ilustrační. Nahraďte `assets/img/candle-editorial.png` (ideálně alespoň 1536 × 1024 px) a spusťte:

```bash
pip install -r requirements-tools.txt
python3 scripts/optimize_assets.py
```

Vzniknou WebP varianty i `og-image.jpg` pro sdílení na sociálních sítích.

## SEO, GEO, AEO

Canonical, Open Graph, JSON-LD (Organization s IČO a adresou, WebSite, Product, FAQPage, BreadcrumbList), sitemap a `llms.txt` se generují při buildu. Do zapnutí `SITE_INDEXABLE=1` mají stránky `noindex`. Účet, košík, pokladna, objednávky a administrace se neindexují nikdy.

Klíčenky a pastelkovníky mají `Product` s `AggregateOffer` pro skutečné cenové rozpětí konfigurátoru, bez smyšleného skladu nebo hodnocení. Viditelné otázky a odpovědi a `llms.txt` sdílejí produktová fakta z `assets/js/loomos-copy.mjs`. Zakázkový tisk má `Service` a 3D kategorie obsahuje odkazy na konfigurátory v `ItemList`. U produktů s vlastní vestavěnou fotografií se pro sdílení použije tato fotografie.

Nabídky produktů mají ve strukturovaných datech dopravu (nejlevnější doprava, od 1 200 Kč zdarma, odeslání 0–5 a doručení 1–3 dny) a podmínky vrácení (14 dní, poštou, na náklady zákazníka; u personalizovaných výrobků vrácení bez udání důvodu není možné) z `assets/js/merchant.mjs`. Sitemap uvádí datum poslední změny podle Gitu (při mělkém klonu se vynechá) a fotografie produktů. Produktová stránka s aktuální cenou se drží 5 minut v mezipaměti Cloudflaru.

Produktové feedy: `https://loomos.cz/api/feed/heureka.xml` (Heureka), `https://loomos.cz/api/feed/zbozi.xml` (Zboží.cz) a `https://loomos.cz/api/feed/google.xml` (Google Merchant Center). Kódy dopravců pro Zboží.cz je potřeba po registraci zkontrolovat v jejich administraci (Výdejní místa / Doprava).

Pro měření návštěvnosti použijte Cloudflare Web Analytics. Google Analytics se nenačítá ani v případě dříve nastavené proměnné `GA_MEASUREMENT_ID`. V Search Console ověřte doménu, odešlete `https://loomos.cz/sitemap.xml`, zkontrolujte indexaci a výsledky testu strukturovaných dat. `llms.txt` ani schema nezaručují pozice ve vyhledávání.

## Kontroly

```bash
npm run format:check
npm test
npm run test:e2e
```

`npm test` sestaví web, spustí ho přes `wrangler pages dev` s dočasnou databází a falešným Resendem/Zásilkovnou a ověří ceny, slevy, sklad, účty, obnovu hesla, administraci, ochranu proti cizím požadavkům a omezení pokusů o přihlášení. `test:e2e` totéž projde v prohlížeči (desktop i mobil).

## Před ostrým spuštěním

- doplnit číslo účtu (`BANK_ACCOUNT`) a ověřit QR platbu ve své bankovní aplikaci,
- zkontrolovat obchodní podmínky (lhůta odeslání, splatnost, osobní odběr) — doporučujeme konzultaci s právníkem; prodávající je neplátce DPH (`seller.vatPayer` v `assets/js/site.mjs`),
- vybrat platební bránu (např. Comgate, GoPay nebo Stripe) a založit u ní účet,
- nastavit `SHOP_LIVE=1`, případně `SITE_INDEXABLE=1`.

## Konfigurátor klíčenek (návrh)

Na stránce `/klicenka-na-prani` (z kategorie `/3d-tisk`) lze zvolit jméno, jedno ze tří nabízených písem s českou diakritikou, dvě barvy, maximální délku a očko. Cena se počítá shodně na webu a na serveru v `assets/js/keychain-config.mjs`. Schválené ceny jsou 99 / 129 / 159 Kč pro maximální délky 70 / 95 / 120 mm. Devět barev odpovídá aktuálním filamentům; odstíny jsou odhadnuté z produktových fotek. Dostupnost lze přepínat ručně v administraci Sklad a ceny → 3D tisk → Filamenty pro klíčenky; nedostupnou barvu server při objednání odmítne. Termín a reálné množství filamentu je potřeba hlídat ručně. Krátká jména jsou úměrně zmenšena na výšku max. 38 mm plus okraj, aby nevznikla nepřiměřeně vysoká klíčenka; uvedená délka je maximum. Očko ~4,6 mm, podklad 4 mm, nápis 1 mm. V košíku lze kombinovat vlastní konfigurace s ostatními produkty. Po objednání je v administraci u položky tlačítko 3MF + STL: generuje lokálně ZIP s 3MF a dvěma uzavřenými STL díly, pokud projde kontrolou i sjednocený model, přidá ho také. Náhled je pohled na skutečné obrysy, nikoli otočný 3D render. Před výrobou je vždy nutná kontrola v Creality Print; geometrie se testuje v prohlížeči, server autoritativně kontroluje parametry a cenu. Ne všechny kombinace musí být vhodné pro reálný 3D tisk. Před ostrým nasazením ověřit obchodní podmínky a provést zkušební objednávku a tisk.
