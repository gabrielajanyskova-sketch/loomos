import { seller } from "../assets/js/site.mjs";
import { czechAccountToIban, formatIban } from "../assets/js/payment.mjs";
/** Browser walk-through of the built site on Cloudflare Pages Functions (wrangler pages dev). */
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { existsSync, promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startShop } from "./helpers/server.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const artifacts =
  process.env.ARTIFACTS_DIR || path.join(root, ".local", "artifacts");
await fs.mkdir(artifacts, { recursive: true });
const shop = await startShop();
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : existsSync("/usr/bin/chromium")
      ? { executablePath: "/usr/bin/chromium" }
      : {}),
  args: ["--no-sandbox"],
});
const issues = [];
const watch = (page) => {
  page.on("pageerror", (error) => issues.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") issues.push(msg.text());
  });
};
try {
  const base = shop.url;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    timezoneId: "Europe/Prague",
  });
  const page = await context.newPage();
  watch(page);
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(base);
  assert.match(await page.locator("h1").textContent(), /Dárky se jménem/);
  const photos = await page
    .locator(".loomos-collection-media")
    .evaluateAll((els) =>
      els.map((el) => ({
        w: el.getBoundingClientRect().width,
        h: el.getBoundingClientRect().height,
        top: el.getBoundingClientRect().top,
      })),
    );
  assert.equal(photos.length, 3);
  assert.ok(
    photos.every(
      (p) =>
        Math.abs(p.h - photos[0].h) < 1 &&
        Math.abs(p.w - photos[0].w) < 1 &&
        Math.abs(p.top - photos[0].top) < 1,
    ),
  );

  await page.screenshot({ path: path.join(artifacts, "home-desktop.png") });
  await page.goto(base + "/obchod");
  await page.locator(".product-card").nth(3).waitFor();
  assert.equal(await page.locator(".product-card").count(), 7);
  // Wait until the catalog script has loaded (stock and member price are filled in).
  await page.locator(".product-card [data-add][data-label]").first().waitFor();
  assert.equal(await page.locator(".product-card .member-price").count(), 0);
  assert.match(await page.locator(".member-info").textContent(), /5 %/);
  await page
    .locator('[data-card-size="okurka-zazvor-mata"]')
    .selectOption("velka");
  const okurka = page.locator(".product-card", {
    has: page.locator('[data-card-size="okurka-zazvor-mata"]'),
  });
  await okurka.locator("[data-card-price]", { hasText: "449" }).waitFor();
  await okurka.locator("[data-add]").click();
  await page.screenshot({ path: path.join(artifacts, "candles-desktop.png") });

  await page.goto(base + "/kosik");
  await page.locator(".cart-item").waitFor();
  assert.match(await page.locator(".summary-total").textContent(), /449/);
  assert.match(await page.locator(".member-hint").textContent(), /22/);
  // Below free shipping the cart suggests up to three products to add.
  assert.equal(await page.locator(".upsell-item").count(), 3);

  // Register from checkout and come back with the 5 % discount.
  await page.goto(base + "/ucet?navrat=pokladna");
  await page.fill("#register-form [name=name]", "Testovací Zákaznice");
  await page.fill("#register-form [name=email]", "e2e@example.com");
  await page.fill("#register-form [name=password]", "e2e-heslo-123");
  await page.check("#register-form [name=terms]");
  await page.click("#register-form button");
  await page.waitForURL(/pokladna/);
  await page.locator("#checkout-form").waitFor();
  assert.equal(await page.inputValue("[name=email]"), "e2e@example.com");
  assert.match(await page.locator("#order-total").textContent(), /427/);
  assert.match(
    await page.locator("#order-final-review .summary-total").textContent(),
    /427/,
  );
  await page.fill("[name=phone]", "777123456");
  await page.check("[name=terms]");
  assert.ok(await page.locator("[name=payment][value=card]").isDisabled());
  await page.click("#place-order");
  await page.locator(".success-panel .qr svg").waitFor();
  assert.ok(
    (await page.locator(".payment-details").textContent()).includes(
      formatIban(czechAccountToIban(shop.env.BANK_ACCOUNT)),
    ),
  );
  await page.screenshot({
    path: path.join(artifacts, "order-success.png"),
    fullPage: true,
  });
  assert.equal(await page.locator(".cart-count").first().textContent(), "0");
  await page.goto(base + "/ucet");
  await page.locator(".order-list li").waitFor();

  // Legal pages and SEO without JavaScript.
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const plain = await noJs.newPage();
  await plain.goto(base);
  assert.match(await plain.locator("h1").textContent(), /Dárky se jménem/);
  assert.equal(await plain.locator(".loomos-collection").count(), 3);
  await plain.goto(base + "/obchod");
  assert.equal(await plain.locator(".product-card").count(), 7);
  assert.ok(
    (await plain.locator(".footer-legal").textContent()).includes(seller.ico),
  );
  await plain.goto(base + "/obchodni-podminky");
  assert.match(await plain.locator("h1").textContent(), /Obchodní/);
  await noJs.close();

  // Admin: mark paid, stock and codes.
  const adminPage = await context.newPage();
  watch(adminPage);
  await adminPage.goto(base + "/admin/");
  await adminPage.fill("#login-form [name=password]", shop.env.ADMIN_PASSWORD);
  await adminPage.click("#login-form button");
  await adminPage.locator(".stats").waitFor();
  await adminPage.click('[data-tab="orders"]');
  await adminPage.locator("[data-order]").first().click();
  await adminPage.selectOption("#status-form select", "zaplacena");
  await adminPage.click("#status-form button");
  await adminPage
    .locator("#admin-status")
    .filter({ hasText: "uložený" })
    .waitFor();
  await adminPage.click('[data-tab="stock"]');
  await adminPage.fill(".stock-input >> nth=0", "0");
  await adminPage.click("[data-save-stock] >> nth=0");
  await adminPage
    .locator("#admin-status")
    .filter({ hasText: "Sklad" })
    .waitFor();
  await adminPage.screenshot({
    path: path.join(artifacts, "admin-stock.png"),
    fullPage: true,
  });
  await page.goto(base + "/obchod");
  await page.locator(".product-card").first().waitFor();
  await page.waitForFunction(
    () => document.querySelector("[data-add]")?.disabled === true,
  );

  // The 3D printing category leads to separate product and inquiry pages.
  const printContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const print = await printContext.newPage();
  watch(print);
  await print.goto(base + "/3d-tisk");
  assert.equal(
    await print.locator(".print3d-categories .product-card").count(),
    2,
  );
  assert.equal(await print.locator("#inquiry-form, #kc-preview").count(), 0);
  assert.equal(
    await print
      .locator("#print3d-products")
      .evaluate((section) =>
        Boolean(
          section.compareDocumentPosition(document.querySelector("#poptavka")) &
            Node.DOCUMENT_POSITION_PRECEDING,
        ),
      ),
    true,
  );
  assert.deepEqual(
    (await print.locator(".print3d-categories h2").allTextContents()).map(
      (title) => title.trim(),
    ),
    ["Klíčenka se jménem", "Pastelkovník se jménem"],
  );
  await print.getByRole("link", { name: "Vytvořit klíčenku" }).click();
  await print.locator(".kc-form button[type=submit]:enabled").waitFor();
  assert.deepEqual(
    await print
      .locator(".kc-form select[name=font] option")
      .evaluateAll((options) => options.map((o) => o.value)),
    ["pacifico", "lobster", "berkshireswash"],
  );
  assert.match(
    await print.locator(".kc-visual").textContent(),
    /Finální návrh klíčenky vám po objednání zašlu ke schválení/,
  );
  await print.locator(".kc-form button[type=submit]").click();
  await print.goto(base + "/kosik");
  await print.locator(".cart-item").waitFor();
  assert.match(
    await print.locator(".cart-item h3 a").getAttribute("href"),
    /klicenka-na-prani/,
  );
  await print.goto(base + "/3d-tisk");
  await print.getByRole("link", { name: "Poslat soubor nebo nápad" }).click();
  assert.equal(
    await print.locator("#inquiry-form [name=type]").inputValue(),
    "3d-tisk",
  );
  await print.goto(base + "/pastelkovnik-na-prani");
  await print.locator(".pencil-form").waitFor();
  await print.evaluate(() => document.fonts.ready);
  const canvas = print.locator(".pencil-preview canvas");
  await print.locator(".pencil-form [name=name]").fill("Eliáš");
  const originalRender = await canvas.evaluate((el) => el.toDataURL());
  // Measure the blue printed body itself (not the canvas, sample photo or lettering).
  const measureBody = () =>
    canvas.evaluate((el) => {
      const { width, height } = el;
      const pixels = el.getContext("2d").getImageData(0, 0, width, height).data;
      let left = width,
        right = 0,
        top = height,
        bottom = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
          if (b > r + 40 && b > g + 40) {
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
        }
      }
      return { width: right - left, height: bottom - top };
    });
  const narrow = await measureBody();
  await print.locator(".pencil-form [name=pockets]").selectOption("4");
  const wide = await measureBody();
  assert.ok(
    wide.width > 1.1 * narrow.width,
    "four pockets appear visibly wider",
  );
  assert.ok(
    Math.abs(wide.height - narrow.height) < 15,
    "body height is unchanged at the same camera scale",
  );
  assert.notEqual(
    await canvas.evaluate((el) => el.toDataURL()),
    originalRender,
  );
  assert.match(await canvas.getAttribute("aria-label"), /Eliáš, 4 přihrádky/);
  assert.match(
    await print.locator(".pencil-form .kc-price").textContent(),
    /399/,
  );
  await print.locator(".pencil-form button[type=submit]").click();
  await print.goto(base + "/kosik");
  await print
    .locator('.cart-item h3 a[href="/pastelkovnik-na-prani"]')
    .waitFor();
  assert.match(
    await print
      .locator('.cart-item h3 a[href="/pastelkovnik-na-prani"]')
      .textContent(),
    /Eliáš/,
  );
  assert.match(
    await print
      .locator(".cart-item", {
        has: print.locator('h3 a[href="/pastelkovnik-na-prani"]'),
      })
      .innerText(),
    /personalizované|Personalizované/,
  );
  await print.goto(base + "/pokladna");
  await print.locator("#order-final-review").waitFor();
  assert.match(await print.locator("#order-final-review").innerText(), /Eliáš/);
  assert.match(
    await print.locator("#order-final-review").innerText(),
    /Celkem k úhradě/,
  );
  assert.match(
    await print.locator("#checkout-form").innerText(),
    /5 pracovních dnů od připsání platby a schválení/,
  );
  await printContext.close();

  // Mobile layout never scrolls sideways.
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  const m = await mobile.newPage();
  watch(m);
  for (const route of [
    "/",
    "/obchod",
    "/3d-tisk",
    "/klicenka-na-prani",
    "/pastelkovnik-na-prani",
    "/3d-tisk-na-zakazku",
    "/produkty/zazvor-zeleny-caj",
    "/kosik",
    "/pokladna",
    "/ucet",
    "/obchodni-podminky",
    "/ochrana-osobnich-udaju",
  ]) {
    await m.goto(base + route);
    await m.waitForTimeout(150);
    assert.equal(
      await m.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      route,
    );
  }
  assert.ok(
    !requests.some(
      (url) =>
        url.includes("candle-editorial.png") ||
        url.endsWith(".ttf") ||
        url.includes("fonts.googleapis.com"),
    ),
  );
  assert.deepEqual(issues, []);
  console.log(
    "PASS: catalog, member pricing, registration, checkout with QR, legal pages, admin status/stock, mobile layout.",
  );
} finally {
  await browser.close();
  await shop.stop();
}
