/** End-to-end API tests against wrangler pages dev with a temporary local D1 database. */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import { client, startShop } from "./helpers/server.mjs";

let shop;
before(async () => {
  shop = await startShop();
});
after(async () => {
  await shop?.stop();
});

const waitFor = async (check, label) => {
  for (let i = 0; i < 100; i++) {
    const found = check();
    if (found) return found;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error("Timed out waiting for " + label);
};
const mailTo = (to, subject) =>
  waitFor(
    () =>
      shop.mails.find(
        (m) => m.body.to[0] === to && subject.test(m.body.subject),
      ),
    `${subject} to ${to}`,
  );
const order = (extra = {}) => ({
  request_id: randomUUID(),
  name: "Jana <b>Nová</b>",
  email: "jana@example.com",
  phone: "777 123 456",
  shipping: "zasilkovna",
  pickup_point: "Z-BOX Nový Jičín",
  packeta_point_id: "12345",
  payment: "transfer",
  terms: true,
  items: [{ id: "okurka-zazvor-mata", variant: "mala", qty: 2 }],
  ...extra,
});
// One admin session for all tests: logging in is rate limited.
let adminSession;
async function admin() {
  if (adminSession) return adminSession;
  const call = client(shop.url);
  const login = await call("/api/admin/login", {
    password: shop.env.ADMIN_PASSWORD,
  });
  assert.equal(login.status, 200);
  return (adminSession = call);
}

test("API refuses cross-site writes, non-JSON and anonymous admin access", async () => {
  const call = client(shop.url);
  assert.equal(
    (await call("/api/orders", order(), { origin: "https://evil.example" }))
      .status,
    403,
  );
  const plain = await fetch(shop.url + "/api/orders", {
    method: "POST",
    headers: { Origin: shop.url, "Content-Type": "text/plain" },
    body: "{}",
  });
  assert.equal(plain.status, 415);
  const orders = await call("/api/admin/orders");
  assert.equal(orders.status, 401);
  assert.equal(orders.headers.get("cache-control"), "no-store");
  assert.equal((await call("/api/nic")).status, 404);
  assert.equal((await call("/api/admin/login", { password: "x" })).status, 401);
});

test("guest order: server prices, QR payment, e-mails, idempotency", async () => {
  const call = client(shop.url);
  const data = order({
    items: [{ id: "okurka-zazvor-mata", variant: "velka", qty: 1, price: 1 }],
    total: 1,
  });
  const created = await call("/api/orders", data);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const o = created.body;
  assert.equal(o.pricing.total, 449 + 109);
  assert.equal(o.pricing.memberSavings, 0);
  assert.match(o.number, /^\d{7}$/);
  assert.equal(o.payment.vs, o.number);
  assert.equal(o.payment.iban, "CZ65 0800 0000 1920 0014 5399");
  assert.match(o.payment.spayd, /AM:558\.00\*CC:CZK\*X-VS:/);
  assert.ok(o.test);
  const again = await call("/api/orders", data);
  assert.equal(again.body.number, o.number);
  const qr = await call(`/api/qr?t=${o.token}`);
  assert.equal(qr.status, 200);
  assert.equal(qr.headers.get("content-type"), "image/png");
  assert.deepEqual([...new Uint8Array(qr.body).slice(0, 4)], [137, 80, 78, 71]);
  const view = await call(`/api/orders/view?t=${o.token}`);
  assert.equal(view.body.number, o.number);
  assert.equal(view.body.customer, undefined);
  assert.equal(
    (await call("/api/orders/view?t=" + "0".repeat(32))).status,
    404,
  );
  const mail = await mailTo("jana@example.com", new RegExp(o.number));
  assert.equal(mail.headers.authorization, "Bearer re_test");
  assert.match(mail.body.subject, /ZKUŠEBNÍ/);
  assert.match(mail.body.html, /Jana &lt;b&gt;Nová&lt;\/b&gt;/);
  assert.ok(!mail.body.html.includes("<b>Nová"));
  assert.match(mail.body.html, new RegExp(`/api/qr\\?t=${o.token}`));
  assert.match(mail.body.text, /Variabilní symbol: \d{7}/);
  // The confirmation explains the right of withdrawal and links to the prefilled form.
  assert.ok(
    mail.body.html.includes(`/odstoupeni?objednavka=${o.number}`),
    "withdrawal link in the confirmation",
  );
  assert.match(mail.body.text, /odstoupit do 14 dnů/);
  // Terms (with the withdrawal form) as a PDF attachment in textual form.
  const terms = mail.body.attachments?.find(
    (x) => x.filename === "obchodni-podminky-loomos.pdf",
  );
  assert.ok(terms, "terms PDF attached to the confirmation");
  assert.equal(
    Buffer.from(terms.content, "base64").subarray(0, 4).toString(),
    "%PDF",
  );
  await mailTo("info@loomos.cz", /Nová objednávka/);
  for (const bad of [
    { terms: false },
    { payment: "card" },
    { payment: "cod" },
    { shipping: "kuryr" },
    { email: "neplatny" },
    { items: [] },
    { items: [{ id: "neexistuje", qty: 1 }] },
    { items: [{ id: "okurka-zazvor-mata", qty: 21 }] },
    { packeta_point_id: "1;2" },
  ])
    assert.equal(
      (await call("/api/orders", order(bad))).status,
      400,
      JSON.stringify(bad),
    );
});

test("accounts: 5 % member pricing, password reset by e-mail, order history", async () => {
  const call = client(shop.url);
  const reg = await call("/api/account/register", {
    email: "Petra@Example.com",
    name: "Petra",
    password: "puvodni-heslo",
    terms: true,
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.customer.email, "petra@example.com");
  await mailTo("petra@example.com", /Vítejte/);
  assert.equal(
    (
      await client(shop.url)("/api/account/register", {
        email: "petra@example.com",
        name: "X",
        password: "jine-heslo-123",
        terms: true,
      })
    ).status,
    409,
  );
  const bought = await call(
    "/api/orders",
    order({ email: "petra@example.com" }),
  );
  assert.equal(bought.body.pricing.memberSavings, 2 * 349 - 2 * 332);
  assert.equal(bought.body.pricing.total, 2 * 332 + 109);
  const mine = await call("/api/account/orders");
  assert.equal(mine.body.length, 1);
  assert.equal(mine.body[0].number, bought.body.number);

  const stranger = client(shop.url);
  const unknown = await stranger("/api/account/forgot", {
    email: "nikdo@example.com",
  });
  const known = await stranger("/api/account/forgot", {
    email: "petra@example.com",
  });
  assert.equal(unknown.body.message, known.body.message);
  const mail = await mailTo("petra@example.com", /Obnovení hesla/);
  const token = mail.body.text.match(/token=([0-9a-f]{64})/)[1];
  assert.ok(!shop.mails.some((m) => m.body.to[0] === "nikdo@example.com"));
  const reset = await stranger("/api/account/reset", {
    token,
    password: "nove-heslo-456",
  });
  assert.equal(reset.status, 200);
  assert.equal(
    (await stranger("/api/account/reset", { token, password: "jeste-jine-1" }))
      .status,
    400,
  );
  assert.equal((await call("/api/account/me")).body.customer, null);
  const fresh = client(shop.url);
  assert.equal(
    (
      await fresh("/api/account/login", {
        email: "petra@example.com",
        password: "puvodni-heslo",
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await fresh("/api/account/login", {
        email: "PETRA@example.com",
        password: "nove-heslo-456",
      })
    ).status,
    200,
  );
});

test("discount codes, stock limits and admin order handling", async () => {
  const a = await admin();
  assert.equal(
    (
      await a("/api/admin/codes", {
        code: "TEST10",
        type: "percent",
        value: 10,
        max_uses: 1,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await a("/api/admin/codes", {
        code: "špatný",
        type: "percent",
        value: 10,
      })
    ).status,
    400,
  );
  await a("/api/admin/stock", {
    product_id: "morska-sul-paculi",
    variant_id: "velka",
    quantity: 1,
  });
  const call = client(shop.url);
  assert.equal(
    (await call("/api/codes/check", { code: "test10" })).body.code,
    "TEST10",
  );
  assert.equal((await call("/api/codes/check", { code: "NIC" })).status, 400);
  const tooMany = await call(
    "/api/orders",
    order({ items: [{ id: "morska-sul-paculi", variant: "velka", qty: 2 }] }),
  );
  assert.equal(tooMany.status, 409);
  const ok = await call(
    "/api/orders",
    order({
      code: "test10",
      items: [{ id: "morska-sul-paculi", variant: "velka", qty: 1 }],
    }),
  );
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  assert.equal(ok.body.pricing.codeDiscount, 45);
  const products = (await call("/api/products")).body;
  assert.equal(
    products.find((p) => p.id === "morska-sul-paculi").stock.velka,
    0,
  );
  assert.equal(
    (
      await call(
        "/api/orders",
        order({ code: "TEST10", items: [{ id: "pomeranc-vanilka", qty: 1 }] }),
      )
    ).status,
    400,
  );

  const number = ok.body.number;
  const paid = await a("/api/admin/order-status", {
    number,
    status: "zaplacena",
  });
  assert.equal(paid.status, 200);
  await mailTo("jana@example.com", /Platba přijata/);
  const packet = await a("/api/admin/packeta-packet", { number, weight: 0.5 });
  assert.equal(packet.status, 201, JSON.stringify(packet.body));
  assert.equal(packet.body.barcode, "Z 987");
  assert.match(
    shop.packets[0],
    /<apiPassword>packeta&lt;&amp;&gt;secret<\/apiPassword>/,
  );
  assert.match(shop.packets[0], /<addressId>12345<\/addressId>/);
  assert.match(shop.packets[0], /<cod>0<\/cod>/);
  assert.equal(
    (await a("/api/admin/packeta-packet", { number, weight: 0.5 })).status,
    409,
  );
  await a("/api/admin/order-status", {
    number,
    status: "zrusena",
    notify: false,
  });
  const stock = (await a("/api/admin/stock")).body;
  assert.equal(
    stock.find(
      (s) => s.product_id === "morska-sul-paculi" && s.variant_id === "velka",
    ).quantity,
    1,
  );
  assert.equal(
    (await a("/api/admin/order-status", { number, status: "nova" })).status,
    400,
  );
  const orders = (await a("/api/admin/orders")).body;
  assert.ok(!JSON.stringify(orders).includes("secret"));
});

test("admin can block and delete customers; brute force is rate limited", async () => {
  const user = client(shop.url);
  await user("/api/account/register", {
    email: "blok@example.com",
    name: "Blok",
    password: "heslo-blok-1",
    terms: true,
  });
  const a = await admin();
  const list = (await a("/api/admin/customers")).body;
  const id = list.find((c) => c.email === "blok@example.com").id;
  await a("/api/admin/customer", { id, action: "block" });
  assert.equal((await user("/api/account/me")).body.customer, null);
  assert.equal(
    (
      await client(shop.url)("/api/account/login", {
        email: "blok@example.com",
        password: "heslo-blok-1",
      })
    ).status,
    403,
  );
  await a("/api/admin/customer", { id, action: "delete" });
  assert.ok(!(await a("/api/admin/customers")).body.some((c) => c.id === id));
  const attacker = client(shop.url);
  const statuses = [];
  for (let i = 0; i < 12; i++)
    statuses.push(
      (
        await attacker("/api/account/login", {
          email: "petra@example.com",
          password: "spatne-" + i,
        })
      ).status,
    );
  assert.equal(statuses.at(-1), 429);
});

test("Dílnička: jars, saved batch, finished candles go to stock; supplier data stays private", async () => {
  assert.equal((await fetch(shop.url + "/data/oils.json")).status, 404);
  assert.equal((await client(shop.url)("/api/admin/workshop")).status, 401);
  const a = await admin();
  assert.equal(
    (
      await a("/api/admin/workshop/jar", {
        name: "Velká čirá",
        water_g: 300,
        fill_g: 258,
        wicks: 2,
        wick: "dřevěný",
        variant_id: "velka",
      })
    ).status,
    200,
  );
  const ws = (await a("/api/admin/workshop")).body;
  assert.equal(ws.oils.length, 15);
  assert.deepEqual(
    ws.jars
      .filter((j) => /Oxford|Kimberley/.test(j.name))
      .map((j) => [j.fill_g, j.variant_id]),
    [
      [220, "velka"],
      [180, "mala"],
    ],
  );
  const jar = ws.jars.find((j) => j.name === "Velká čirá");
  const before = (await a("/api/admin/stock")).body.find(
    (s) => s.product_id === "zazvor-zeleny-caj" && s.variant_id === "velka",
  ).quantity;
  const saved = await a("/api/admin/workshop/batch", {
    name: "Test",
    load_percent: 7,
    loss_percent: 5,
    items: [{ product_id: "zazvor-zeleny-caj", jar_id: jar.id, count: 4 }],
  });
  assert.equal(saved.status, 201);
  const batch = (await a("/api/admin/workshop")).body.batches[0];
  assert.equal(batch.result.totals.candles, 4);
  assert.equal(batch.result.jars[0].wicks, 8);
  const done = await a("/api/admin/workshop/batch-done", { id: batch.id });
  assert.equal(done.status, 200);
  assert.equal(
    (await a("/api/admin/workshop/batch-done", { id: batch.id })).status,
    409,
  );
  const after = (await a("/api/admin/stock")).body.find(
    (s) => s.product_id === "zazvor-zeleny-caj" && s.variant_id === "velka",
  ).quantity;
  assert.equal(after, (before ?? 0) + 4);
  assert.equal(
    (
      await a("/api/admin/workshop/batch", {
        items: [{ product_id: "neexistuje", jar_id: jar.id, count: 1 }],
        load_percent: 8,
        loss_percent: 5,
      })
    ).status,
    400,
  );
});

test("Dílnička: label texts and print settings are stored and validated", async () => {
  const a = await admin();
  assert.equal(
    (
      await a("/api/admin/workshop/label", {
        product_id: "okurka-zazvor-mata",
        contains: "Linalool, Limonene",
      })
    ).status,
    200,
  );
  assert.equal(
    (await a("/api/admin/workshop/label", { product_id: "nic", contains: "x" }))
      .status,
    400,
  );
  const settings = {
    diameter: 50,
    font: 6,
    phone: "+420 777 123 456",
    columns: 3,
    rows: 5,
    margin_top: 10,
    margin_left: 12,
    gap: 4,
  };
  assert.equal(
    (await a("/api/admin/workshop/label-settings", settings)).status,
    200,
  );
  assert.equal(
    (
      await a("/api/admin/workshop/label-settings", {
        ...settings,
        diameter: 500,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await a("/api/admin/workshop/label-settings", {
        ...settings,
        clp: true,
      })
    ).status,
    400,
  );
  const ws = (await a("/api/admin/workshop")).body;
  assert.equal(ws.labels["okurka-zazvor-mata"].contains, "Linalool, Limonene");
  assert.equal(ws.labels["okurka-zazvor-mata"].source, "upraveno ručně");
  assert.equal(ws.labels["pomeranc-vanilka"].contains, "Limonene, Linalool");
  assert.equal(ws.labels["zazvor-zeleny-caj"].pictogram, false);
  assert.match(ws.labels["zazvor-zeleny-caj"].contains, /^Citral/);
  assert.match(ws.labels["zazvor-zeleny-caj"].source, /7 % oleje/);
  assert.match(ws.labels["morska-sul-paculi"].source, /Arabian Nights/);
  assert.equal(ws.label.diameter, 50);
  assert.equal(ws.label.phone, "+420 777 123 456");
  assert.equal(ws.label.icons, false);
});

test("order tracking: status timeline, manual tracking number and notes reach the customer", async () => {
  const created = await client(shop.url)(
    "/api/orders",
    order({ email: "sledovani@example.com" }),
  );
  const { number, token } = created.body;
  const a = await admin();
  await a("/api/admin/order-status", { number, status: "zaplacena" });
  const sent = await a("/api/admin/order-status", {
    number,
    status: "odeslana",
    tracking: "Z 123 456 7890",
    note: "Přibalili jsme vzorek <vosku>.",
  });
  assert.equal(sent.status, 200);
  assert.equal(
    (
      await a("/api/admin/order-status", {
        number,
        status: "odeslana",
        tracking: "<script>",
      })
    ).status,
    400,
  );
  const view = (await client(shop.url)(`/api/orders/view?t=${token}`)).body;
  assert.equal(view.status, "odeslana");
  assert.equal(view.tracking.code, "Z 123 456 7890");
  assert.match(view.tracking.url, /tracking\.packeta\.com.*Z1234567890/);
  assert.deepEqual(
    view.history.map((h) => h.status),
    ["nova", "zaplacena", "odeslana"],
  );
  assert.equal(view.history[2].note, "Přibalili jsme vzorek <vosku>.");
  const mail = await mailTo("sledovani@example.com", /na cestě/);
  assert.match(mail.body.html, /Z1234567890/);
  assert.match(mail.body.html, /vzorek &lt;vosku&gt;/);
  assert.match(mail.body.html, new RegExp(`objednavka\\?t=${token}`));
});

test("Dílnička: wax profiles are seeded, editable and stored with a batch", async () => {
  const a = await admin();
  const ws = (await a("/api/admin/workshop")).body;
  const golden = ws.waxes.find((w) => /464/.test(w.name));
  assert.equal(golden.add_oil_at, 70);
  assert.equal(golden.heat_to, 85);
  assert.ok(ws.waxes.some((w) => /C-3/.test(w.name) && w.pour_from === 55));
  const c3 = ws.waxes.find((w) => /C-3/.test(w.name));
  assert.equal(
    (await a("/api/admin/workshop/wax", { ...c3, heat_to: 82, add_oil_at: 75 }))
      .status,
    200,
  );
  assert.equal(
    (await a("/api/admin/workshop/wax", { ...c3, heat_to: 500 })).status,
    400,
  );
  await a("/api/admin/workshop/settings", {
    load_percent: 8,
    loss_percent: 5,
    no_ufi: 1,
    wax_id: c3.id,
  });
  const after = (await a("/api/admin/workshop")).body;
  assert.equal(after.wax_id, c3.id);
  assert.equal(after.waxes.find((w) => w.id === c3.id).add_oil_at, 75);
  const jar = after.jars[0];
  await a("/api/admin/workshop/batch", {
    items: [{ product_id: "pomeranc-vanilka", jar_id: jar.id, count: 2 }],
    load_percent: 8,
    loss_percent: 5,
    wax_id: c3.id,
  });
  const batch = (await a("/api/admin/workshop")).body.batches[0];
  assert.equal(batch.result.wax.name, c3.name);
});

test("Dílnička: wick tests are logged, validated and deletable", async () => {
  const a = await admin();
  const jar = (await a("/api/admin/workshop")).body.jars[0];
  assert.equal(
    (
      await a("/api/admin/workshop/wick-test", {
        jar_id: jar.id,
        wick: "dřevěný 15 mm",
        product_id: "okurka-zazvor-mata",
        hours: "3",
        melt_mm: "77",
        full_pool: true,
        flame: "dobra",
        rating: "5",
      })
    ).status,
    201,
  );
  assert.equal(
    (await a("/api/admin/workshop/wick-test", { wick: "x", flame: "obri" }))
      .status,
    400,
  );
  const tests = (await a("/api/admin/workshop")).body.wick_tests;
  assert.equal(tests[0].wick, "dřevěný 15 mm");
  assert.equal(tests[0].full_pool, true);
  assert.equal(tests[0].melt_mm, 77);
  await a("/api/admin/workshop/wick-test-delete", { id: tests[0].id });
  assert.ok(
    !(await a("/api/admin/workshop")).body.wick_tests.some(
      (t) => t.id === tests[0].id,
    ),
  );
});

test("invoices on payment, customer PDF, withdrawal button flow and order deletion", async () => {
  const call = client(shop.url);
  const a = await admin();
  const make = async () =>
    (
      await call(
        "/api/orders",
        order({ email: "faktura@example.com", shipping: "pickup" }),
      )
    ).body;
  const paid = await make();
  assert.equal((await call(`/api/invoice?t=${paid.token}`)).status, 404);
  await a("/api/admin/order-status", {
    number: paid.number,
    status: "zaplacena",
  });
  const mail = await mailTo("faktura@example.com", /Platba přijata/);
  const attachment = mail.body.attachments[0];
  assert.match(attachment.filename, /^faktura-TEST-\d{4}-\d{4}\.pdf$/);
  assert.equal(
    Buffer.from(attachment.content, "base64").subarray(0, 4).toString(),
    "%PDF",
  );
  const pdf = await call(`/api/invoice?t=${paid.token}`);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  assert.match(
    (await call(`/api/orders/view?t=${paid.token}`)).body.invoice,
    /^TEST-/,
  );
  assert.equal(
    (await call(`/api/admin/invoice?order=${paid.number}`)).status,
    401,
  );
  assert.equal(
    (await a(`/api/admin/invoice?order=${paid.number}`)).status,
    200,
  );

  assert.equal(
    (
      await call("/api/withdrawal", {
        name: "Jana",
        email: "faktura@example.com",
        order_number: paid.number,
      })
    ).status,
    400,
  );
  const w = await call("/api/withdrawal", {
    name: "Jana Nová",
    email: "FAKTURA@example.com",
    order_number: paid.number,
    confirm: true,
  });
  assert.equal(w.status, 201);
  assert.equal(w.body.matched, true);
  const ack = await mailTo("faktura@example.com", /Potvrzení odstoupení/);
  assert.match(ack.body.text, new RegExp(paid.number));
  const unknown = await call("/api/withdrawal", {
    name: "Někdo",
    email: "nikdo@example.com",
    order_number: "9999999",
    confirm: true,
  });
  assert.equal(unknown.body.matched, false);
  const list = (await a("/api/admin/withdrawals")).body;
  assert.ok(list.some((x) => x.order_number === paid.number && x.matched));
  const flagged = (await a("/api/admin/orders")).body.find(
    (o) => o.number === paid.number,
  );
  assert.equal(flagged.withdrawals, 1);
  assert.ok(flagged.withdrawal.at);

  const extra = await make();
  assert.equal(
    (await a("/api/admin/order-delete", { number: extra.number })).status,
    200,
  );
  assert.ok(
    !(await a("/api/admin/orders")).body.some((o) => o.number === extra.number),
  );
  // Test orders with a TEST invoice may be deleted; real invoiced orders are protected (cancel instead).
  assert.equal(
    (await a("/api/admin/order-delete", { number: paid.number })).status,
    200,
  );
});

test("Zásilkovna: Z-BOX and home delivery are priced, validated and shown everywhere", async () => {
  const call = client(shop.url);
  const zbox = await call(
    "/api/orders",
    order({
      shipping: "zbox",
      pickup_point: "Z-BOX Nový Jičín, Masarykovo nám.",
      packeta_point_id: "4321",
    }),
  );
  assert.equal(zbox.status, 201, JSON.stringify(zbox.body));
  assert.equal(zbox.body.pricing.shippingPrice, 109);
  assert.equal(
    (await call("/api/orders", order({ shipping: "zbox", pickup_point: "" })))
      .status,
    400,
  );
  assert.equal(
    (
      await call(
        "/api/orders",
        order({
          shipping: "domu",
          street: "Hlavní",
          city: "Praha",
          zip: "11000",
        }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await call(
        "/api/orders",
        order({
          shipping: "domu",
          street: "Hlavní 5",
          city: "Praha",
          zip: "1100",
        }),
      )
    ).status,
    400,
  );
  const home = await call(
    "/api/orders",
    order({
      email: "domu@example.com",
      shipping: "domu",
      street: "Hlavní 12/3a",
      city: "Nový Jičín",
      zip: "741 01",
      pickup_point: "",
      packeta_point_id: "",
    }),
  );
  assert.equal(home.status, 201, JSON.stringify(home.body));
  assert.equal(home.body.pricing.shippingPrice, 149);
  assert.deepEqual(home.body.address, {
    street: "Hlavní 12/3a",
    city: "Nový Jičín",
    zip: "74101",
  });
  const mail = await mailTo("domu@example.com", new RegExp(home.body.number));
  assert.match(
    mail.body.text,
    /doručení domů: Hlavní 12\/3a, 74101 Nový Jičín/,
  );
  const a = await admin();
  const before = shop.packets.length;
  const packet = await a("/api/admin/packeta-packet", {
    number: home.body.number,
    weight: 0.6,
  });
  assert.equal(packet.status, 201, JSON.stringify(packet.body));
  const xml = shop.packets.slice(before).join("");
  assert.match(xml, /<addressId>106<\/addressId>/);
  assert.match(
    xml,
    /<street>Hlavní<\/street><houseNumber>12\/3a<\/houseNumber><city>Nový Jičín<\/city><zip>74101<\/zip>/,
  );
});

test("Balíkovna: point picked on the Česká pošta map is required and kept for the label", async () => {
  const call = client(shop.url);
  assert.equal(
    (
      await call(
        "/api/orders",
        order({ shipping: "balikovna", packeta_point_id: "" }),
      )
    ).status,
    400,
  );
  const res = await call(
    "/api/orders",
    order({
      email: "balikovna@example.com",
      shipping: "balikovna",
      pickup_point: "",
      packeta_point_id: "",
      balikovna_id: "74101",
      balikovna_zip: "741 01",
      balikovna_name: "Nový Jičín 1",
    }),
  );
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.pricing.shippingPrice, 99);
  assert.deepEqual(res.body.balikovna, {
    id: "74101",
    zip: "74101",
    name: "Nový Jičín 1",
  });
  assert.equal(res.body.pickup_point, "Nový Jičín 1, 741 01");
});

test("Česká pošta home delivery needs an address, not a Balíkovna", async () => {
  const call = client(shop.url);
  const res = await call(
    "/api/orders",
    order({
      email: "posta-domu@example.com",
      shipping: "balikovna_domu",
      pickup_point: "",
      packeta_point_id: "",
      street: "Hlavní 5",
      city: "Praha",
      zip: "110 00",
    }),
  );
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.pricing.shippingPrice, 129);
  assert.equal(res.body.balikovna, null);
  assert.equal(res.body.address.zip, "11000");
});

test("admin adds and edits products; quantity price and dynamic product page work", async () => {
  const a = await admin();
  const sun = {
    id: "lapac-slunce-kocka",
    name: "Lapač slunce — kočička",
    subtitle: "Duhy na zdi.",
    notes: "Kruh Ø 15 cm · kočička",
    description: "Test.",
    category: "lapace-slunce",
    active: true,
    price: 199,
    bulk: { min_qty: 2, price: 175 },
  };
  const created = await a("/api/admin/product", { product: sun, new: true });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  assert.equal(
    (await a("/api/admin/product", { product: sun, new: true })).status,
    409,
  );
  assert.equal(
    (
      await a("/api/admin/product", {
        product: { ...sun, bulk: { min_qty: 2, price: 250 } },
      })
    ).status,
    400,
  );
  const call = client(shop.url);
  const listed = (await call("/api/products")).body;
  assert.ok(listed.some((p) => p.id === sun.id));
  const bought = await call(
    "/api/orders",
    order({
      email: "lapac@example.com",
      items: [{ id: sun.id, qty: 2 }],
    }),
  );
  assert.equal(bought.status, 201, JSON.stringify(bought.body));
  assert.equal(bought.body.pricing.items, 350);
  assert.equal(bought.body.pricing.bulkSavings, 48);
  // Any two sun catchers, whatever the motif, are at the quantity price.
  const mixed = await call(
    "/api/orders",
    order({
      email: "lapac2@example.com",
      items: [
        { id: sun.id, qty: 1 },
        { id: "lapac-slunce-konik", qty: 1 },
      ],
    }),
  );
  assert.equal(mixed.status, 201, JSON.stringify(mixed.body));
  assert.equal(mixed.body.pricing.items, 350);
  // Sun catchers removed from the offer lead to the sun catcher page.
  const removed = await fetch(`${shop.url}/produkty/lapac-slunce-sova`, {
    redirect: "manual",
  });
  assert.equal(removed.status, 301);
  assert.match(removed.headers.get("location"), /\/lapace-slunce$/);
  const page = await fetch(`${shop.url}/produkty/${sun.id}`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /data-product="lapac-slunce-kocka"/);
  assert.equal((await fetch(`${shop.url}/produkty/neexistuje`)).status, 200);

  // Editing a product from the file overrides it; reset brings the original back.
  const all = (await a("/api/admin/products")).body;
  const okurka = all.find((p) => p.id === "okurka-zazvor-mata");
  const edited = await a("/api/admin/product", {
    product: { ...okurka, subtitle: "Upraveno v adminu." },
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  let shown = (await call("/api/products")).body.find(
    (p) => p.id === "okurka-zazvor-mata",
  );
  assert.equal(shown.subtitle, "Upraveno v adminu.");
  // Prices stay in Sklad a ceny (D1 price history), not in the product editor.
  assert.equal(shown.variants[0].price, 349);
  await a("/api/admin/product-reset", { id: "okurka-zazvor-mata" });
  // Deleting a product from the file hides it everywhere until it is restored.
  assert.equal(
    (await a("/api/admin/product-delete", { id: "kokos-limetka" })).status,
    200,
  );
  const afterDelete = (await a("/api/admin/products")).body.find(
    (p) => p.id === "kokos-limetka",
  );
  assert.equal(afterDelete.deleted, true);
  assert.ok(
    !(await a("/api/admin/stock")).body.some(
      (r) => r.product_id === "kokos-limetka",
    ),
  );
  await a("/api/admin/product-reset", { id: "kokos-limetka" });
  assert.ok(
    !(await a("/api/admin/products")).body.find((p) => p.id === "kokos-limetka")
      .deleted,
  );
  assert.equal(
    (await a("/api/admin/product-delete", { id: sun.id })).status,
    200,
  );
  shown = (await call("/api/products")).body.find(
    (p) => p.id === "okurka-zazvor-mata",
  );
  assert.notEqual(shown.subtitle, "Upraveno v adminu.");
  assert.ok(!(await call("/api/products")).body.some((p) => p.id === sun.id));
});

test("individual inquiry: validated, stored with its file, e-mailed and handled in admin", async () => {
  const call = client(shop.url);
  const base = {
    type: "lapac-slunce",
    size: "kruh 15 cm",
    quantity: 3,
    material: "Duhová (lapač slunce)",
    motif: "Náš jezevčík Ferda",
    name: "Eva Dvořáková",
    email: "poptavka@example.com",
    consent: true,
  };
  assert.equal(
    (await call("/api/inquiry", { ...base, consent: false })).status,
    400,
  );
  assert.equal(
    (
      await call("/api/inquiry", {
        ...base,
        file: { name: "x.exe", type: "application/x-msdownload", data: "QUJD" },
      })
    ).status,
    400,
  );
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString(
    "base64",
  );
  const sent = await call("/api/inquiry", {
    ...base,
    file: { name: "ferda.svg", type: "image/svg+xml", data: svg },
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  const shopMail = await mailTo("info@loomos.cz", /Poptávka č\. \d+/);
  assert.equal(shopMail.body.attachments[0].filename, "ferda.svg");
  assert.equal(shopMail.body.reply_to, "poptavka@example.com");
  await mailTo("poptavka@example.com", /Poptávku jsem přijala/);

  const a = await admin();
  const list = (await a("/api/admin/inquiries")).body;
  const mine = list.find((i) => i.id === sent.body.id);
  assert.equal(mine.motif, "Náš jezevčík Ferda");
  assert.equal(mine.file_name, "ferda.svg");
  const file = await fetch(`${shop.url}/api/admin/inquiry-file?id=${mine.id}`, {
    headers: { Cookie: "" },
  });
  assert.equal(file.status, 401);
  assert.equal(
    (await a("/api/admin/inquiry", { id: mine.id, status: "vyrizena" })).status,
    200,
  );
  assert.equal(
    (await a("/api/admin/inquiries")).body.find((i) => i.id === mine.id).status,
    "vyrizena",
  );
  await a("/api/admin/inquiry", { id: mine.id, action: "delete" });
  assert.ok(
    !(await a("/api/admin/inquiries")).body.some((i) => i.id === mine.id),
  );
});

test("single-size sun catcher: admin stock, and it cannot be ordered without a price", async () => {
  const isolated = await startShop();
  try {
    const a = client(isolated.url);
    assert.equal(
      (await a("/api/admin/login", { password: isolated.env.ADMIN_PASSWORD }))
        .status,
      200,
    );
    const product_id = "lapac-slunce-liska";
    assert.equal(
      (await a("/api/admin/stock", { product_id, variant_id: "", quantity: 7 }))
        .status,
      200,
    );
    const row = (await a("/api/admin/stock")).body.find(
      (p) => p.product_id === product_id && p.variant_id === "",
    );
    assert.equal(row.quantity, 7);
    assert.equal(row.price, 199);
    const cleared = await a("/api/admin/prices", {
      product_id,
      variant_id: "",
      regular_price: null,
      sale_price: null,
      revision: row.revision,
    });
    assert.equal(cleared.status, 200, JSON.stringify(cleared.body));
    const call = client(isolated.url);
    assert.equal(
      (
        await call(
          "/api/orders",
          order({ items: [{ id: product_id, variant: "", qty: 1 }] }),
        )
      ).status,
      400,
    );
  } finally {
    await isolated.stop();
  }
});

test("product photos: upload, serve, main photo, delete", async () => {
  const a = await admin();
  // 1×1 px PNG
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const up = (extra = {}) =>
    a("/api/admin/product-image", {
      product_id: "morska-sul-paculi",
      type: "image/png",
      data: png,
      width: 1,
      height: 1,
      ...extra,
    });
  assert.equal((await up({ product_id: "neexistuje" })).status, 400);
  assert.equal((await up({ type: "image/svg+xml" })).status, 400);
  const first = await up();
  const second = await up();
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const img = await fetch(`${shop.url}/api/img?id=${first.body.id}`);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("content-type"), "image/png");
  assert.match(img.headers.get("cache-control"), /immutable/);
  const shown = () =>
    client(shop.url)("/api/products").then(
      (r) => r.body.find((p) => p.id === "morska-sul-paculi").images,
    );
  assert.deepEqual(
    (await shown()).map((i) => i.id),
    [first.body.id, second.body.id],
  );
  await a("/api/admin/product-image-update", {
    id: second.body.id,
    action: "main",
  });
  assert.equal((await shown())[0].id, second.body.id);
  for (const id of [first.body.id, second.body.id])
    await a("/api/admin/product-image-update", { id, action: "delete" });
  assert.equal(await shown(), undefined);
  assert.equal(
    (await fetch(`${shop.url}/api/img?id=${first.body.id}`)).status,
    404,
  );
});

test("Hlídat dostupnost: only sold-out goods, one e-mail when back in stock", async () => {
  const a = await admin();
  const call = client(shop.url);
  const product_id = "zazvor-zeleny-caj";
  const variant_id = "velka";
  const set = (quantity) =>
    a("/api/admin/stock", { product_id, variant_id, quantity });
  await set(5);
  assert.equal(
    (
      await call("/api/stock-alert", {
        product_id,
        variant_id,
        email: "hlidam@example.com",
      })
    ).status,
    409,
  );
  await set(0);
  const ok = await call("/api/stock-alert", {
    product_id,
    variant_id,
    email: "hlidam@example.com",
  });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  const waiting = (await a("/api/admin/stock-alerts")).body;
  assert.ok(waiting.some((r) => r.product_id === product_id && r.count === 1));
  const before = shop.mails.length;
  await set(3);
  const mail = await mailTo("hlidam@example.com", /je zase skladem/);
  assert.match(mail.body.text, /Zázvor a zelený čaj — Velká/);
  // Sent once: the alert is gone, another stock change sends nothing.
  await set(4);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(
    shop.mails
      .slice(before)
      .filter((m) => m.body.to[0] === "hlidam@example.com").length,
    1,
  );
  assert.ok(
    !(await a("/api/admin/stock-alerts")).body.some(
      (r) => r.product_id === product_id && r.variant_id === variant_id,
    ),
  );
  await set(null);
});

test("verified reviews: only after shipping, once per product, shown with rating", async () => {
  const call = client(shop.url);
  const created = await call(
    "/api/orders",
    order({
      name: "Petra Svobodová",
      email: "recenze@example.com",
      items: [{ id: "pomeranc-vanilka", variant: "mala", qty: 1 }],
    }),
  );
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const token = created.body.token;
  const review = (extra = {}) =>
    call("/api/reviews", {
      token,
      reviews: [
        { product_id: "pomeranc-vanilka", rating: 5, text: "Krásně voní." },
      ],
      ...extra,
    });
  assert.equal((await review()).status, 409);
  const a = await admin();
  assert.equal(
    (
      await a("/api/admin/order-status", {
        number: created.body.number,
        status: "odeslana",
      })
    ).status,
    200,
  );
  const shipped = await mailTo("recenze@example.com", /na cestě/);
  assert.match(shipped.body.text, /Ohodnotit nákup: .*\/recenze\?t=/);
  const pending = (await call(`/api/reviews/pending?t=${token}`)).body;
  assert.equal(pending.open, true);
  assert.equal(pending.name, "Petra S.");
  assert.deepEqual(
    pending.items.map((i) => i.id),
    ["pomeranc-vanilka"],
  );
  // A product that was not in the order is ignored; a bad rating is refused.
  assert.equal(
    (
      await review({
        reviews: [{ product_id: "more-cedr", rating: 5, text: "" }],
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await review({
        reviews: [{ product_id: "pomeranc-vanilka", rating: 9 }],
      })
    ).status,
    400,
  );
  assert.equal((await review()).status, 201);
  await review({
    reviews: [{ product_id: "pomeranc-vanilka", rating: 1, text: "Podruhé" }],
  });
  const shown = (await call("/api/reviews?product=pomeranc-vanilka")).body;
  assert.equal(shown.length, 1);
  assert.equal(shown[0].name, "Petra S.");
  assert.equal(shown[0].rating, 5);
  const product = (await call("/api/products")).body.find(
    (p) => p.id === "pomeranc-vanilka",
  );
  assert.deepEqual(product.rating, { average: 5, count: 1 });
  const id = (await a("/api/admin/reviews")).body[0].id;
  await a("/api/admin/review", { id, action: "reply", reply: "Děkuji!" });
  assert.equal(
    (await call("/api/reviews?product=pomeranc-vanilka")).body[0].reply,
    "Děkuji!",
  );
  await a("/api/admin/review", { id, action: "hide" });
  assert.equal(
    (await call("/api/reviews?product=pomeranc-vanilka")).body.length,
    0,
  );
});

test("Heureka: product feed and Ověřeno zákazníky order log with opt-out", async () => {
  const feed = await fetch(`${shop.url}/api/feed/heureka.xml`);
  assert.equal(feed.status, 200);
  const xmlText = await feed.text();
  assert.match(xmlText, /<ITEM_ID>morska-sul-paculi-mala<\/ITEM_ID>/);
  assert.match(xmlText, /<ITEMGROUP_ID>morska-sul-paculi<\/ITEMGROUP_ID>/);
  assert.match(xmlText, /<PRICE_VAT>349<\/PRICE_VAT>/);
  assert.match(xmlText, /<ITEM_ID>lapac-slunce-kocicka<\/ITEM_ID>/);
  assert.doesNotMatch(xmlText, /kokos-limetka/);
  assert.match(
    xmlText,
    /<DELIVERY><DELIVERY_ID>ZASILKOVNA<\/DELIVERY_ID><DELIVERY_PRICE>109<\/DELIVERY_PRICE><\/DELIVERY>/,
  );

  const zbozi = await fetch(`${shop.url}/api/feed/zbozi.xml`);
  assert.equal(zbozi.status, 200);
  const zboziText = await zbozi.text();
  assert.match(zboziText, /xmlns="http:\/\/www.zbozi.cz\/ns\/offer\/1.0"/);
  assert.match(zboziText, /<ITEM_ID>morska-sul-paculi-mala<\/ITEM_ID>/);
  assert.match(zboziText, /<DELIVERY_ID>CESKA_POSTA_BALIKOVNA<\/DELIVERY_ID>/);
  assert.doesNotMatch(zboziText, /kokos-limetka/);

  const google = await fetch(`${shop.url}/api/feed/google.xml`);
  assert.equal(google.status, 200);
  const googleText = await google.text();
  assert.match(googleText, /<g:id>morska-sul-paculi-mala<\/g:id>/);
  assert.match(googleText, /<g:price>349.00 CZK<\/g:price>/);
  assert.match(
    googleText,
    /<g:availability>(in|out_of)_stock<\/g:availability>/,
  );
  assert.doesNotMatch(googleText, /kokos-limetka/);

  assert.equal((await client(shop.url)("/api/config")).body.heureka, false);
  const live = await startShop({
    SHOP_LIVE: "1",
    HEUREKA_API_KEY: "heureka-test-key",
  });
  try {
    const call = client(live.url);
    assert.equal((await call("/api/config")).body.heureka, true);
    const optOut = await call(
      "/api/orders",
      order({ email: "nechci@example.com", heureka_optout: true }),
    );
    assert.equal(optOut.status, 201, JSON.stringify(optOut.body));
    const yes = await call("/api/orders", order({ email: "ano@example.com" }));
    assert.equal(yes.status, 201, JSON.stringify(yes.body));
    await waitFor(
      () => live.packets.find((p) => p.includes("ano@example.com")),
      "heureka log",
    );
    const logged = live.packets
      .filter((p) => p.includes("heureka-test-key"))
      .map((p) => JSON.parse(p));
    assert.equal(logged.length, 1);
    assert.equal(logged[0].email, "ano@example.com");
    assert.equal(logged[0].orderId, Number(yes.body.number));
    assert.deepEqual(logged[0].productItemIds, ["okurka-zazvor-mata-mala"]);
  } finally {
    await live.stop();
  }
});

test("status e-mails fit the order: pickup has no carrier, review text names what was bought", async () => {
  const call = client(shop.url);
  const placed = await call(
    "/api/orders",
    order({
      email: "odber@example.com",
      shipping: "pickup",
      pickup_point: undefined,
      packeta_point_id: undefined,
      items: [{ id: "lapac-slunce-kocicka", qty: 1 }],
    }),
  );
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  const a = await admin();
  await a("/api/admin/order-status", {
    number: placed.body.number,
    status: "zaplacena",
  });
  const paid = await mailTo("odber@example.com", /Platba přijata/);
  assert.match(paid.body.text, /až bude připravená k vyzvednutí/);
  assert.doesNotMatch(paid.body.text, /Svíčky/);
  await a("/api/admin/order-status", {
    number: placed.body.number,
    status: "odeslana",
  });
  const ready = await mailTo("odber@example.com", /Objednávka je připravená/);
  assert.doesNotMatch(ready.body.text, /dopravce/);
  assert.match(ready.body.text, /Až lapač vyzkoušíte/);
});

test("3D printing on request: inquiry with a model file and a link", async () => {
  const own = await startShop();
  try {
    const call = client(own.url);
    const base = {
      type: "3d-tisk",
      size: "8 × 5 cm",
      quantity: 2,
      material: "bílá PETG",
      motif: "Cedulka se jménem na dveře",
      name: "Petr Malý",
      email: "tisk@example.com",
      consent: true,
    };
    const bad = await call("/api/inquiry", {
      ...base,
      link: "javascript:alert(1)",
    });
    assert.equal(bad.status, 400);
    const stl = Buffer.from("solid cedulka\nendsolid cedulka\n").toString(
      "base64",
    );
    const sent = await call("/api/inquiry", {
      ...base,
      link: "https://www.printables.com/model/123",
      file: { name: "cedulka.stl", type: "", data: stl },
    });
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    const mail = await waitFor(
      () =>
        own.mails.find(
          (m) =>
            m.body.to[0] === own.env.SHOP_EMAIL ||
            /Poptávka č\./.test(m.body.subject),
        ),
      "shop inquiry mail",
    );
    assert.match(mail.body.subject, /3D tisk na zakázku/);
    assert.match(mail.body.text, /printables\.com\/model\/123/);
    assert.equal(mail.body.attachments[0].filename, "cedulka.stl");

    // A larger model arrives gzipped and downloads unpacked in the admin.
    const model = "solid figurka\n" + "facet normal 0 0 1\n".repeat(20000);
    const packed = gzipSync(Buffer.from(model)).toString("base64");
    const notGzip = await call("/api/inquiry", {
      ...base,
      email: "tisk2@example.com",
      file: { name: "figurka.stl", type: "", data: stl, gzip: true },
    });
    assert.equal(notGzip.status, 400);
    const big = await call("/api/inquiry", {
      ...base,
      email: "tisk2@example.com",
      file: { name: "figurka.stl", type: "", data: packed, gzip: true },
    });
    assert.equal(big.status, 201, JSON.stringify(big.body));
    const bigMail = await waitFor(
      () =>
        own.mails.find((m) =>
          m.body.attachments?.some((f) => f.filename === "figurka.stl.gz"),
        ),
      "gzipped model mail",
    );
    assert.match(bigMail.body.text, /rozbalenou ji stáhnete v administraci/);
    const a = client(own.url);
    await a("/api/admin/login", { password: own.env.ADMIN_PASSWORD });
    const download = await a(`/api/admin/inquiry-file?id=${big.body.id}`);
    assert.equal(download.status, 200);
    assert.equal(Buffer.from(download.body).toString(), model);
  } finally {
    await own.stop();
  }
});

test("own 3D prints: added in admin, listed on /3d-tisk, own page and orderable", async () => {
  const a = await admin();
  const print = {
    id: "3d-cedulka-domov",
    name: "Cedulka Domov",
    subtitle: "Malá cedulka na dveře.",
    notes: "PLA · bílá",
    description: "Ručně vytištěná cedulka.",
    category: "3d-tisk",
    active: true,
    price: 149,
    size: "10 × 4 cm",
  };
  const created = await a("/api/admin/product", { product: print, new: true });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const call = client(shop.url);
  const listed = (await call("/api/products")).body.find(
    (p) => p.id === print.id,
  );
  assert.equal(listed.category, "3d-tisk");
  const page = await fetch(`${shop.url}/produkty/${print.id}`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /data-product="3d-cedulka-domov"/);
  const bought = await call(
    "/api/orders",
    order({ email: "tisk3d@example.com", items: [{ id: print.id, qty: 2 }] }),
  );
  assert.equal(bought.status, 201, JSON.stringify(bought.body));
  assert.equal(bought.body.pricing.items, 298);
  await a("/api/admin/product-delete", { id: print.id });
});

test("product pages carry the current price and availability in structured data", async () => {
  const productNode = async (path) => {
    const html = await (await fetch(shop.url + path)).text();
    const ld = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    );
    return JSON.parse(ld[1])["@graph"].find((n) => n["@type"] === "Product");
  };
  const candle = await productNode("/produkty/pomeranc-vanilka");
  assert.equal(candle.offers.length, 2);
  assert.ok(
    candle.offers.every((o) => o.priceCurrency === "CZK" && o.price > 0),
  );
  assert.match(candle.image[0], /svicka-pomeranc-vanilka/);
  const suncatcher = await productNode("/produkty/lapac-slunce-jezek");
  assert.equal(suncatcher.offers.price, 199);
  assert.equal(suncatcher.offers.availability, "https://schema.org/InStock");
});

test("personalised keychain checkout validates data, authoritative price and stores config", async () => {
  const call = client(shop.url);
  const config = {
    name: "Valentýnka",
    font: "pacifico",
    base: "pink",
    letter: "white",
    size: 95,
    ring: "left",
  };
  const item = {
    id: "klicenka-na-prani",
    variant: "",
    config,
    qty: 2,
    price: 1,
  };
  const r = await call(
    "/api/orders",
    order({ items: [item], shipping: "pickup", email: "klicenka@example.com" }),
  );
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.pricing.total, 258);
  assert.deepEqual(r.body.items[0].config, config);
  const bad = await call(
    "/api/orders",
    order({ items: [{ ...item, config: { ...config, font: "fake" } }] }),
  );
  assert.equal(bad.status, 400);
  const orders = await (await admin())("/api/admin/orders");
  assert.deepEqual(
    orders.body.find((o) => o.number === r.body.number).items[0].config,
    config,
  );
});

test("personalised pencil holder checkout persists the selected configuration and creates matching QR and emails", async () => {
  const call = client(shop.url);
  const item = {
    id: "pastelkovnik-na-prani",
    variant: "",
    qty: 1,
    price: 1,
    config: { name: "Eliáš", pockets: 4, base: "blue", letter: "white" },
  };
  const created = await call(
    "/api/orders",
    order({
      items: [item],
      shipping: "pickup",
      email: "pastelkovnik@example.com",
    }),
  );
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const o = created.body;
  assert.equal(o.pricing.total, 399);
  assert.equal(o.payment.vs, o.number);
  assert.match(o.payment.spayd, /AM:399\.00\*CC:CZK\*X-VS:/);
  const expected = { ...item.config, font: "pacifico" };
  assert.deepEqual(o.items[0].config, expected);
  const qr = await call(`/api/qr?t=${o.token}`);
  assert.equal(qr.status, 200);
  assert.deepEqual([...new Uint8Array(qr.body).slice(0, 4)], [137, 80, 78, 71]);
  const saved = (await (await admin())("/api/admin/orders")).body.find(
    (row) => row.number === o.number,
  );
  assert.deepEqual(saved.items[0].config, expected);
  const mail = await mailTo("pastelkovnik@example.com", new RegExp(o.number));
  assert.ok(mail.body.text.includes("Eliáš"));
  assert.ok(mail.body.html.includes(`/api/qr?t=${o.token}`));
  await mailTo("info@loomos.cz", new RegExp(`Nová objednávka ${o.number}`));
  const bad = await call(
    "/api/orders",
    order({
      items: [{ ...item, config: { ...item.config, pockets: 5 } }],
      shipping: "pickup",
    }),
  );
  assert.equal(bad.status, 400);
});

test("admin can hide filament colors and checkout rejects stale custom carts", async () => {
  const call = client(shop.url);
  const a = await admin();
  const colors = await call("/api/keychain-colors");
  assert.equal(colors.body.available.length, 9);
  assert.equal(
    (await call("/api/admin/keychain-colors", { available: ["white"] })).status,
    401,
  );
  try {
    assert.equal(
      (await a("/api/admin/keychain-colors", { available: ["white", "green"] }))
        .status,
      200,
    );
    assert.deepEqual((await call("/api/keychain-colors")).body.available, [
      "white",
      "green",
    ]);
    const r = await call(
      "/api/orders",
      order({
        items: [
          {
            id: "klicenka-na-prani",
            qty: 1,
            config: {
              name: "Valentýnka",
              font: "pacifico",
              base: "pink",
              letter: "white",
              ring: "left",
              size: 95,
            },
          },
        ],
        shipping: "pickup",
      }),
    );
    assert.equal(r.status, 409);
  } finally {
    await a("/api/admin/keychain-colors", { available: colors.body.available });
  }
});
