import { brand, seller } from "../assets/js/site.mjs";
import {
  brandDescription,
  homeFaqs,
  personalizedProducts,
} from "../assets/js/loomos-copy.mjs";
import {
  CATEGORY_LABEL,
  isCandle,
  isPrint3d,
  isSuncatcher,
} from "../assets/js/catalog.mjs";
import { builtinPhotos, esc } from "../assets/js/ui.mjs";
import { returnPolicy, shippingDetails } from "../assets/js/merchant.mjs";

export const ogImage = {
  path: "/assets/img/og-image.jpg",
  width: 1200,
  height: 630,
  alt: "Ilustrační sójová svíčka LOOMOS v čirém skle s dřevěným knotem",
};
const printOgImage = {
  path: "/assets/img/klicenka-valentynka-bocni.webp",
  width: 900,
  height: 450,
  alt: "Ilustrační návrh růžové klíčenky LOOMOS se jménem",
  type: "image/webp",
};
const pencilOgImage = {
  path: "/assets/img/pastelkovnik-foto-c7ace525.webp",
  width: 1200,
  height: 900,
  alt: "Modrý pastelkovník Dominik a tyrkysový pastelkovník Daniel – foto s AI úpravou",
  type: "image/webp",
};
const pageImage = (page) =>
  page === "pencil"
    ? pencilOgImage
    : ["home", "print3d", "print3d-custom", "keychain"].includes(page)
      ? printOgImage
      : ogImage;
const privatePages = new Set([
  "cart",
  "checkout",
  "admin",
  "notfound",
  "account",
  "reset",
  "order",
  "workshop",
  "withdrawal",
  "product-template",
  "review",
]);
const titles = {
  home: "LOOMOS | Dárky se jménem, lapače slunce a sójové svíčky",
  shop: "Vonné sójové svíčky s dřevěným knotem | LOOMOS",
  wholesale: "Spolupráce a zakázková tvorba | LOOMOS",
  suncatchers: "Duhové lapače slunce na okno – samolepky | LOOMOS",
  "gifts-her": "Dárek pro ni — vonné svíčky pro ženy | LOOMOS",
  "gifts-him": "Dárek pro něj — pánské vonné svíčky | LOOMOS",
  inquiry: "Lapač slunce na přání s vaším motivem | LOOMOS",
  print3d: "3D tisk – personalizované dárky a dekorace | LOOMOS",
  "print3d-custom": "3D tisk na zakázku Nový Jičín – figurky i díly | LOOMOS",
  keychain: "Klíčenka s vlastním jménem na přání – 3D tisk | LOOMOS",
  pencil: "Pastelkovník se jménem – stojánek na pastelky | LOOMOS",
  cart: "Váš košík | LOOMOS",
  checkout: "Dokončení objednávky | LOOMOS",
  admin: "Administrace | LOOMOS",
  notfound: "Stránka nenalezena | LOOMOS",
  account: "Můj účet | LOOMOS",
  reset: "Obnovení hesla | LOOMOS",
  order: "Vaše objednávka | LOOMOS",
  workshop: "Dílnička | LOOMOS",
  "product-template": "LOOMOS",
  review: "Hodnocení nákupu | LOOMOS",
  withdrawal: "Odstoupení od smlouvy | LOOMOS",
  terms: "Obchodní podmínky | LOOMOS",
  privacy: "Ochrana osobních údajů a cookies | LOOMOS",
  safety: "Složení a bezpečnost svíček | LOOMOS",
  blog: "Blog — péče o svíčky, tipy a rady | LOOMOS",
};
const descriptions = {
  blog: "Blog LOOMOS: jak pečovat o sójové svíčky s dřevěným knotem, nejčastější chyby a jak je opravit, tipy a nahlédnutí do dílny.",
  safety:
    "Z čeho jsou svíčky LOOMOS, jaké vonné oleje používám, co znamenají látky a varování na etiketě a jak svíčku používat bezpečně.",
  shop: "Ručně vyráběné vonné sójové svíčky ve skle s praskajícím dřevěným knotem. Vyberte si vůni i velikost. Česká výroba LOOMOS.",
  inquiry:
    "Lapač slunce na přání s vaším pejskem, kočičkou nebo jiným motivem podle fotky. Kruh 15 cm, od 299 Kč. Pošlete mi obrázek a já se ozvu s návrhem.",
  print3d:
    "Personalizované dárky z 3D tisku: klíčenky se jménem, pastelkovníky, figurky a dekorace. Vyberte vlastní provedení nebo poptejte tisk na míru.",
  "print3d-custom":
    "Zakázkový 3D tisk u Nového Jičína, zasílám po celé ČR. Figurky, dekorace i náhradní díly až ve 4 barvách. Pošlete fotku, model či nápad a zjistěte cenu.",
  keychain: `Navrhněte si klíčenku na klíče, batoh či aktovku. Vlastní jméno, písmo, dvě barvy a náhled před objednáním. Od ${Math.min(...personalizedProducts.keychain.options.map((o) => o.price))} Kč.`,
  pencil: `Stojánek na pastelky, tužky a fixy s vlastním jménem. Vyberte dvě barvy a počet přihrádek. ${personalizedProducts.pencil.options.map((o) => `${o.name} ${o.price} Kč`).join(", ")}.`,
  "gifts-her":
    "Tip na dárek pro ni: ručně vyráběné sójové svíčky s vanilkovými, květinovými i svěžími vůněmi. Pro ženu, přítelkyni i mámu k Vánocům nebo narozeninám.",
  "gifts-him":
    "Tip na dárek pro něj: pánské sójové svíčky s dřevěným knotem — cedr, pačuli, ambra, mořské tóny. Pro muže, přítele i tátu k Vánocům nebo narozeninám.",
  suncatchers:
    "Duhová samolepka na okno neboli lapač slunce. Vyberte motiv ze speciální fólie, která v přímém slunci vytváří barevné duhy. Bez lepidla.",
  wholesale:
    "Máte zájem o spolupráci s LOOMOS nebo vlastní nápad? Napište mi a domluvíme se osobně.",
  terms:
    "Obchodní podmínky e-shopu LOOMOS: objednávka, platba převodem s QR kódem, doprava Zásilkovnou, odstoupení od smlouvy a reklamace.",
  privacy:
    "Jak LOOMOS zpracovává osobní údaje zákazníků, jaké používá cookies a jak můžete uplatnit svá práva podle GDPR.",
};
const crumbs = {
  shop: "Svíčky",
  wholesale: "Spolupráce",
  suncatchers: "Lapače slunce",
  "gifts-her": "Dárek pro ni",
  inquiry: "Lapač slunce na přání",
  print3d: "3D tisk",
  "print3d-custom": "Na zakázku",
  keychain: "Klíčenka se jménem",
  pencil: "Pastelkovník se jménem",
  "gifts-him": "Dárek pro něj",
  terms: "Obchodní podmínky",
  privacy: "Ochrana osobních údajů",
  safety: "Složení a bezpečnost",
  blog: "Blog",
};
const shorten = (text, max) =>
  text.length <= max
    ? text
    : text.slice(0, text.lastIndexOf(" ", max - 1)).replace(/[,.;:]$/, "") +
      "…";
// index.html files become their folder ("/", "/blog/"), other pages lose ".html".
export const publicPath = (file) =>
  "/" + file.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
export function metadata({
  page,
  product,
  post,
  siteUrl,
  indexable,
  file,
  products,
}) {
  const path = publicPath(file);
  const canonical = new URL(path, siteUrl).href;
  const title = product
    ? `${product.name} — ${isCandle(product) ? "vonná sójová svíčka" : isPrint3d(product) ? "3D tisk" : "lapač slunce na okno"} | LOOMOS`
    : post
      ? `${post.title} | LOOMOS`
      : titles[page];
  const description = product
    ? shorten(product.description, 158)
    : post?.description || descriptions[page] || brandDescription;
  const robots =
    indexable && !privatePages.has(page)
      ? "index,follow,max-image-preview:large"
      : "noindex,follow";
  const organization = {
    "@type": "Organization",
    "@id": `${siteUrl}/#organization`,
    name: brand.name,
    url: siteUrl + "/",
    logo: {
      "@type": "ImageObject",
      url: siteUrl + "/assets/img/favicon-512.png",
    },
    email: brand.email,
    telephone: seller.phone,
    description: brandDescription,
    legalName: seller.name,
    identifier: { "@type": "PropertyValue", name: "IČO", value: seller.ico },
    address: {
      "@type": "PostalAddress",
      streetAddress: seller.street,
      postalCode: seller.zip,
      addressLocality: seller.city,
      addressCountry: "CZ",
    },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      email: brand.email,
      telephone: seller.phone,
      availableLanguage: ["cs"],
    },
  };
  const website = {
    "@type": "WebSite",
    "@id": siteUrl + "/#website",
    url: siteUrl + "/",
    name: brand.name,
    inLanguage: brand.language,
    publisher: { "@id": organization["@id"] },
  };
  const webPage = {
    "@type":
      page === "shop" || page === "blog"
        ? "CollectionPage"
        : page === "home"
          ? "WebPage"
          : product
            ? "ItemPage"
            : "WebPage",
    "@id": canonical + "#webpage",
    url: canonical,
    name: title,
    description,
    inLanguage: brand.language,
    isPartOf: { "@id": website["@id"] },
    about: { "@id": organization["@id"] },
  };
  const personal = personalizedProducts[page];
  const share =
    product && builtinPhotos(product).length
      ? {
          path: builtinPhotos(product)[0],
          type: "image/webp",
          alt: product.name,
          width: 960,
          height: isCandle(product) ? 960 : 1280,
        }
      : pageImage(page);
  webPage.primaryImageOfPage = {
    "@type": "ImageObject",
    url: new URL(share.path, siteUrl).href,
    width: share.width,
    height: share.height,
  };
  const graph = [organization, website, webPage];
  if (page === "home" || personal)
    graph.push({
      "@type": "FAQPage",
      "@id": canonical + (personal ? "#produkt-otazky" : "#otazky"),
      inLanguage: brand.language,
      mainEntity: (personal?.faqs || homeFaqs).map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: { "@type": "Answer", text: f.answer },
      })),
    });
  if (personal) {
    // One configurable item, no separately addressable variants. AggregateOffer
    // honestly describes the price range without stating unsupported stock levels.
    const prices = personal.options.map((o) => o.price);
    graph.push({
      "@type": "Product",
      "@id": canonical + "#product",
      name: personal.name,
      description: personal.description,
      url: canonical,
      sku: path.slice(1),
      category: personal.category,
      image: [
        {
          "@type": "ImageObject",
          url: new URL(share.path, siteUrl).href,
          caption: share.alt,
          width: share.width,
          height: share.height,
        },
      ],
      brand: { "@type": "Brand", name: brand.name },
      manufacturer: { "@id": organization["@id"] },
      ...(personal.material ? { material: personal.material } : {}),
      offers: {
        "@type": "AggregateOffer",
        url: canonical,
        priceCurrency: "CZK",
        lowPrice: Math.min(...prices),
        highPrice: Math.max(...prices),
        offerCount: prices.length,
        seller: { "@id": organization["@id"] },
        shippingDetails: shippingDetails(Math.min(...prices)),
        // Made to the customer's specification: no return without reason (§ 1837 OZ).
        hasMerchantReturnPolicy: returnPolicy(true),
      },
    });
    webPage["@type"] = "ItemPage";
    webPage.mainEntity = { "@id": canonical + "#product" };
  }
  if (page === "print3d-custom") {
    graph.push({
      "@type": "Service",
      "@id": canonical + "#service",
      name: "3D tisk na zakázku",
      serviceType: "Zakázkový 3D tisk",
      description,
      provider: { "@id": organization["@id"] },
      url: canonical,
      areaServed: { "@type": "Country", name: "Česká republika" },
    });
    webPage.mainEntity = { "@id": canonical + "#service" };
  }
  const listed = {
    shop: isCandle,
    suncatchers: isSuncatcher,
    print3d: isPrint3d,
  }[page];
  if (listed && (products.some(listed) || page === "print3d")) {
    const entries = [
      ...(page === "print3d"
        ? Object.entries(personalizedProducts).map(([type, info]) => ({
            name: info.name,
            url:
              siteUrl +
              (type === "keychain"
                ? "/klicenka-na-prani"
                : "/pastelkovnik-na-prani"),
          }))
        : []),
      ...products
        .filter(listed)
        .map((p) => ({ name: p.name, url: siteUrl + "/produkty/" + p.id })),
    ];
    graph.push({
      "@type": "ItemList",
      "@id": canonical + "#nabidka",
      numberOfItems: entries.length,
      itemListElement: entries.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: p.name,
        url: p.url,
      })),
    });
  }
  if (product) {
    // Price, availability and rating are added when the page is served (src/server/product-schema.js).
    graph.push({
      "@type": "Product",
      "@id": canonical + "#product",
      name: product.name,
      description: product.description,
      url: canonical,
      sku: product.id,
      category: isCandle(product)
        ? "Vonné svíčky"
        : CATEGORY_LABEL[product.category],
      // Real photos only; a candle without its own photo falls back to the brand candle photo.
      ...(builtinPhotos(product).length
        ? { image: builtinPhotos(product).map((src) => siteUrl + src) }
        : isCandle(product)
          ? {
              image: [
                siteUrl + "/assets/img/candle-1536.webp",
                siteUrl + ogImage.path,
              ],
            }
          : {}),
      brand: { "@type": "Brand", name: brand.name },
      ...(isCandle(product)
        ? {
            manufacturer: { "@id": organization["@id"] },
            material: "Sójový vosk; čiré sklo; dřevěný knot",
          }
        : {}),
      additionalProperty: isPrint3d(product)
        ? product.size
          ? [
              {
                "@type": "PropertyValue",
                name: "Velikost",
                value: product.size,
              },
            ]
          : []
        : !isCandle(product)
          ? [
              ...(product.size
                ? [
                    {
                      "@type": "PropertyValue",
                      name: "Velikost",
                      value: product.size,
                    },
                  ]
                : []),
              {
                "@type": "PropertyValue",
                name: "Uchycení",
                value: "Statické přilnutí, bez lepidla",
              },
            ]
          : [
              {
                "@type": "PropertyValue",
                name: "Velikosti",
                value: product.variants?.length
                  ? product.variants
                      .map((v) =>
                        v.detail ? `${v.name} (${v.detail})` : v.name,
                      )
                      .join(", ")
                  : "Malá, velká",
              },
              ...(isCandle(product)
                ? [
                    {
                      "@type": "PropertyValue",
                      name: "Vonné tóny",
                      value: product.notes,
                    },
                  ]
                : []),
              ...(product.pyramid
                ? Object.entries({
                    "Hlava vůně": product.pyramid.top,
                    "Srdce vůně": product.pyramid.heart,
                    "Základ vůně": product.pyramid.base,
                  })
                    .filter(([, value]) => value)
                    .map(([name, value]) => ({
                      "@type": "PropertyValue",
                      name,
                      value,
                    }))
                : []),
            ],
    });
    webPage.mainEntity = { "@id": canonical + "#product" };
  }
  if (post) {
    graph.push({
      "@type": "BlogPosting",
      "@id": canonical + "#article",
      headline: post.title,
      description: post.description,
      url: canonical,
      datePublished: post.published,
      dateModified: post.updated || post.published,
      inLanguage: brand.language,
      image: [siteUrl + post.image + "-960.webp"],
      author: {
        "@type": "Person",
        name: seller.name,
        url: siteUrl + "/#pribeh",
        worksFor: { "@id": organization["@id"] },
      },
      publisher: { "@id": organization["@id"] },
      mainEntityOfPage: { "@id": webPage["@id"] },
    });
    webPage.mainEntity = { "@id": canonical + "#article" };
  }
  if (page !== "home" && !privatePages.has(page)) {
    const items = [{ name: "Domů", item: siteUrl + "/" }];
    if (["keychain", "print3d-custom", "pencil"].includes(page))
      items.push({ name: "3D tisk", item: siteUrl + "/3d-tisk" });
    if (post) items.push({ name: "Blog", item: siteUrl + "/blog/" });
    if (product)
      items.push(
        isCandle(product)
          ? { name: "Svíčky", item: siteUrl + "/obchod" }
          : isPrint3d(product)
            ? { name: "3D tisk", item: siteUrl + "/3d-tisk" }
            : { name: "Lapače slunce", item: siteUrl + "/lapace-slunce" },
      );
    items.push({
      name: product?.name || post?.title || crumbs[page] || title,
      item: canonical,
    });
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: items.map((x, i) => ({
        "@type": "ListItem",
        position: i + 1,
        ...x,
      })),
    });
  }
  const json = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph,
  })
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
  return { title, description, canonical, robots, json, share };
}
export function renderHead({
  meta,
  page,
  script,
  preload = [],
  stylesheet,
  live = false,
}) {
  const privatePage = privatePages.has(page);
  const share = meta.share || pageImage(page);
  const image = new URL(share.path, meta.canonical).href;
  return `<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(meta.title)}</title><meta name="description" content="${esc(meta.description)}">
<meta name="robots" content="${meta.robots}"><meta name="author" content="LOOMOS"><meta name="format-detection" content="telephone=no"><meta name="theme-color" content="#171614"><meta name="color-scheme" content="dark"><meta name="shop-live" content="${live ? "1" : "0"}">
<link rel="canonical" href="${esc(meta.canonical)}">
<meta property="og:locale" content="cs_CZ"><meta property="og:site_name" content="LOOMOS"><meta property="og:type" content="${["product", "keychain", "pencil"].includes(page) ? "product" : page === "blog-post" ? "article" : "website"}"><meta property="og:title" content="${esc(meta.title)}"><meta property="og:description" content="${esc(meta.description)}"><meta property="og:url" content="${esc(meta.canonical)}"><meta property="og:image" content="${image}"><meta property="og:image:type" content="${share.type || "image/jpeg"}"><meta property="og:image:alt" content="${share.alt}"><meta property="og:image:width" content="${share.width}"><meta property="og:image:height" content="${share.height}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(meta.title)}"><meta name="twitter:description" content="${esc(meta.description)}"><meta name="twitter:image" content="${image}"><meta name="twitter:image:alt" content="${share.alt}">
<link rel="icon" href="/assets/img/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="48x48" href="/assets/img/favicon-48.png"><link rel="apple-touch-icon" sizes="180x180" href="/assets/img/favicon-180.png"><link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/lora.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/assets/fonts/eb-garamond.woff2" as="font" type="font/woff2" crossorigin>
${page === "home" ? '<link rel="preload" as="image" href="/assets/img/klicenka-valentynka-bocni.webp" fetchpriority="high">' : ""}
<link rel="stylesheet" href="${stylesheet}"><script type="module" src="${script}"></script>${preload.map((chunk) => `<link rel="modulepreload" href="${chunk}">`).join("")}
${privatePage ? "" : `<script type="application/ld+json">${meta.json}</script>`}
</head>`;
}
