import test from "node:test";
import { seller } from "../assets/js/site.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
execFileSync(process.execPath, ["scripts/build.mjs"], {
  cwd: root,
  env: {
    ...process.env,
    SITE_INDEXABLE: "0",
    SITE_URL: "https://loomos.cz",
    GA_MEASUREMENT_ID: "G-TEST12345",
  },
});
const read = (file) =>
  readFileSync(new URL("../dist/" + file, import.meta.url), "utf8");
test("home presents gifts, sun catchers and candles equally and preserves all seven selectable candle cards in the candle shop", () => {
  const home = read("index.html");
  assert.match(home, /<h1>Dárky se jménem, duhy na okno/);
  assert.match(home, /a&nbsp;vonné svíčky/);
  assert.match(home, /href="\/klicenka-na-prani"/);
  assert.match(home, /Pastelkovníky →/);
  assert.match(home, /href="\/pastelkovnik-na-prani"/);
  assert.match(read("pastelkovnik-na-prani.html"), /3 přihrádky 349 Kč/);
  // Three equal entry points right under the hero; no unfinished offers.
  assert.ok(home.indexOf('id="nabidka"') < home.indexOf('id="3d-tvorba"'));
  assert.ok(home.indexOf('id="3d-tvorba"') < home.indexOf('id="svicky"'));
  assert.doesNotMatch(home, /id="polepy"|Připravuji|Polepy/);
  assert.equal((home.match(/class="product-card[ "]/g) || []).length, 0);
  const candles = read("obchod.html");
  assert.equal((candles.match(/class="product-card[ "]/g) || []).length, 7);
  assert.equal((candles.match(/data-card-size=/g) || []).length, 7);
  assert.match(candles, /Okurka, zázvor a máta/);
  assert.match(home, /FAQPage/);
  assert.match(
    home,
    /rel="preload" as="image" href="\/assets\/img\/klicenka-valentynka-bocni\.webp"/,
  );
  assert.match(home, /favicon-48\.png/);
  assert.ok(!home.includes("candle-editorial.png"));
  assert.match(home, /name="robots" content="noindex,follow"/);
  const detail = read("produkty/okurka-zazvor-mata.html");
  assert.match(detail, /<h1>Okurka, zázvor a máta<\/h1>/);
  assert.match(detail, /BreadcrumbList/);
  assert.match(detail, /"@type":"Product"/);
  // GPSR: manufacturer and product identification on the product page.
  assert.ok(
    detail.includes("Výrobce:</strong> " + seller.name + ", " + seller.street),
  );
});
test("deployment output never contains source, database, tests, secrets or old images", () => {
  for (const path of [
    "server.py",
    "tests",
    "scripts",
    "package.json",
    "node_modules",
    ".local",
    ".env",
    "assets/img/candle-editorial.png",
    "assets/fonts/dm-sans.ttf",
  ])
    assert.equal(
      existsSync(new URL("../dist/" + path, import.meta.url)),
      false,
      path,
    );
  // The product template (for products added in admin) is published, but never indexed.
  const template = read("produkty/_sablona.html");
  assert.match(template, /data-product="__PRODUCT_ID__"/);
  assert.match(template, /name="robots" content="noindex,follow"/);
  assert.ok(!read("sitemap.xml").includes("_sablona"));
  assert.match(read("_headers"), /frame-ancestors 'none'/);
  // Only checkout allows inline styles (the Packeta widget sets style attributes); never inline scripts.
  const headers = read("_headers");
  assert.ok(!headers.split("/pokladna*")[0].includes("unsafe-inline"));
  assert.ok(!/script-src[^;]*unsafe-inline/.test(headers));
  assert.match(read("_headers"), /X-Robots-Tag: noindex/);
});
test("Cloudflare Web Analytics can load on public pages without allowing it on private routes", () => {
  const headers = read("_headers");
  const publicCsp = headers.match(/^  Content-Security-Policy: (.*)$/m)[1];
  assert.match(
    publicCsp,
    /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/,
  );
  assert.doesNotMatch(
    publicCsp,
    /google-analytics|googletagmanager|analytics\.google/,
  );
  assert.doesNotMatch(read("index.html"), /name="ga-id"/);
  const publicBundle = readFileSync(
    new URL(
      "../dist" +
        read("index.html").match(/src="(\/assets\/js\/store-[^"]+\.js)"/)[1],
      import.meta.url,
    ),
    "utf8",
  );
  assert.doesNotMatch(publicBundle, /googletagmanager|loomos_consent/);
  assert.match(publicCsp, /connect-src[^;]*https:\/\/cloudflareinsights\.com/);
  for (const route of [
    "/admin/*",
    "/dilnicka/*",
    "/ucet*",
    "/kosik*",
    "/objednavka*",
    "/obnova-hesla*",
    "/odstoupeni*",
    "/pokladna*",
  ]) {
    const rule = headers.split("\n" + route + "\n")[1]?.split(/\n\//)[0];
    assert.ok(rule, route);
    assert.ok(rule.includes("! Content-Security-Policy"), route);
    assert.doesNotMatch(rule, /cloudflareinsights\.com/, route);
  }
  assert.match(headers.split("\n/pokladna*\n")[1], /widget\.packeta\.com/);
});
test("sitemap points only to real indexable content routes on the future domain", () => {
  const xml = read("sitemap.xml");
  assert.equal((xml.match(/<loc>/g) || []).length, 50);
  assert.match(xml, /https:\/\/loomos.cz\/blog\/</);
  assert.match(
    xml,
    /https:\/\/loomos.cz\/blog\/pece-o-svicku-s-drevenym-knotem</,
  );
  assert.match(xml, /https:\/\/loomos.cz\/lapace-slunce</);
  assert.ok(!xml.includes("ucet") && !xml.includes("objednavka"));
  assert.ok(!xml.includes("kosik"));
  assert.ok(!xml.includes("pages.dev"));
  assert.match(xml, /https:\/\/loomos.cz\/produkty\/zazvor-zeleny-caj/);
  assert.match(
    xml,
    /<image:loc>https:\/\/loomos.cz\/assets\/img\/svicka-pomeranc-vanilka-960.webp<\/image:loc>/,
  );
  for (const date of xml.match(/<lastmod>[^<]*<\/lastmod>/g) || [])
    assert.match(date, /^<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>$/);
  const robots = read("robots.txt");
  assert.match(robots, /Allow: \/api\/img\n/);
  assert.match(robots, /Allow: \/api\/feed\/\n/);
  assert.match(robots, /Disallow: \/api\/\n/);
  const manifest = JSON.parse(read("site.webmanifest"));
  assert.equal(manifest.icons.length, 2);
  assert.equal(manifest.name, "LOOMOS");
});

test("blog overview lists articles and each article is a BlogPosting", () => {
  const list = read("blog/index.html");
  assert.match(list, /href="\/blog\/pece-o-svicku-s-drevenym-knotem"/);
  const post = read("blog/pece-o-svicku-s-drevenym-knotem.html");
  assert.match(
    post,
    /<h1>Jak pečovat o svíčku s <em>dřevěným knotem\.<\/em><\/h1>/,
  );
  assert.match(post, /"@type":"BlogPosting"/);
  assert.match(
    post,
    /<link rel="canonical" href="https:\/\/loomos.cz\/blog\/pece-o-svicku-s-drevenym-knotem">/,
  );
  assert.match(post, /og:type" content="article"/);
});

test("sun catcher collection and all twenty-seven individual routes are built separately", () => {
  const collection = read("lapace-slunce.html");
  assert.equal((collection.match(/class="product-card[ "]/g) || []).length, 28);
  assert.match(collection, /Lapač na přání/);
  assert.match(read("poptavka.html"), /nelze odstoupit od smlouvy/);

  const catalog = JSON.parse(read("data/products.json"));
  for (const p of catalog.filter((p) => p.category === "lapace-slunce")) {
    const detail = read(`produkty/${p.id}.html`);
    assert.match(detail, /data-page="product"/);
    assert.ok(detail.includes(`data-product="${p.id}"`));
    assert.ok(detail.includes(`<h1>${p.name}</h1>`));
    assert.match(detail, /199/);
    assert.match(detail, /Od 2 ks jen 175/);
    assert.match(detail, /Jak lapač nalepit/);
    assert.match(detail, /antistatická fólie/);
    assert.match(detail, /Výrobce:/);
  }
  assert.equal(
    (read("obchod.html").match(/class="product-card[ "]/g) || []).length,
    7,
  );
});

test("3D printing collection links to separate keychain and custom request pages", () => {
  const collection = read("3d-tisk.html");
  assert.match(collection, /href="\/klicenka-na-prani"/);
  assert.match(collection, /href="\/3d-tisk-na-zakazku"/);
  assert.doesNotMatch(collection, /id="inquiry-form"/);
  assert.ok(
    collection.indexOf('id="konfigurator"') <
      collection.indexOf('id="hotove-vyrobky"'),
  );
  // Keep the custom inquiry visible above the personalised product cards.
  assert.ok(
    collection.indexOf('id="poptavka"') <
      collection.indexOf('id="konfigurator"'),
  );
  assert.match(
    collection,
    /<section\s+class="print3d-custom-cta"\s+id="poptavka"/,
  );
  assert.match(read("klicenka-na-prani.html"), /data-page="keychain"/);
  assert.match(read("3d-tisk-na-zakazku.html"), /id="inquiry-form"/);
  assert.ok(
    existsSync(
      new URL(
        "../dist/assets/img/klicenka-valentynka-bocni.webp",
        import.meta.url,
      ),
    ),
  );
});

test("main navigation groups personalised items under 3D print", () => {
  const mainNav = (source) =>
    source.match(/<nav id="navigation"[\s\S]*?<\/nav>/)?.[0] || "";
  const homeNav = mainNav(read("index.html"));
  assert.match(homeNav, /3D tisk/);
  assert.doesNotMatch(
    homeNav,
    /klicenka-na-prani|pastelkovnik-na-prani|#polepy/,
  );
  assert.deepEqual(
    [...homeNav.matchAll(/<a [^>]+>([^<]+)<\/a>/g)].map((match) => match[1]),
    ["Svíčky", "Lapače slunce", "3D tisk"],
  );
  const keychainNav = mainNav(read("klicenka-na-prani.html"));
  assert.match(keychainNav, /href="\/3d-tisk(?:\.html)?" class="active"/);
});

const schema = (html) =>
  JSON.parse(
    html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1],
  )["@graph"];

test("personalized products publish real price ranges and matching visible answers without JavaScript", () => {
  for (const [file, min, max, count, image] of [
    ["klicenka-na-prani.html", 99, 159, 3, "klicenka-valentynka-bocni.webp"],
    [
      "pastelkovnik-na-prani.html",
      349,
      399,
      2,
      "pastelkovnik-foto-c7ace525.webp",
    ],
  ]) {
    const html = read(file);
    const nodes = schema(html);
    const product = nodes.find((n) => n["@type"] === "Product");
    assert.equal(product.offers["@type"], "AggregateOffer");
    assert.equal(product.offers.priceCurrency, "CZK");
    assert.equal(product.offers.lowPrice, min);
    assert.equal(product.offers.highPrice, max);
    assert.equal(product.offers.offerCount, count);
    assert.equal(product.offers.availability, undefined);
    assert.ok(product.image[0].url.endsWith(image));
    assert.equal(
      nodes.find((n) => n["@type"] === "ItemPage").mainEntity["@id"],
      product["@id"],
    );
    const faq = nodes.find((n) => n["@type"] === "FAQPage");
    assert.ok(faq["@id"].endsWith("#produkt-otazky"));
    const visible = html.split("</head>")[1];
    for (const item of faq.mainEntity) {
      assert.ok(visible.includes(item.name));
      assert.ok(visible.includes(item.acceptedAnswer.text));
    }
    assert.match(visible, new RegExp(`${min} Kč`));
    assert.match(visible, new RegExp(`${max} Kč`));
    assert.ok(html.includes('property="og:type" content="product"'));
    assert.ok(
      html.includes(
        'property="og:image" content="https://loomos.cz/assets/img/' +
          image +
          '"',
      ),
    );
  }
  const list = schema(read("3d-tisk.html")).find(
    (n) => n["@type"] === "ItemList",
  );
  assert.ok(
    list.itemListElement.some((n) => n.url.endsWith("/klicenka-na-prani")),
  );
  assert.ok(
    list.itemListElement.some((n) => n.url.endsWith("/pastelkovnik-na-prani")),
  );
  assert.ok(
    schema(read("3d-tisk-na-zakazku.html")).some(
      (n) => n["@type"] === "Service",
    ),
  );
  const llms = read("llms.txt");
  assert.match(
    llms,
    /pastelkovníky vyrábím do 5 pracovních dnů od platby a schválení návrhu/,
  );
  assert.ok(llms.includes("## Klíčenka se jménem na přání"));
  assert.ok(llms.includes("## Pastelkovník se jménem na přání"));
});

test("real built-in product photos are used for social sharing and page metadata", () => {
  for (const [file, img, height] of [
    ["produkty/pomeranc-vanilka.html", "svicka-pomeranc-vanilka-960.webp", 960],
    ["produkty/lapac-slunce-jezek.html", "lapac-slunce-jezek-960.webp", 1280],
  ]) {
    const html = read(file);
    assert.ok(
      html.includes(
        `property="og:image" content="https://loomos.cz/assets/img/${img}"`,
      ),
    );
    assert.ok(html.includes(`property="og:image:height" content="${height}"`));
    assert.ok(
      schema(html)
        .find((n) => n["@type"] === "ItemPage")
        .primaryImageOfPage.url.endsWith(img),
    );
  }
});

test("legal information is present on personalized product pages and in downloadable terms", () => {
  for (const [file, id] of [
    ["klicenka-na-prani.html", "klicenka-na-prani"],
    ["pastelkovnik-na-prani.html", "pastelkovnik-na-prani"],
  ]) {
    const html = read(file);
    assert.ok(html.includes("Starojická Lhota 45"));
    assert.ok(html.includes("Bezpečnostní upozornění"));
    assert.ok(html.includes("identifikátor " + id));
    assert.ok(html.includes("tel:+420739395800"));
  }
  const terms = read("obchodni-podminky.html").replace(/\s+/g, " ");
  assert.ok(terms.includes("prokáže jeho odeslání"));
  assert.ok(terms.includes("Samotná výroba"));
  assert.ok(terms.includes("30 dnů"));
  assert.ok(terms.includes("tel:+420739395800"));
});

test("updated pencil holder photo uses a fresh cache key on every public surface", () => {
  const img = "pastelkovnik-foto-c7ace525.webp";
  assert.ok(existsSync(new URL("../dist/assets/img/" + img, import.meta.url)));
  for (const page of [
    "index.html",
    "3d-tisk.html",
    "pastelkovnik-na-prani.html",
  ]) {
    assert.ok(read(page).includes(img), page);
    assert.ok(!read(page).includes("pastelkovnik-foto.webp"), page);
  }
  const store = readdirSync(
    new URL("../dist/assets/js/", import.meta.url),
  ).find((name) => /^store-.*\.js$/.test(name));
  assert.ok(store);
  assert.ok(read("assets/js/" + store).includes(img));
  assert.ok(!read("assets/js/" + store).includes("pastelkovnik-foto.webp"));
});

test("configurators carry shipping and a no-return policy for personalised goods", () => {
  const html = read("klicenka-na-prani.html");
  const offer = JSON.parse(
    html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1],
  )["@graph"].find((n) => n["@type"] === "Product").offers;
  assert.equal(offer.shippingDetails.shippingDestination.addressCountry, "CZ");
  assert.equal(offer.shippingDetails.shippingRate.currency, "CZK");
  assert.equal(
    offer.hasMerchantReturnPolicy.returnPolicyCategory,
    "https://schema.org/MerchantReturnNotPermitted",
  );
});

test("ordinary pages do not load the configurator libraries", () => {
  const html = read("index.html");
  const scripts = [
    ...html.matchAll(/(?:src|href)="(\/assets\/js\/[^"]+\.js)"/g),
  ].map((m) => m[1]);
  assert.ok(scripts.length > 1, "entry and preloaded chunks");
  for (const file of scripts)
    assert.doesNotMatch(read(file.slice(1)), /ClipperLib|opentype/, file);
});

test("shop and personalised pages use distinct search-friendly titles and visible copy", () => {
  const titles = [
    ["obchod.html", "Vonné sójové svíčky s dřevěným knotem"],
    ["lapace-slunce.html", "Duhové lapače slunce na okno"],
    ["3d-tisk.html", "3D tisk – personalizované dárky"],
    ["3d-tisk-na-zakazku.html", "3D tisk na zakázku Nový Jičín"],
    ["klicenka-na-prani.html", "Klíčenka s vlastním jménem"],
    [
      "pastelkovnik-na-prani.html",
      "Pastelkovník se jménem – stojánek na pastelky",
    ],
  ];
  for (const [file, title] of titles) {
    const html = read(file);
    assert.ok(html.includes("<title>" + title), file);
    assert.ok(html.includes('name="description"'), file);
  }
  assert.match(
    read("3d-tisk-na-zakazku.html"),
    /Kolik stojí 3D tisk na zakázku\?/,
  );
  assert.match(
    read("pastelkovnik-na-prani.html"),
    /stojánek na pastelky, tužky a fixy/,
  );
});
