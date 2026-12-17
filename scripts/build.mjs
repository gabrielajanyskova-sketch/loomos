import { build as bundle } from "esbuild";
import { promises as fs } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { metadata, renderHead, publicPath } from "./seo.mjs";
import {
  productCard,
  asTopLevel,
  renderHeader,
  renderFooter,
  renderProductDetail,
  renderRelated,
  customSuncatcherCard,
  renderFAQ,
  safetyTable,
  esc,
  builtinPhotos,
} from "../assets/js/ui.mjs";
import {
  validateCatalog,
  isCandle,
  isPrint3d,
  isSuncatcher,
  giftFor,
} from "../assets/js/catalog.mjs";
import { withSafety } from "../assets/js/safety.mjs";
import { brand, seller } from "../assets/js/site.mjs";
import {
  brandDescription,
  homeFaqs,
  candleFaqs,
  personalizedProducts,
} from "../assets/js/loomos-copy.mjs";
import {
  FREE_SHIPPING_FROM,
  MEMBER_DISCOUNT_PERCENT,
} from "../assets/js/pricing.mjs";
import { termsPdf } from "./terms-pdf.mjs";
import { posts, postDate } from "../assets/js/blog.mjs";

export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const output = path.join(root, "dist");
const configured = new URL(process.env.SITE_URL || brand.url);
if (
  configured.protocol !== "https:" ||
  configured.username ||
  configured.password ||
  configured.search ||
  configured.hash ||
  configured.pathname !== "/"
)
  throw Error("SITE_URL musí být HTTPS origin bez cesty.");
const siteUrl = configured.origin;
// Cloudflare only lets the dashboard hold secrets for this project, so the production build
// on branch main takes its settings from env.production.vars in wrangler.jsonc.
if (process.env.CF_PAGES === "1" && process.env.CF_PAGES_BRANCH === "main") {
  const config = JSON.parse(
    (await fs.readFile(path.join(root, "wrangler.jsonc"), "utf8"))
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/,(\s*[}\]])/g, "$1"),
  );
  for (const [key, value] of Object.entries(config.env?.production?.vars || {}))
    process.env[key] ??= value;
}
const indexable = process.env.SITE_INDEXABLE === "1";
const live = process.env.SHOP_LIVE === "1";
const products = withSafety(
  validateCatalog(
    JSON.parse(
      await fs.readFile(path.join(root, "data/products.json"), "utf8"),
    ),
  ).filter((p) => p.active),
  JSON.parse(await fs.readFile(path.join(root, "data/labels.json"), "utf8")),
);

async function write(file, content) {
  const dest = path.join(output, file);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, content);
}
function slot(html, id, content) {
  const expression = new RegExp(`(<div\\s+id="${id}"[^>]*>)[\\s\\S]*?(</div>)`);
  if (!expression.test(html)) throw Error(`Chybí místo pro ${id}`);
  return html.replace(expression, (_, open, close) => open + content + close);
}
function cleanLinks(html) {
  return html.replace(/(href="[^"?#]*)\.html(?=["?#])/g, "$1");
}

const picture = (base, alt, sizes, eager = false) =>
  `<picture><source srcset="${base}-480.webp 480w, ${base}-960.webp 960w" sizes="${sizes}" type="image/webp"><img src="${base}-960.webp" alt="${esc(alt)}" width="960" height="960" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></picture>`;
const postMeta = (post) =>
  `<time datetime="${post.published}">${postDate(post.published)}</time> · čtení na ${post.minutes} minut`;
const blogCard = (post) =>
  `<article class="blog-card"><a href="/blog/${post.slug}"><div class="blog-card-photo">${picture(post.image, post.imageAlt, "(max-width: 700px) 100vw, 400px")}</div><div class="blog-card-body"><p class="blog-meta">${postMeta(post)}</p><h2>${esc(post.title)}</h2><p>${esc(post.excerpt)}</p><span class="text-link">Číst článek →</span></div></a></article>`;
const postHeader = (post) =>
  `<div class="eyebrow">BLOG · PÉČE O SVÍČKY</div><h1>${post.heading}</h1><p class="blog-meta">${postMeta(post)}</p><figure class="article-photo">${picture(post.image, post.imageAlt, "(max-width: 860px) 100vw, 820px", true)}</figure>`;

await fs.rm(output, { recursive: true, force: true });
await fs.mkdir(output, { recursive: true });
const js = await bundle({
  absWorkingDir: root,
  entryPoints: [
    "assets/js/store.js",
    "assets/js/admin.js",
    "assets/js/workshop.js",
  ],
  outdir: "dist/assets/js",
  entryNames: "[name]-[hash]",
  bundle: true,
  // Shared code and the configurators (loaded with import()) become separate chunks, so
  // ordinary pages do not download the font and geometry libraries of the configurators.
  splitting: true,
  chunkNames: "chunk-[hash]",
  minify: true,
  format: "esm",
  target: ["es2020"],
  metafile: true,
  legalComments: "none",
});
// Fonts get a content hash in their name, so they can be cached forever and a new version
// is downloaded right away.
const fonts = new Map();
for (const name of await fs.readdir(path.join(root, "assets/fonts")))
  if (name.endsWith(".woff2")) {
    const data = await fs.readFile(path.join(root, "assets/fonts", name));
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 10);
    const hashed = name.replace(/\.woff2$/, `-${hash}.woff2`);
    fonts.set(`/assets/fonts/${name}`, `/assets/fonts/${hashed}`);
    await write(`assets/fonts/${hashed}`, data);
  }
const withFonts = (text) =>
  text.replace(
    /\/assets\/fonts\/[a-z0-9-]+\.woff2/g,
    (url) => fonts.get(url) || url,
  );
const css = await bundle({
  absWorkingDir: root,
  entryPoints: ["assets/css/store.css"],
  plugins: [
    {
      name: "hashed-fonts",
      setup(build) {
        build.onLoad({ filter: /\.css$/ }, async (args) => ({
          contents: withFonts(await fs.readFile(args.path, "utf8")),
          loader: "css",
        }));
      },
    },
  ],
  outdir: "dist/assets/css",
  entryNames: "[name]-[hash]",
  minify: true,
  bundle: true,
  external: ["/assets/*"],
  metafile: true,
});
const entry = (result, name) =>
  "/" +
  Object.keys(result.metafile.outputs)
    .find((file) => result.metafile.outputs[file].entryPoint === name)
    .replace(/^dist\//, "");
const scripts = {
  public: entry(js, "assets/js/store.js"),
  admin: entry(js, "assets/js/admin.js"),
  workshop: entry(js, "assets/js/workshop.js"),
};
// Chunks an entry imports statically (transitively): preloaded in <head>, so the browser
// fetches them together with the entry instead of one round trip later.
const staticChunks = (script, seen = new Set()) => {
  for (const { path: chunk, kind } of js.metafile.outputs["dist" + script]
    ?.imports || [])
    if (kind === "import-statement" && !seen.has("/" + chunk.slice(5))) {
      seen.add("/" + chunk.slice(5));
      staticChunks("/" + chunk.slice(5), seen);
    }
  return [...seen];
};
const stylesheet = entry(css, "assets/css/store.css");
for (const dir of ["img", "fonts"])
  for (const name of await fs.readdir(path.join(root, "assets", dir))) {
    if (
      !(
        /\.(webp|ico)$/.test(name) ||
        (name.startsWith("favicon-") && name.endsWith(".png")) ||
        name.endsWith("-LICENSE.txt") ||
        name === "og-image.jpg" ||
        name === "logo-print.svg" ||
        name === "email-logo.png" ||
        name === "icons.svg" ||
        /^carrier-[a-z-]+\.svg$/.test(name)
      )
    )
      continue;
    await write(
      `assets/${dir}/${name}`,
      await fs.readFile(path.join(root, "assets", dir, name)),
    );
  }
for (const name of await fs.readdir(path.join(root, "assets/img/pikto")))
  if (name.endsWith(".svg"))
    await write(
      `assets/img/pikto/${name}`,
      await fs.readFile(path.join(root, "assets/img/pikto", name)),
    );
for (const name of await fs.readdir(path.join(root, "assets/fonts/keychain"))) {
  if (name.endsWith(".ttf") || name.endsWith("-LICENSE.txt"))
    await write(
      "assets/fonts/keychain/" + name.replace(/\.ttf$/, "-v1.ttf"),
      await fs.readFile(path.join(root, "assets/fonts/keychain", name)),
    );
}
await write("data/products.json", JSON.stringify(products));
// Terms as PDF: downloadable and attached to every order confirmation.
await write("obchodni-podminky.pdf", await termsPdf(root));
const pages = [
  ["index.html", "home"],
  ["obchod.html", "shop"],
  ["velkoobchod.html", "wholesale"],
  ["lapace-slunce.html", "suncatchers"],
  ["darek-pro-ni.html", "gifts-her"],
  ["darek-pro-nej.html", "gifts-him"],
  ["poptavka.html", "inquiry"],
  ["3d-tisk.html", "print3d"],
  ["3d-tisk-na-zakazku.html", "print3d-custom"],
  ["klicenka-na-prani.html", "keychain"],
  ["pastelkovnik-na-prani.html", "pencil"],
  ["recenze.html", "review"],
  ["kosik.html", "cart"],
  ["pokladna.html", "checkout"],
  ["admin/index.html", "admin"],
  ["dilnicka/index.html", "workshop"],
  ["ucet.html", "account"],
  ["obnova-hesla.html", "reset"],
  ["objednavka.html", "order"],
  ["obchodni-podminky.html", "terms"],
  ["ochrana-osobnich-udaju.html", "privacy"],
  ["slozeni-a-bezpecnost.html", "safety"],
  ["odstoupeni.html", "withdrawal"],
  ["blog/index.html", "blog"],
  ...posts.map((post) => [`blog/${post.slug}.html`, "blog-post", null, post]),
  ...products.map((p) => [`produkty/${p.id}.html`, "product", p]),
  // Template for products added in admin (served by functions/produkty/[id].js).
  ["produkty/_sablona.html", "product-template"],
];
const sitemap = [];
// <lastmod> from Git: the last commit of the page's source files. A shallow clone would
// date every page to the newest commit, so lastmod is left out there rather than wrong.
const git = (...args) => {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
};
// Cloudflare Pages builds from a shallow clone: fetch the history there first (a few
// seconds). If that fails, the sitemap is built without lastmod as before.
if (
  process.env.CF_PAGES === "1" &&
  git("rev-parse", "--is-shallow-repository") === "true"
)
  try {
    execFileSync("git", ["fetch", "--quiet", "--unshallow"], {
      cwd: root,
      stdio: "ignore",
      timeout: 60_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
  } catch {
    console.log("Sitemap: Git history unavailable, lastmod left out.");
  }
const fullHistory = git("rev-parse", "--is-shallow-repository") === "false";
const lastChange = (...files) =>
  fullHistory
    ? files
        .map((f) => git("log", "-1", "--format=%cs", "--", f))
        .filter(Boolean)
        .sort()
        .at(-1)
    : undefined;
const usesCatalog = new Set([
  "home",
  "shop",
  "suncatchers",
  "print3d",
  "product",
  "gifts-her",
  "gifts-him",
]);
for (const [file, page, product, post] of pages) {
  // A product without its own page file is built from produkty/_sablona.html.
  let html = await fs
    .readFile(path.join(root, file), "utf8")
    .catch(async (error) => {
      if (page !== "product" || error.code !== "ENOENT") throw error;
      return (
        await fs.readFile(path.join(root, "produkty/_sablona.html"), "utf8")
      )
        .replace("__PRODUCT_ID__", product.id)
        .replace(
          "<title>Sójová svíčka — LOOMOS</title>",
          `<title>${esc(product.name)} — LOOMOS</title>`,
        );
    });
  if (product && isSuncatcher(product))
    html = html.replace(
      '<a href="/obchod.html">Svíčky</a>',
      '<a href="/lapace-slunce.html">Lapače slunce</a>',
    );
  if (product && isPrint3d(product))
    html = html.replace(
      '<a href="/obchod.html">Svíčky</a>',
      '<a href="/3d-tisk.html">3D tisk</a>',
    );
  html = html.replace(/<head>[\s\S]*?<\/head>/, () =>
    renderHead({
      meta: metadata({
        page,
        product,
        post,
        siteUrl,
        indexable,
        file,
        products,
      }),
      page,
      script:
        page === "admin"
          ? scripts.admin
          : page === "workshop"
            ? scripts.workshop
            : scripts.public,
      preload: staticChunks(
        page === "admin"
          ? scripts.admin
          : page === "workshop"
            ? scripts.workshop
            : scripts.public,
      ),
      stylesheet,
      live,
    }),
  );
  if (!["admin", "workshop"].includes(page)) {
    // Sun catcher product pages highlight "Lapače slunce" in the menu, not "Svíčky".
    const navPage =
      product && isSuncatcher(product)
        ? "suncatchers"
        : product && isPrint3d(product)
          ? "print3d"
          : page;
    html = slot(html, "site-header", renderHeader(navPage, { live }));
    html = slot(html, "site-footer", renderFooter());
    if (page === "home") {
      html = html.replace(
        /(<section[^>]*id="otazky"[^>]*>)[\s\S]*?(<\/section>)/,
        (_, open, close) => open + renderFAQ(homeFaqs) + close,
      );
    }
    if (personalizedProducts[page]) {
      html = html.replace(
        /(<section[^>]*id="produkt-otazky"[^>]*>)[\s\S]*?(<\/section>)/,
        (_, open, close) =>
          open + renderFAQ(personalizedProducts[page].faqs) + close,
      );
    }
    if (page === "shop") {
      html = html.replace(
        /(<section[^>]*id="svicky-otazky"[^>]*>)[\s\S]*?(<\/section>)/,
        (_, open, close) => open + renderFAQ(candleFaqs) + close,
      );
      html = slot(
        html,
        "shop-products",
        asTopLevel(products.filter(isCandle).map(productCard).join("")),
      );
      html = html.replace(/(<p id="product-count"[^>]*>).*?(<\/p>)/, "$1$2");
    }
    if (page === "gifts-her" || page === "gifts-him")
      html = slot(
        html,
        "gift-products",
        asTopLevel(
          products
            .filter(
              (p) =>
                isCandle(p) &&
                giftFor(p, page === "gifts-her" ? "pro-ni" : "pro-nej"),
            )
            .map(productCard)
            .join(""),
        ),
      );
    if (page === "print3d") {
      const list = products.filter(isPrint3d);
      if (list.length) {
        html = slot(html, "print3d-products", list.map(productCard).join(""));
        html = html.replace(
          /(<section\s+id="hotove-vyrobky"[^>]*?)\s+hidden(\s*>)/,
          "$1$2",
        );
      }
    }
    if (page === "suncatchers") {
      const list = products.filter(isSuncatcher);
      if (list.length)
        html = slot(
          html,
          "suncatcher-products",
          asTopLevel(list.map(productCard).join("") + customSuncatcherCard()),
        );
    }
    if (page === "blog")
      html = slot(html, "blog-list", posts.map(blogCard).join(""));
    if (post) html = slot(html, "post-header", postHeader(post));
    if (page === "safety")
      html = slot(html, "safety-table", safetyTable(products.filter(isCandle)));
    if (product) {
      html = slot(html, "product-detail", renderProductDetail(product));
      html = slot(html, "product-related", renderRelated(product, products));
      html = html.replace(
        '<span id="product-breadcrumb"></span>',
        `<span id="product-breadcrumb">${esc(product.name)}</span>`,
      );
    }
  }
  await write(file, withFonts(cleanLinks(html)));
  if (
    [
      "home",
      "shop",
      "wholesale",
      "suncatchers",
      "gifts-her",
      "gifts-him",
      "inquiry",
      "print3d",
      "print3d-custom",
      "keychain",
      "pencil",
      "product",
      "terms",
      "privacy",
      "safety",
      "blog",
      "blog-post",
    ].includes(page)
  )
    sitemap.push({
      url: new URL(publicPath(file), siteUrl).href,
      lastmod: post
        ? post.updated || post.published
        : lastChange(
            file,
            ...(product ? ["produkty/_sablona.html"] : []),
            ...(usesCatalog.has(page) ? ["data/products.json"] : []),
          ),
      images: product
        ? builtinPhotos(product).map((src) => new URL(src, siteUrl).href)
        : [],
    });
}
const notFoundMeta = metadata({
  page: "notfound",
  siteUrl,
  indexable: false,
  file: "404.html",
  products,
});
await write(
  "404.html",
  withFonts(
    cleanLinks(
      `<!doctype html><html lang="cs">${renderHead({ meta: notFoundMeta, page: "notfound", script: scripts.public, preload: staticChunks(scripts.public), stylesheet, live })}<body data-page="notfound"><div id="site-header">${renderHeader("notfound", { live })}</div><main id="main" class="container page-main empty-state"><h1>Tahle stránka tu není.</h1><p>Zkuste moji aktuální nabídku.</p><a class="button" href="/">Zpět na úvod →</a></main><div id="site-footer">${renderFooter()}</div><div id="toast" role="status"></div></body></html>`,
    ),
  ),
);
await write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${sitemap.map(({ url, lastmod, images }) => `<url><loc>${esc(url)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}${images.map((src) => `<image:image><image:loc>${esc(src)}</image:loc></image:image>`).join("")}</url>`).join("\n")}\n</urlset>\n`,
);
await write(
  "robots.txt",
  `User-agent: *\nAllow: /\nAllow: /api/img\nAllow: /api/feed/\nDisallow: /admin\nDisallow: /dilnicka\nDisallow: /api/\nDisallow: /kosik\nDisallow: /pokladna\nDisallow: /ucet\nDisallow: /obnova-hesla\nDisallow: /objednavka\n${indexable ? `Sitemap: ${siteUrl}/sitemap.xml\n` : "# Indexace není zapnutá; stránky mají noindex.\n"}`,
);
await write(
  "llms.txt",
  `# LOOMOS

> ${brandDescription}

${
  live
    ? `E-shop LOOMOS je v provozu: objednávky přijímám a odesílám po celé České republice.`
    : `E-shop je ve fázi přípravy. Platby a skutečné objednávky nejsou spuštěné.`
}

## Kdo za LOOMOS stojí
- ${seller.name}, ruční výroba ve Starojické Lhotě (okres Nový Jičín). IČO ${seller.ico}, neplátce DPH.
- Kontakt: ${brand.email}, ${seller.phoneDisplay}

## Ověřené informace
- 3D tisk: klíčenky se jménem a zakázkové výrobky (PLA, PETG, ABS, ASA, TPU, vícebarevný tisk). Pastelkovníky se jménem: 3 přihrádky 349 Kč, 4 přihrádky 399 Kč.
- Svíčky: sójový vosk, čiré sklo, dřevěný knot, vonné oleje z Velké Británie s certifikátem IFRA.
- Malá svíčka: sklenice 20 cl, cca 180 g vosku, křížový dřevěný knot, hoří orientačně ±50 h. Velká svíčka: sklenice 30 cl, cca 220 g vosku, plochý dřevěný knot, hoří orientačně ±60 h.
- Lapače slunce: nálepky na okno z duhové fólie; od 2 kusů nižší cena za kus, motivy lze kombinovat. Lapač na přání podle fotky.
- Platba převodem s QR kódem. U běžného zboží odeslání zpravidla do 5 pracovních dnů po zaplacení, personalizované klíčenky a pastelkovníky vyrábím do 5 pracovních dnů od platby a schválení návrhu (přeprava navíc). U jiných individuálních zakázek se termín sjedná před uzavřením smlouvy.
- Doprava: Zásilkovna, Balíkovna, osobní odběr; od ${FREE_SHIPPING_FROM} Kč zdarma. Registrovaní zákazníci mají ${MEMBER_DISCOUNT_PERCENT} % slevu.

## Stránky
- [Úvod a časté otázky](${siteUrl}/)
- [3D tisk — hotové výrobky a zakázky](${siteUrl}/3d-tisk)
- [Klíčenky se jménem](${siteUrl}/klicenka-na-prani)
- [Pastelkovníky se jménem](${siteUrl}/pastelkovnik-na-prani)
- [3D tisk na zakázku](${siteUrl}/3d-tisk-na-zakazku)
- [Lapače slunce — duhové nálepky na okno](${siteUrl}/lapace-slunce)
- [Lapač slunce na přání podle fotky](${siteUrl}/poptavka)
- [Polepy a potisky — připravuji](${siteUrl}/#polepy)
- [Sójové svíčky](${siteUrl}/obchod)
- [Dárek pro ni](${siteUrl}/darek-pro-ni)
- [Dárek pro něj](${siteUrl}/darek-pro-nej)
- [Složení a bezpečnost svíček](${siteUrl}/slozeni-a-bezpecnost)
- [Obchodní podmínky (doprava, platba, reklamace)](${siteUrl}/obchodni-podminky)
- [Spolupráce](${siteUrl}/velkoobchod)

## Blog
${posts.map((p) => `- [${p.title}](${siteUrl}/blog/${p.slug}): ${p.description}`).join("\n")}

## Vůně svíček
${products
  .filter(isCandle)
  .map(
    (p) =>
      `- [${p.name}](${siteUrl}/produkty/${p.id}): ${p.character?.length ? p.character.join(", ") + " — " : ""}${p.notes}`,
  )
  .join("\n")}

## Lapače slunce
${products
  .filter(isSuncatcher)
  .map((p) => `- [${p.name}](${siteUrl}/produkty/${p.id})`)
  .join("\n")}

## Časté otázky
${[...homeFaqs, ...candleFaqs].map((f) => `### ${f.question}\n${f.answer}`).join("\n\n")}

${Object.values(personalizedProducts)
  .map(
    (p) =>
      `## ${p.name}\n${p.faqs.map((f) => `### ${f.question}\n${f.answer}`).join("\n\n")}`,
  )
  .join("\n\n")}
`,
);
await write(
  "site.webmanifest",
  JSON.stringify({
    name: "LOOMOS",
    short_name: "LOOMOS",
    lang: "cs",
    start_url: "/",
    display: "browser",
    background_color: "#171614",
    theme_color: "#171614",
    icons: [192, 512].map((size) => ({
      src: `/assets/img/favicon-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
  }),
);
const packetaOrigin = "https://widget.packeta.com";
// library.js first calls a healthcheck (XHR) and falls back to the backup or error-page host.
const packetaHosts = [
  packetaOrigin,
  "https://backup.widget.packeta.com",
  "https://error-page-service-widget-errors.prod.packeta-com.codenow.com",
].join(" ");
const balikovnaOrigin = "https://b2c.cpost.cz";
const policy = ({ packeta = false, cloudflareAnalytics = true } = {}) =>
  `default-src 'self'; script-src 'self'${cloudflareAnalytics ? " https://static.cloudflareinsights.com" : ""}${packeta ? " " + packetaOrigin : ""}; style-src 'self'${packeta ? " 'unsafe-inline' " + packetaOrigin : ""}; font-src 'self'${packeta ? " " + packetaOrigin : ""}; img-src 'self' data:${packeta ? " " + packetaOrigin : ""}; connect-src 'self'${cloudflareAnalytics ? " https://cloudflareinsights.com" : ""}${packeta ? " " + packetaOrigin : ""}; object-src 'none'; frame-src ${packeta ? `${packetaHosts} ${balikovnaOrigin}` : "'none'"}; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`;
const csp = policy();
const privateCsp = policy({ cloudflareAnalytics: false });
// Keep the already-enabled Cloudflare RUM beacon off sensitive account/order routes.
const privateAnalyticsHeaders = [
  "/ucet*",
  "/kosik*",
  "/objednavka*",
  "/obnova-hesla*",
  "/odstoupeni*",
]
  .map(
    (route) =>
      `${route}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${privateCsp}\n`,
  )
  .join("");
const expires = new Date(Date.now() + 365 * 864e5).toISOString();
await write(
  ".well-known/security.txt",
  `Contact: mailto:${brand.email}\nExpires: ${expires}\nPreferred-Languages: cs, en\nCanonical: ${siteUrl}/.well-known/security.txt\n`,
);
await write(
  "_headers",
  `/*\n  Content-Security-Policy: ${csp}\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n  Cross-Origin-Opener-Policy: same-origin\n  Cross-Origin-Resource-Policy: same-origin\n  Strict-Transport-Security: max-age=31536000\n${indexable ? "" : "  X-Robots-Tag: noindex, follow\n"}\n/assets/*\n  Cache-Control: public, max-age=2592000, stale-while-revalidate=604800\n\n/assets/img/email-logo.png\n  ! Cross-Origin-Resource-Policy\n  Cross-Origin-Resource-Policy: cross-origin\n\n/assets/js/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n\n/assets/css/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n\n/assets/fonts/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n\n/admin/*\n  ! Content-Security-Policy\n  Content-Security-Policy: ${privateCsp}\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n\n/dilnicka/*\n  ! Content-Security-Policy\n  Content-Security-Policy: ${privateCsp}\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n\n${privateAnalyticsHeaders}/pokladna*\n  ! Content-Security-Policy\n  Content-Security-Policy: ${policy({ packeta: true, cloudflareAnalytics: false })}\n  ! Permissions-Policy\n  Permissions-Policy: camera=(), microphone=(), geolocation=(self "${balikovnaOrigin}" "${packetaOrigin}"), payment=(), usb=()\n`,
);
await write(
  "_redirects",
  "/index.html / 301\n/produkty/amber-tobacco /obchod 301\n/produkty/sandalwood-leather /obchod 301\n/produkty/fig-wild-berry /obchod 301\n/produkty/goji-cerveny-pomeranc /obchod 301\n/produkty/svatecni-duch /obchod 301\n" +
    ["sova", "vila", "medvidek", "traktor"]
      .map((m) => `/produkty/lapac-slunce-${m} /lapace-slunce 301\n`)
      .join(""),
);
console.log(
  `Built ${pages.length} pages in dist; canonical ${siteUrl}; indexing ${indexable ? "enabled" : "disabled (prelaunch)"}.`,
);
