import { PENCIL_ID } from "./pastelkovnik-config.mjs";
import { COLORS, OFFERED_COLOR_IDS, KEYCHAIN_ID } from "./keychain-config.mjs";
import { ORDER_STATUS } from "./orders.mjs";
import { builtinPhotos, thumbSrc } from "./ui.mjs";
import { SUNCATCHER_THEMES } from "./catalog.mjs";
import { shippingKind, shippingProvider, shippingSummary } from "./pricing.mjs";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) =>
  n == null
    ? "Cena bude doplněna"
    : new Intl.NumberFormat("cs-CZ", {
        style: "currency",
        currency: "CZK",
        maximumFractionDigits: 0,
      }).format(n || 0);
const date = (t, time = true) =>
  t
    ? new Date(t * 1000).toLocaleString("cs-CZ", {
        timeZone: "Europe/Prague",
        ...(time
          ? {}
          : { hour: undefined, minute: undefined, second: undefined }),
      })
    : "";
const dayToUnix = (value, end = false) =>
  value
    ? Math.floor(
        new Date(`${value}T${end ? "23:59:59" : "00:00:00"}`).getTime() / 1000,
      )
    : null;
const unixToDay = (t) =>
  t
    ? new Date(t * 1000).toLocaleDateString("sv-SE", {
        timeZone: "Europe/Prague",
      })
    : "";

let tab = "overview";
let config = {};
let orders = [];
let filter = "aktivni";
let category = "svicky";
const CATEGORIES = {
  svicky: "Svíčky",
  "lapace-slunce": "Lapače slunce",
  "3d-tisk": "3D tisk",
};
const categoryTabs = (current) =>
  `<div class="filter-tabs admin-cats">${Object.entries(CATEGORIES)
    .map(
      ([id, label]) =>
        `<button type="button" data-category="${id}" class="${id === current ? "active" : ""}">${label}</button>`,
    )
    .join("")}</div>`;

async function api(path, data) {
  const response = await fetch("/api/admin/" + path, {
    method: data ? "POST" : "GET",
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw Error("Server e-shopu neodpovídá. Je nasazený na Cloudflare?");
  }
  if (!response.ok) {
    if (response.status === 401) showLogin();
    throw Error(result.error || "Požadavek se nepodařilo dokončit.");
  }
  return result;
}
function status(msg, error = false) {
  const el = $("#admin-status");
  el.textContent = msg;
  el.className = error ? "notice error" : "notice";
  el.hidden = !msg;
}
function showLogin() {
  $("#login-panel").hidden = false;
  $("#admin-content").hidden = true;
  $("#logout").hidden = true;
}
async function guard(fn) {
  try {
    await fn();
  } catch (err) {
    status(err.message, true);
  }
}

/* ---------- overview ---------- */
async function renderOverview(el) {
  const o = await api("overview");
  const warnings = [
    !config.mail &&
      "E-maily se neposílají: v Cloudflare chybí tajná proměnná RESEND_API_KEY.",
    !config.live &&
      "Zkušební provoz: objednávky jsou označené jako zkušební. Ostrý prodej zapnete proměnnou SHOP_LIVE=1.",
  ].filter(Boolean);
  el.innerHTML = `<div class="stats"><div class="stat">Čeká na platbu<strong>${o.awaiting_payment}</strong></div><div class="stat">Zaplaceno, k odeslání<strong>${o.to_ship}</strong></div><div class="stat">Tržby (zaplacené, ostré)<strong>${esc(o.revenue_label)}</strong></div><div class="stat">Objednávek celkem<strong>${o.orders}</strong></div><div class="stat">Registrovaných zákazníků<strong>${o.customers}</strong></div><div class="stat">Docházející zboží (≤ 2 ks)<strong>${o.low_stock}</strong></div></div>${warnings.map((w) => `<p class="notice">${esc(w)}</p>`).join("")}<div id="withdrawals"></div>`;
  const list = (await api("withdrawals")).filter((w) => !w.resolved);
  if (list.length)
    $("#withdrawals", el).innerHTML =
      `<section class="panel"><h2>Odstoupení od smlouvy k vyřízení</h2><div class="table-wrap"><table><thead><tr><th>Přijato</th><th>Objednávka</th><th>Zákazník</th><th>Zboží / důvod</th><th></th></tr></thead><tbody>${list
        .map(
          (w) =>
            `<tr><td>${date(w.created)}</td><td>${w.matched ? `<button class="inline-button" data-order="${esc(w.order_number)}">${esc(w.order_number)}</button>` : `${esc(w.order_number)} <small class="error">nespárováno</small>`}</td><td>${esc(w.name)}<br><small>${esc(w.email)}</small></td><td>${esc(w.items || "celá objednávka")}${w.reason ? `<br><small>${esc(w.reason)}</small>` : ""}</td><td><button class="inline-button" data-resolve-withdrawal="${w.id}">Vyřízeno</button></td></tr>`,
        )
        .join(
          "",
        )}</tbody></table></div><p class="muted">Zákazník má 14 dní na vrácení zboží. Peníze vraťte do 14 dnů od odstoupení, nejdříve po obdržení zboží. Pak objednávku přepněte na „Zrušeno“ (vrátí zboží na sklad) a odstoupení označte jako vyřízené.</p></section>`;
}

/* ---------- orders ---------- */
const filters = {
  aktivni: [
    "Rozpracované",
    (o) => !["dokoncena", "zrusena"].includes(o.status),
  ],
  nova: ["Čeká na platbu", (o) => o.status === "nova"],
  zaplacena: ["K odeslání", (o) => o.status === "zaplacena"],
  vse: ["Všechny", () => true],
};
async function renderOrders(el) {
  orders = await api("orders");
  const list = orders.filter(filters[filter][1]);
  el.innerHTML = `<div class="admin-toolbar"><h2>Objednávky</h2><div class="chips">${Object.entries(
    filters,
  )
    .map(
      ([k, [label]]) =>
        `<button class="chip ${k === filter ? "active" : ""}" data-filter="${k}">${label}</button>`,
    )
    .join("")}</div></div>${
    list.length
      ? `<div class="table-wrap"><table><thead><tr><th>Číslo</th><th>Zákazník</th><th>Doprava</th><th>Celkem</th><th>Stav</th><th></th></tr></thead><tbody>${list
          .map(
            (o) =>
              `<tr><td><strong>${esc(o.number)}</strong>${o.test ? ' <small class="muted">test</small>' : ""}${o.withdrawals ? ' <small class="error">odstoupení</small>' : ""}<br><small>${date(o.created)}</small></td><td>${esc(o.customer.name)}${o.registered ? ' <small class="muted">· účet</small>' : ""}<br><small>${esc(o.customer.email)}</small></td><td>${esc({ pickup: "Osobně", zasilkovna: "Výdejní místo", zbox: "Z-BOX", domu: "Domů", balikovna: "Balíkovna", balikovna_domu: "Pošta domů" }[o.shipping] || o.shipping)}</td><td>${money(o.pricing.total)}</td><td><span class="status-label">${esc(ORDER_STATUS[o.status])}</span></td><td><button class="inline-button" data-order="${esc(o.number)}">Detail →</button></td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : '<div class="panel">Žádné objednávky v tomto výběru.</div>'
  }`;
}
function orderDetail(number) {
  const o = orders.find((o) => o.number === number);
  if (!o) return;
  const p = o.pricing;
  const packeta =
    shippingKind(o.shipping) === "pickup"
      ? ""
      : shippingProvider(o.shipping) === "balikovna"
        ? '<p class="notice">Zásilku podejte u České pošty (Podání Online nebo na pobočce). Sledovací číslo pak vložte níže.</p>'
        : o.packeta?.barcode
          ? `<p class="notice">Zásilka: <strong>${esc(o.packeta.barcode)}</strong> · <a href="https://tracking.packeta.com/cs/?id=${encodeURIComponent(o.packeta.barcode.replace(/\s/g, ""))}" target="_blank" rel="noopener">sledovat</a> · štítek vytisknete v klientské sekci Zásilkovny.</p>`
          : shippingKind(o.shipping) === "point" && !o.packeta_point_id
            ? '<p class="notice">Zákazník nevybral místo na mapě — zásilku založte ručně v klientské sekci Zásilkovny.</p>'
            : !config.packeta
              ? '<p class="notice">Pro automatické zakládání zásilek nastavte v Cloudflare PACKETA_API_PASSWORD.</p>'
              : '<form id="packet-form" class="inline-form"><label>Hmotnost (kg)<input name="weight" type="number" min="0.01" max="15" step="0.01" required></label><button class="button">Vytvořit zásilku v Zásilkovně</button></form>';
  $("#admin-content").innerHTML =
    `<button id="back" class="text-link">← Zpět na objednávky</button><section class="panel"><h2>Objednávka ${esc(o.number)}</h2>${o.test ? '<p class="notice">Zkušební objednávka.</p>' : ""}${o.withdrawal ? `<p class="notice error">Zákazník odstoupil od smlouvy ${date(o.withdrawal.at)}${o.withdrawal.items ? ` — ${esc(o.withdrawal.items)}` : " — celá objednávka"}${o.withdrawal.reason ? `. Důvod: ${esc(o.withdrawal.reason)}` : ""}.</p>` : ""}<div class="order-actions">${o.invoice ? `<a class="button" href="/api/admin/invoice?order=${encodeURIComponent(o.number)}" target="_blank" rel="noopener">Faktura ${esc(o.invoice)} (PDF)</a>` : o.status !== "zrusena" ? '<button type="button" class="inline-button" id="issue-invoice">Vystavit fakturu</button><small class="muted">Faktura se vystaví a pošle sama při změně na „Zaplaceno“.</small>' : ""}<button type="button" class="inline-button danger" id="delete-order">Smazat objednávku</button></div><div class="detail-columns"><div><h3>Zákazník</h3><p>${esc(o.customer.name)}${o.registered ? " (registrovaný)" : ""}<br><a href="mailto:${esc(o.customer.email)}">${esc(o.customer.email)}</a><br>${esc(o.customer.phone)}</p><h3>Doprava</h3><p>${esc(shippingSummary(o))}${o.packeta_point_id ? ` <small>(ID ${esc(o.packeta_point_id)})</small>` : ""}</p>${o.balikovna ? `<p class="muted">Adresa na štítek (Česká pošta):<br>${esc(o.customer.name)}<br>BALÍKOVNA<br>${esc(o.balikovna.zip)} ${esc(o.balikovna.name)}<br><small>ID Balíkovny ${esc(o.balikovna.id)}</small></p>` : ""}<h3>Poznámka</h3><p>${esc(o.note || "—")}</p></div><div><h3>Položky</h3><div class="table-wrap"><table><tbody>${o.items.map((i) => `<tr><td>${i.qty}× ${esc(i.name)}${i.config && i.id === KEYCHAIN_ID ? `<br><button type="button" class="inline-button" data-keychain-export="${o.items.indexOf(i)}">3MF + STL</button>` : i.config && i.id === PENCIL_ID ? `<br><small class="muted">Zadání pro agenta Loomos – pastelkovníky: ${esc(i.config.name)}, ${esc(String(i.config.pockets))} přihrádky, ${esc(COLORS[i.config.base]?.[0] || i.config.base)} / ${esc(COLORS[i.config.letter]?.[0] || i.config.letter)}</small>` : ""}</td><td>${money(i.total)}</td></tr>`).join("")}${p.memberSavings ? `<tr><td>Sleva s účtem 5 %</td><td>−${money(p.memberSavings)}</td></tr>` : ""}${p.codeDiscount ? `<tr><td>Kód ${esc(p.code)}</td><td>−${money(p.codeDiscount)}</td></tr>` : ""}<tr><td>Doprava</td><td>${money(p.shippingPrice)}</td></tr><tr><td><strong>Celkem (VS ${esc(o.number)})</strong></td><td><strong>${money(p.total)}</strong></td></tr></tbody></table></div><p class="muted">Vytvořeno ${date(o.created)} · <a href="/objednavka.html?t=${esc(o.token)}" target="_blank" rel="noopener">stránka pro zákazníka</a></p></div></div>${packeta}<form id="status-form" class="inline-form"><label>Stav objednávky<select name="status" ${o.status === "zrusena" ? "disabled" : ""}>${Object.entries(
      ORDER_STATUS,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${o.status === k ? "selected" : ""}>${v}</option>`,
      )
      .join(
        "",
      )}</select></label><label>Sledovací číslo zásilky<input name="tracking" maxlength="40" value="${esc(o.tracking || "")}" placeholder="${esc(o.packeta?.barcode || "např. Z 123 456 7890")}"></label><label class="wide">Vzkaz pro zákazníka (nepovinné, uvidí ho v e-mailu i u objednávky)<textarea name="note" rows="2" maxlength="500" placeholder="např. Svíčky jsme zabalili s malým dárkem."></textarea></label><label class="check"><input type="checkbox" name="notify" checked>Poslat zákazníkovi e-mail</label><button class="button" ${o.status === "zrusena" ? "disabled" : ""}>Uložit stav</button></form><p class="muted">Zrušení vrátí zboží zpět na sklad. Při změně na „Zaplaceno“ dostane zákazník potvrzení o přijetí platby.</p>${o.history?.length ? `<h3>Historie</h3><ul class="history">${o.history.map((h) => `<li>${date(h.at)} — ${esc(ORDER_STATUS[h.status] || h.status)}${h.note ? `<br><small>Vzkaz: ${esc(h.note)}</small>` : ""}</li>`).join("")}</ul>` : ""}</section>`;
  $("#admin-content")
    .querySelectorAll("[data-keychain-export]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        guard(async () => {
          const { makeGeometry, meshes, loadFont, export3mf, exportStl } =
            await import("./keychain-mesh.mjs");
          const { zipSync } = await import("fflate");
          const config = o.items[Number(button.dataset.keychainExport)].config;
          const geometry = makeGeometry(config, await loadFont(config.font)),
            parts = meshes(geometry);
          const files = {
            "klicenka.3mf": export3mf(geometry, parts),
            "podklad.stl": exportStl(parts.base),
            "napis.stl": exportStl(parts.letters),
          };
          try {
            files["klicenka.stl"] = exportStl(parts.whole);
          } catch {
            /* Separate closed colour meshes and 3MF are available. */
          }
          const url = URL.createObjectURL(
            new Blob([zipSync(files)], { type: "application/zip" }),
          );
          const link = document.createElement("a");
          link.href = url;
          link.download = `loomos-${o.number}-${Number(button.dataset.keychainExport) + 1}.zip`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 15000);
        }),
      ),
    );
  $("#back").onclick = () => show("orders");
  $("#issue-invoice")?.addEventListener("click", () =>
    guard(async () => {
      const r = await api("invoice", { number });
      orders = await api("orders");
      orderDetail(number);
      status(`Faktura ${r.number} je vystavená.`);
    }),
  );
  $("#delete-order").addEventListener("click", () => {
    if (
      !confirm(
        `Opravdu trvale smazat objednávku ${number}? Zboží se vrátí na sklad. Tuto akci nelze vrátit.`,
      )
    )
      return;
    guard(async () => {
      await api("order-delete", { number });
      status(`Objednávka ${number} je smazaná.`);
      await show("orders");
    });
  });
  $("#status-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    if (
      f.elements.status.value === "zrusena" &&
      !confirm("Opravdu objednávku zrušit? Zboží se vrátí na sklad.")
    )
      return;
    guard(async () => {
      await api("order-status", {
        number,
        status: f.elements.status.value,
        tracking: f.elements.tracking.value,
        note: f.elements.note.value,
        notify: f.elements.notify.checked,
      });
      orders = await api("orders");
      orderDetail(number);
      status("Stav objednávky je uložený.");
    });
  });
  $("#packet-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    if (!confirm("Vytvořit skutečnou zásilku v Zásilkovně?")) return;
    f.querySelector("button").disabled = true;
    guard(async () => {
      try {
        const packet = await api("packeta-packet", {
          number,
          weight: Number(f.elements.weight.value),
        });
        orders = await api("orders");
        orderDetail(number);
        status("Zásilka vytvořena: " + (packet.barcode || packet.id));
      } finally {
        f.querySelector("button").disabled = false;
      }
    });
  });
}

/* ---------- stock ---------- */
async function renderStock(el) {
  const [allRows, waiting] = await Promise.all([
    api("stock"),
    api("stock-alerts"),
  ]);
  const rows = allRows.filter((r) => r.category === category);
  const waitingFor = (r) =>
    waiting.find(
      (w) => w.product_id === r.product_id && w.variant_id === r.variant_id,
    )?.count || 0;
  el.innerHTML = `<div class="admin-toolbar"><h2>Sklad a ceny</h2>${categoryTabs(category)}</div><p class="muted">Ceny v Kč můžete měnit přímo zde. Prázdná běžná cena znamená, že produkt nelze objednat. Prázdný sklad se nehlídá, 0 znamená vyprodáno. Prázdná zlevněná cena ukončí slevu.</p><p class="muted">Nejnižší cenu za 30 dní před začátkem slevy počítám z historie. Dokud není úplných 30 dní záznamů, při první slevě vyplňte ověřenou nejnižší cenu za předchozích 30 dní. Nejde o libovolnou původní cenu. Při postupném zlevňování v jedné akci se reference zachová.</p><div class="table-wrap"><table class="stock-price-table"><thead><tr><th>Produkt</th><th>Běžná cena Kč</th><th>Zlevněná cena Kč</th><th>Nejnižší cena před slevou Kč</th><th>Kusů skladem</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr data-revision="${r.revision}" class="${r.quantity === 0 ? "sold-out" : r.quantity !== null && r.quantity <= 2 ? "low" : ""}"><td>${esc(r.name)}${r.active ? "" : ' <small class="muted">(není v e-shopu)</small>'}<br><small>Aktuálně: ${money(r.price)}</small>${waitingFor(r) ? `<br><small class="status-label">Hlídá ${waitingFor(r)}× — po naskladnění dostanou e-mail</small>` : ""}</td><td><input class="regular-price-input" type="number" min="1" max="100000" step="1" value="${r.regular_price ?? ""}" placeholder="neprodává se" aria-label="Běžná cena ${esc(r.name)}"></td><td><input class="sale-price-input" type="number" min="1" max="100000" step="1" value="${r.sale_price ?? ""}" placeholder="bez slevy" aria-label="Zlevněná cena ${esc(r.name)}"></td><td><input class="reference-price-input" type="number" min="1" max="100000" step="1" value="${r.lowest_30 ?? ""}" placeholder="při neúplné historii" aria-label="Ověřená nejnižší cena za 30 dní ${esc(r.name)}"><small>Historie od ${unixToDay(r.tracked_since)}</small></td><td><input class="stock-input" type="number" min="0" max="100000" step="1" value="${r.quantity ?? ""}" placeholder="nehlídá se" data-product="${esc(r.product_id)}" data-variant="${esc(r.variant_id)}" aria-label="Počet kusů ${esc(r.name)}"></td><td><button class="inline-button" data-save-stock>Uložit</button></td></tr>`).join("")}</tbody></table></div><div class="stock-save-all"><button type="button" class="button" data-save-all-stock disabled>Uložit všechny změny</button><span class="muted" data-save-all-note>Upravte libovolné řádky a uložte je najednou.</span></div>`;
  if (category === "3d-tisk") {
    const { available } = await api("keychain-colors");
    const panel = document.createElement("section");
    panel.className = "panel";
    panel.innerHTML = `<h3>Filamenty pro klíčenky a pastelkovníky</h3><p class="muted">Zaškrtnuté barvy jsou v obou konfigurátorech dostupné. Pro dočasně vyprodanou barvu zrušte zaškrtnutí.</p><form id="keychain-color-form"><div class="kc-admin-palette">${OFFERED_COLOR_IDS.map((id) => `<label><input type="checkbox" name="color" value="${id}" ${available.includes(id) ? "checked" : ""}><span class="kc-chip kc-${id}" aria-hidden="true"></span>${esc(COLORS[id][0])}</label>`).join("")}</div><button class="button" type="submit">Uložit dostupnost barev</button></form>`;
    el.append(panel);
    panel.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector("button");
      if (button.disabled) return;
      button.disabled = true;
      guard(async () => {
        try {
          await api("keychain-colors", {
            available: new FormData(form).getAll("color"),
          });
          status("Dostupnost filamentů je uložená.");
        } finally {
          button.disabled = false;
        }
      });
    });
  }
}
function stockPayload(row) {
  const input = $(".stock-input", row);
  const number = (selector) => {
    const value = $(selector, row).value.trim();
    return value === "" ? null : Number(value);
  };
  return {
    product_id: input.dataset.product,
    variant_id: input.dataset.variant,
    revision: Number(row.dataset.revision),
    quantity: number(".stock-input"),
    regular_price: number(".regular-price-input"),
    sale_price: number(".sale-price-input"),
    confirmed_lowest_30: number(".reference-price-input"),
  };
}
async function saveStock(row) {
  const inputs = [...row.querySelectorAll("input")];
  if (inputs.some((i) => !i.reportValidity())) return;
  const button = $("[data-save-stock]", row);
  if (button.disabled) return;
  button.disabled = true;
  try {
    await api("prices", stockPayload(row));
    status("Sklad i ceny jsou uložené.");
    await show("stock");
  } finally {
    button.disabled = false;
  }
}
/** Saves every edited row in one go; rows that fail are named in the status message. */
async function saveAllStock() {
  const changed = [
    ...document.querySelectorAll(".stock-price-table tr.changed"),
  ];
  if (!changed.length) return;
  for (const row of changed)
    if ([...row.querySelectorAll("input")].some((i) => !i.reportValidity()))
      return;
  const button = $("[data-save-all-stock]");
  button.disabled = true;
  const failed = [];
  for (const [i, row] of changed.entries()) {
    status(`Ukládám ${i + 1} z ${changed.length}…`);
    try {
      await api("prices", stockPayload(row));
    } catch (error) {
      failed.push(
        `${row.cells[0].firstChild.textContent.trim()}: ${error.message}`,
      );
    }
  }
  await show("stock");
  if (failed.length)
    status(
      `Uloženo ${changed.length - failed.length} z ${changed.length}. Neuložilo se — ${failed.join("; ")}`,
      true,
    );
  else
    status(
      changed.length === 1
        ? "Změna je uložená."
        : `Uloženo ${changed.length} změn.`,
    );
}
function markStockChanged(input) {
  const row = input.closest(".stock-price-table tr");
  if (!row) return;
  row.classList.add("changed");
  const count = document.querySelectorAll(
    ".stock-price-table tr.changed",
  ).length;
  const button = $("[data-save-all-stock]");
  button.disabled = false;
  button.textContent = `Uložit všechny změny (${count})`;
  $("[data-save-all-note]").textContent =
    count === 1 ? "1 upravený řádek" : `${count} upravených řádků`;
}

/* ---------- products ---------- */
const lines = (v) =>
  String(v || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const intOrNull = (v) => (String(v).trim() === "" ? null : Number(v));
let products = [];
async function renderProducts(el) {
  products = await api("products");
  const list = products.filter((p) => p.category === category);
  el.innerHTML = `<div class="admin-toolbar"><h2>Produkty</h2>${categoryTabs(category)}<button type="button" class="button" data-product-new>＋ Nový produkt</button></div><p class="muted">Změny se v e-shopu projeví hned. Stránky produktů z původní nabídky se pro vyhledávače aktualizují při příštím nasazení webu.</p><div class="table-wrap"><table><thead><tr><th>Produkt</th><th>Cena</th><th>V e-shopu</th><th></th></tr></thead><tbody>${
    list
      .map(
        (p) =>
          `<tr><td class="product-cell">${thumbSrc(p) ? `<img class="product-thumb" src="${thumbSrc(p)}" alt="" width="48" height="48" loading="lazy">` : ""}<strong>${esc(p.name)}</strong>${p.badge ? ` <small class="status-label">${esc(p.badge)}</small>` : ""}<br><small class="muted">${esc(p.id)}${p.edited ? " · upraveno v adminu" : ""}</small></td><td>${p.variants?.length ? p.variants.map((v) => `${esc(v.name)} ${money(v.price)}`).join("<br>") : money(p.price)}${p.bulk || p.variants?.some((v) => v.bulk) ? '<br><small class="muted">s množstevní cenou</small>' : ""}</td><td>${p.deleted ? '<span class="status-label">Smazáno</span>' : p.active ? "Ano" : "Ne"}</td><td>${p.deleted ? `<button type="button" class="inline-button" data-product-restore="${esc(p.id)}">Obnovit</button>` : `<button type="button" class="inline-button" data-product-edit="${esc(p.id)}">Upravit</button> <button type="button" class="inline-button danger" data-product-delete="${esc(p.id)}">Smazat</button>`}</td></tr>`,
      )
      .join("") ||
    '<tr><td colspan="4">V této kategorii zatím nic není.</td></tr>'
  }</tbody></table></div><section class="panel" id="product-editor" hidden></section>`;
}
function productForm(p, isNew) {
  const candle = (p.category || category) === "svicky";
  const sun = (p.category || category) === "lapace-slunce";
  const variant = (id) => p.variants?.find((v) => v.id === id) || {};
  const bulk = p.bulk || {};
  const v = (x) => esc(x ?? "");
  const variantFields = (id, label) => {
    const x = variant(id);
    return `<fieldset class="variant-fields"><legend>${label}</legend><label>${isNew ? "Výchozí cena (Kč)" : "Cena (Kč) — mění se v Sklad a ceny"}<input name="${id}_price" type="number" min="1" value="${v(x.regular_price ?? x.price)}" ${isNew ? "required" : "readonly"}></label><label>Popis velikosti<input name="${id}_detail" maxlength="120" value="${v(x.detail)}"></label><label>Hoří (hodin)<input name="${id}_burn" type="number" min="1" max="500" value="${v(x.burn_hours)}"></label></fieldset>`;
  };
  const editor = $("#product-editor");
  editor.hidden = false;
  editor.innerHTML = `<h3>${isNew ? "Nový produkt" : "Upravit: " + esc(p.name)}</h3><form id="product-form" class="product-admin" data-new="${isNew ? "1" : ""}" data-category="${esc(p.category || category)}">
    <label>Kód produktu (do adresy)<input name="product_id" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="60" value="${v(p.id)}" ${isNew ? "" : "readonly"} placeholder="např. lapac-slunce-kocka"><small>malá písmena bez diakritiky a pomlčky; později nejde změnit</small></label>
    <label>Název<input name="name" required maxlength="120" value="${v(p.name)}"></label>
    <label>Podnadpis<input name="subtitle" maxlength="160" value="${v(p.subtitle)}"></label>
    <label>Krátký popis na kartě<input name="notes" maxlength="160" value="${v(p.notes)}" placeholder="${candle ? "např. Vanilka · santal · pačuli" : "např. Statické přilnutí ke sklu"}"></label>
    <label class="wide">Popis<textarea name="description" rows="4" maxlength="2000">${v(p.description)}</textarea></label>
    ${
      candle
        ? `${variantFields("mala", "Malá svíčka")}${variantFields("velka", "Velká svíčka")}
    <label>Hlava (vonné tóny)<input name="top" maxlength="160" value="${v(p.pyramid?.top)}"></label>
    <label>Srdce<input name="heart" maxlength="160" value="${v(p.pyramid?.heart)}"></label>
    <label>Základ<input name="base" maxlength="160" value="${v(p.pyramid?.base)}"></label>
    <label>Charakter (oddělte čárkou, max. 4)<input name="character" maxlength="100" value="${v((p.character || []).join(", "))}" placeholder="sladká, hřejivá"></label>
    <fieldset class="variant-fields"><legend>Dárek</legend><label class="check"><input type="checkbox" name="pro_ni" ${p.gift?.includes("pro-ni") ? "checked" : ""}>Pro ni</label><label class="check"><input type="checkbox" name="pro_nej" ${p.gift?.includes("pro-nej") ? "checked" : ""}>Pro něj</label></fieldset>`
        : `<label>${isNew ? "Výchozí cena za kus (Kč, prázdné = cenu připravuji)" : "Cena za kus (Kč) — mění se v Sklad a ceny"}<input name="price" type="number" min="1" value="${v(p.regular_price ?? p.price)}" ${isNew ? "" : "readonly"}></label>
    <label>Množstevní cena od (ks)<input name="bulk_min" type="number" min="2" max="100" value="${v(bulk.min_qty)}" placeholder="např. 2"></label>
    <label>Množstevní cena za kus (Kč)<input name="bulk_price" type="number" min="1" value="${v(bulk.price)}" placeholder="např. 175"></label>`
    }
    ${!sun ? "" : `<fieldset class="variant-fields"><legend>Témata (filtr na stránce Lapače slunce)</legend>${SUNCATCHER_THEMES.map(([id, label]) => `<label class="check"><input type="checkbox" name="theme_${id}" ${p.themes?.includes(id) ? "checked" : ""}>${label}</label>`).join("")}</fieldset>`}
    ${candle ? "" : `<label>Velikost (nepovinné)<input name="size" maxlength="40" value="${v(p.size)}" placeholder="např. 14 × 16 cm"><small>ukáže se na kartě i u produktu</small></label>`}
    <label>Štítek (nepovinné)<input name="badge" maxlength="40" value="${v(p.badge)}" placeholder="např. Nejoblíbenější vůně, Novinka"></label>
    <label class="check"><input type="checkbox" name="active" ${p.active ? "checked" : ""}>Zobrazit v e-shopu</label>
    <div class="wide product-actions"><button class="button">Uložit produkt</button>${!isNew && p.edited ? `<button type="button" class="inline-button danger" data-product-reset="${v(p.id)}">${p.bundled ? "Vrátit původní údaje" : "Smazat produkt"}</button>` : ""}<button type="button" class="inline-button" data-product-close>Zavřít</button></div>
  </form>${isNew ? '<p class="muted">Fotky přidáte po uložení produktu.</p>' : photoAdmin(p)}`;
  editor.scrollIntoView({ behavior: "smooth" });
}
function photoAdmin(p) {
  const images = p.images || [];
  const builtin = images.length ? [] : builtinPhotos(p);
  const figure = (src, i, data) =>
    `<figure><img src="${src}" alt="Fotka ${i + 1}" width="120" height="120" loading="lazy"><figcaption>${i === 0 ? '<span class="status-label">Hlavní</span>' : `<button type="button" class="inline-button" ${data}-main="${i}">Nastavit jako hlavní</button>`}<button type="button" class="inline-button danger" ${data}-delete="${i}">Smazat</button></figcaption></figure>`;
  if (builtin.length)
    return `<section class="photo-admin" data-photo-product="${esc(p.id)}" data-builtin="${esc(JSON.stringify(builtin))}"><h3>Fotky (${builtin.length})</h3><p class="muted">Tyto fotky jsou teď na webu. První je hlavní — ukáže se v obchodě, v košíku i nahoře v detailu. Když přidáte další nebo vyberete jinou hlavní, uloží se sem i tyto, ať o ně nepřijdete.</p><div class="photo-admin-grid">${builtin.map((src, i) => figure(src, i, "data-builtin")).join("")}</div><label class="inline-button photo-upload">＋ Přidat fotky<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-photo-upload hidden></label></section>`;
  return `<section class="photo-admin" data-photo-product="${esc(p.id)}"><h3>Fotky${images.length ? ` (${images.length})` : ""}</h3><p class="muted">První fotka je hlavní — ukáže se v obchodě, v košíku i nahoře v detailu. Fotky se před nahráním samy zmenší.</p><div class="photo-admin-grid">${
    images
      .map(
        (img, i) =>
          `<figure><img src="/api/img?id=${img.id}" alt="" width="120" height="120" loading="lazy"><figcaption>${i === 0 ? '<span class="status-label">Hlavní</span>' : `<button type="button" class="inline-button" data-photo-main="${img.id}">Nastavit jako hlavní</button>`}<button type="button" class="inline-button danger" data-photo-delete="${img.id}">Smazat</button></figcaption></figure>`,
      )
      .join("") ||
    '<p class="muted">Zatím bez vlastních fotek — zobrazuje se ilustrační obrázek.</p>'
  }</div><label class="inline-button photo-upload">＋ Přidat fotky<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-photo-upload hidden></label></section>`;
}
/** Scale a photo to max. 1600 px and encode it as WebP (JPEG where WebP is not supported). */
async function preparePhoto(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type) =>
    new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
  let blob = await encode("image/webp");
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg");
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  return { type: blob.type, data, width: canvas.width, height: canvas.height };
}
/** Copies the website's own photos into admin photos (same order) and returns their new ids. */
async function importBuiltin(productId, sources) {
  const ids = [];
  for (const [i, src] of sources.entries()) {
    status(`Ukládám fotku z webu ${i + 1} z ${sources.length}…`);
    const blob = await (await fetch(src)).blob();
    const file = new File([blob], `foto-${i + 1}.webp`, { type: blob.type });
    const result = await api("product-image", {
      product_id: productId,
      ...(await preparePhoto(file)),
    });
    ids.push(result.id);
  }
  return ids;
}
const builtinOf = (section) =>
  section.dataset.builtin ? JSON.parse(section.dataset.builtin) : [];
async function reopenProduct(id) {
  products = await api("products");
  const product = products.find((p) => p.id === id);
  if (product) productForm(product, false);
}
function productFromForm(form) {
  const f = form.elements;
  const candle = form.dataset.category === "svicky";
  const product = {
    id: f.product_id.value.trim(),
    name: f.name.value.trim(),
    subtitle: f.subtitle.value.trim(),
    notes: f.notes.value.trim(),
    description: f.description.value.trim(),
    category: form.dataset.category,
    active: f.active.checked,
  };
  if (f.badge.value.trim()) product.badge = f.badge.value.trim();
  if (f.size?.value.trim()) product.size = f.size.value.trim();
  if (form.dataset.category === "lapace-slunce") {
    const themes = SUNCATCHER_THEMES.map(([id]) => id).filter(
      (id) => f["theme_" + id]?.checked,
    );
    if (themes.length) product.themes = themes;
  }
  if (candle) {
    product.variants = [
      ["mala", "Malá"],
      ["velka", "Velká"],
    ].map(([id, name]) => {
      const value = f[id + "_price"].value;
      const variant = { id, name, price: value === "" ? null : Number(value) };
      if (f[id + "_detail"].value.trim())
        variant.detail = f[id + "_detail"].value.trim();
      if (f[id + "_burn"].value)
        variant.burn_hours = Number(f[id + "_burn"].value);
      return variant;
    });
    product.price = product.variants[0].price;
    if (f.top.value.trim() || f.heart.value.trim())
      product.pyramid = {
        top: f.top.value.trim(),
        heart: f.heart.value.trim(),
        ...(f.base.value.trim() ? { base: f.base.value.trim() } : {}),
      };
    const character = lines(f.character.value).slice(0, 4);
    if (character.length) product.character = character;
    const gift = [
      f.pro_ni.checked && "pro-ni",
      f.pro_nej.checked && "pro-nej",
    ].filter(Boolean);
    if (gift.length) product.gift = gift;
  } else {
    product.price = f.price.value === "" ? null : Number(f.price.value);
    const min = intOrNull(f.bulk_min.value);
    const price = intOrNull(f.bulk_price.value);
    if (min !== null || price !== null) {
      if (min === null || price === null)
        throw new Error("Vyplňte u množstevní ceny počet kusů i cenu.");
      product.bulk = { min_qty: min, price };
    }
  }
  return product;
}

/* ---------- reviews ---------- */
async function renderReviews(el) {
  const [list, catalog] = await Promise.all([api("reviews"), api("products")]);
  const nameOf = (id) => catalog.find((p) => p.id === id)?.name || id;
  const starsText = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  el.innerHTML = `<div class="admin-toolbar"><h2>Recenze</h2><span class="muted">${list.length} celkem</span></div><p class="muted">Hodnotit mohou jen zákazníci odeslaných objednávek (odkaz jim přijde v e-mailu o odeslání). Hodnocení se zveřejní hned. Skrývejte jen vulgární nebo nesouvisející — negativní hodnocení skrýt nesmíte, místo toho na něj veřejně odpovězte.</p>${
    list.length
      ? list
          .map(
            (r) =>
              `<section class="panel review-admin ${r.hidden ? "is-hidden" : ""}"><div class="admin-toolbar"><h3>${esc(nameOf(r.product_id))} <span class="review-stars-text">${starsText(r.rating)}</span></h3><small class="muted">${date(r.created)} · objednávka ${esc(r.order_number)}${r.hidden ? " · skryto" : ""}</small></div><p><strong>${esc(r.name)}</strong>${r.text ? ": " + esc(r.text) : ""}</p><form class="inline-form review-reply-form" data-review="${r.id}"><label class="wide">Veřejná odpověď<textarea name="reply" rows="2" maxlength="1000">${esc(r.reply)}</textarea></label><button class="inline-button">Uložit odpověď</button><button type="button" class="inline-button ${r.hidden ? "" : "danger"}" data-review-toggle="${r.id}" data-hidden="${r.hidden ? "1" : ""}">${r.hidden ? "Znovu zobrazit" : "Skrýt"}</button></form></section>`,
          )
          .join("")
      : '<div class="panel">Zatím žádná hodnocení. Zákazníci dostanou odkaz v e-mailu, až objednávku označíte jako odeslanou.</div>'
  }`;
}

/* ---------- inquiries ---------- */
async function renderInquiries(el) {
  const list = await api("inquiries");
  el.innerHTML = `<div class="admin-toolbar"><h2>Lapače na přání — poptávky</h2><span class="muted">${((n) => (n === 1 ? "1 nová" : n >= 2 && n <= 4 ? `${n} nové` : `${n} nových`))(list.filter((i) => i.status === "nova").length)}</span></div>${
    list.length
      ? list
          .map(
            (i) =>
              `<section class="panel inquiry ${i.status}"><div class="admin-toolbar"><h3>č. ${i.id} · ${esc(i.type_label)}${i.status === "nova" ? ' <span class="status-label">Nová</span>' : ""}</h3><small class="muted">${date(i.created)}</small></div><p><strong>${esc(i.name)}</strong> · <a href="mailto:${esc(i.email)}?subject=${encodeURIComponent("Vaše poptávka č. " + i.id + " — LOOMOS")}">${esc(i.email)}</a>${i.phone ? " · " + esc(i.phone) : ""}</p><p class="muted">Velikost: ${esc(i.size || "—")} · Počet: ${i.quantity} ks · Materiál: ${esc(i.material || "nevím")} · Termín: ${esc(i.deadline || "—")}${i.link ? ` · <a href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">Odkaz na model →</a>` : ""}</p><p class="pre">${esc(i.motif)}</p><div class="order-actions">${i.file_name ? `<a class="inline-button" href="/api/admin/inquiry-file?id=${i.id}">Stáhnout přílohu (${esc(i.file_name)})</a>` : '<span class="muted">Bez přílohy</span>'}<button type="button" class="inline-button" data-inquiry="${i.id}" data-status="${i.status === "nova" ? "vyrizena" : "nova"}">${i.status === "nova" ? "Označit jako vyřízenou" : "Vrátit mezi nové"}</button><button type="button" class="inline-button danger" data-inquiry="${i.id}" data-delete>Smazat</button></div></section>`,
          )
          .join("")
      : '<div class="panel">Zatím žádné poptávky. Formulář je na stránce <a href="/poptavka.html" target="_blank" rel="noopener">Lapač na přání</a>.</div>'
  }<p class="muted">Poptávka vám přijde i e-mailem (s přílohou); odpovědět můžete přímo na něj.</p>`;
}

/* ---------- customers ---------- */
async function renderCustomers(el) {
  const list = await api("customers");
  el.innerHTML = `<div class="admin-toolbar"><h2>Registrovaní zákazníci</h2><span class="muted">${list.length} celkem</span></div>${
    list.length
      ? `<div class="table-wrap"><table><thead><tr><th>Zákazník</th><th>Registrace</th><th>Objednávky</th><th>Utraceno</th><th>Stav</th><th></th></tr></thead><tbody>${list
          .map(
            (c) =>
              `<tr><td>${esc(c.name)}<br><small><a href="mailto:${esc(c.email)}">${esc(c.email)}</a>${c.phone ? " · " + esc(c.phone) : ""}</small></td><td>${unixToDay(c.created)}</td><td>${c.orders}</td><td>${money(c.spent)}</td><td>${c.blocked ? '<span class="status-label">Zablokovaný</span>' : "Aktivní"}</td><td><button class="inline-button" data-customer="${c.id}" data-action="${c.blocked ? "unblock" : "block"}">${c.blocked ? "Odblokovat" : "Zablokovat"}</button> <button class="inline-button danger" data-customer="${c.id}" data-action="delete">Smazat</button></td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : '<div class="panel">Zatím se nikdo nezaregistroval.</div>'
  }<p class="muted">Hesla nevidíte ani vy — zákazník si je obnoví sám přes „Zapomněli jste heslo?“. Smazáním účtu objednávky zůstanou kvůli účetnictví.</p>`;
}

/* ---------- discount codes ---------- */
async function renderCodes(el) {
  const list = await api("codes");
  el.innerHTML = `<div class="admin-toolbar"><h2>Slevové kódy</h2></div><section class="panel"><h3>Nový kód / úprava</h3><form id="code-form" class="code-admin"><label>Kód<input name="code" required maxlength="40" pattern="[A-Za-z0-9_\-]{3,40}" placeholder="např. VANOCE10"></label><label>Typ<select name="type"><option value="percent">Procenta (%)</option><option value="fixed">Částka (Kč)</option></select></label><label>Hodnota<input name="value" type="number" min="1" max="100000" required></label><label>Minimální nákup (Kč)<input name="min_total" type="number" min="0" placeholder="bez limitu"></label><label>Max. počet použití<input name="max_uses" type="number" min="1" placeholder="neomezeně"></label><label>Platí od<input name="valid_from" type="date"></label><label>Platí do<input name="valid_to" type="date"></label><label>Poznámka<input name="note" maxlength="200"></label><label class="check"><input type="checkbox" name="active" checked>Aktivní</label><button class="button">Uložit kód</button></form><p class="muted">Kód se počítá ze zboží po slevě 5 % pro registrované; na dopravu se nevztahuje.</p></section>${
    list.length
      ? `<div class="table-wrap"><table><thead><tr><th>Kód</th><th>Sleva</th><th>Podmínky</th><th>Použito</th><th>Stav</th><th></th></tr></thead><tbody>${list
          .map(
            (c) =>
              `<tr><td><strong>${esc(c.code)}</strong>${c.note ? `<br><small>${esc(c.note)}</small>` : ""}</td><td>${c.type === "percent" ? c.value + " %" : money(c.value)}</td><td>${[c.min_total ? `od ${money(c.min_total)}` : "", c.valid_from ? `od ${unixToDay(c.valid_from)}` : "", c.valid_to ? `do ${unixToDay(c.valid_to)}` : ""].filter(Boolean).join(", ") || "—"}</td><td>${c.uses}${c.max_uses ? " / " + c.max_uses : ""}</td><td>${c.active ? "Aktivní" : "Vypnutý"}</td><td><button class="inline-button" data-edit-code="${esc(c.code)}">Upravit</button> <button class="inline-button danger" data-delete-code="${esc(c.code)}">Smazat</button></td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : ""
  }`;
  const form = $("#code-form");
  el.addEventListener("click", (e) => {
    const edit = e.target.closest("[data-edit-code]");
    if (!edit) return;
    const c = list.find((c) => c.code === edit.dataset.editCode);
    form.elements.code.value = c.code;
    form.elements.type.value = c.type;
    form.elements.value.value = c.value;
    form.elements.min_total.value = c.min_total || "";
    form.elements.max_uses.value = c.max_uses ?? "";
    form.elements.valid_from.value = unixToDay(c.valid_from);
    form.elements.valid_to.value = unixToDay(c.valid_to);
    form.elements.note.value = c.note;
    form.elements.active.checked = c.active;
    form.scrollIntoView({ behavior: "smooth" });
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const num = (v) => (v === "" ? null : Number(v));
    guard(async () => {
      await api("codes", {
        code: form.elements.code.value,
        type: form.elements.type.value,
        value: num(form.elements.value.value),
        min_total: num(form.elements.min_total.value),
        max_uses: num(form.elements.max_uses.value),
        valid_from: dayToUnix(form.elements.valid_from.value),
        valid_to: dayToUnix(form.elements.valid_to.value, true),
        note: form.elements.note.value,
        active: form.elements.active.checked,
      });
      status("Slevový kód je uložený.");
      await show("codes");
    });
  });
}

/* ---------- navigation ---------- */
const views = {
  overview: renderOverview,
  orders: renderOrders,
  products: renderProducts,
  inquiries: renderInquiries,
  reviews: renderReviews,
  stock: renderStock,
  customers: renderCustomers,
  codes: renderCodes,
};
async function show(next) {
  tab = next;
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  const el = $("#admin-content");
  el.hidden = false;
  $("#login-panel").hidden = true;
  $("#logout").hidden = false;
  el.replaceWith(el.cloneNode(false));
  const fresh = $("#admin-content");
  fresh.innerHTML = '<p class="muted">Načítám…</p>';
  await guard(() => views[tab](fresh));
}

document.querySelectorAll("[data-tab]").forEach((b) =>
  b.addEventListener("click", () => {
    status("");
    show(b.dataset.tab);
  }),
);
document.addEventListener("click", (e) => {
  if (!e.target.closest("#admin-content")) return;
  const order = e.target.closest("[data-order]");
  if (order)
    guard(async () => {
      if (!orders.some((o) => o.number === order.dataset.order))
        orders = await api("orders");
      orderDetail(order.dataset.order);
    });
  const resolve = e.target.closest("[data-resolve-withdrawal]");
  if (resolve)
    guard(async () => {
      await api("withdrawal-resolved", {
        id: Number(resolve.dataset.resolveWithdrawal),
      });
      await show("overview");
    });
  const chip = e.target.closest("[data-filter]");
  if (chip) {
    filter = chip.dataset.filter;
    show("orders");
  }
  const toggle = e.target.closest("[data-review-toggle]");
  if (toggle) {
    guard(async () => {
      await api("review", {
        id: Number(toggle.dataset.reviewToggle),
        action: toggle.dataset.hidden ? "show" : "hide",
      });
      await show("reviews");
    });
    return;
  }
  const inq = e.target.closest("[data-inquiry]");
  if (inq) {
    if (inq.hasAttribute("data-delete") && !confirm("Smazat poptávku?")) return;
    guard(async () => {
      await api("inquiry", {
        id: Number(inq.dataset.inquiry),
        ...(inq.hasAttribute("data-delete")
          ? { action: "delete" }
          : { status: inq.dataset.status }),
      });
      await show("inquiries");
    });
    return;
  }
  const cat = e.target.closest("[data-category]");
  if (cat && cat.tagName === "BUTTON") {
    category = cat.dataset.category;
    show(tab);
    return;
  }
  if (e.target.closest("[data-product-new]"))
    productForm({ category, active: false }, true);
  const edit = e.target.closest("[data-product-edit]");
  if (edit)
    productForm(
      products.find((p) => p.id === edit.dataset.productEdit),
      false,
    );
  const productDelete = e.target.closest("[data-product-delete]");
  if (productDelete) {
    const product = products.find(
      (p) => p.id === productDelete.dataset.productDelete,
    );
    if (
      !confirm(
        `Smazat produkt „${product?.name}“? Zmizí z e-shopu i ze skladu.${product?.bundled ? " Půjde ho obnovit." : ""}`,
      )
    )
      return;
    guard(async () => {
      await api("product-delete", { id: productDelete.dataset.productDelete });
      status(`Produkt „${product?.name}“ je smazaný.`);
      await show("products");
    });
    return;
  }
  const restore = e.target.closest("[data-product-restore]");
  if (restore) {
    guard(async () => {
      await api("product-reset", { id: restore.dataset.productRestore });
      status("Produkt je obnovený (v e-shopu ho zapnete v Upravit).");
      await show("products");
    });
    return;
  }
  const photoButton = e.target.closest(
    "[data-photo-main], [data-photo-delete]",
  );
  const builtinButton = e.target.closest(
    "[data-builtin-main], [data-builtin-delete]",
  );
  if (builtinButton) {
    const section = builtinButton.closest("[data-photo-product]");
    const productId = section.dataset.photoProduct;
    const deleting = builtinButton.dataset.builtinDelete !== undefined;
    if (deleting && !confirm("Smazat fotku?")) return;
    guard(async () => {
      const ids = await importBuiltin(productId, builtinOf(section));
      const index = Number(
        deleting
          ? builtinButton.dataset.builtinDelete
          : builtinButton.dataset.builtinMain,
      );
      await api("product-image-update", {
        id: ids[index],
        action: deleting ? "delete" : "main",
      });
      status("Fotky jsou uložené.");
      await reopenProduct(productId);
    });
    return;
  }
  if (photoButton) {
    const id = Number(
      photoButton.dataset.photoMain || photoButton.dataset.photoDelete,
    );
    const productId = photoButton.closest("[data-photo-product]").dataset
      .photoProduct;
    if (photoButton.dataset.photoDelete && !confirm("Smazat fotku?")) return;
    guard(async () => {
      await api("product-image-update", {
        id,
        action: photoButton.dataset.photoMain ? "main" : "delete",
      });
      status("Fotky jsou uložené.");
      await reopenProduct(productId);
    });
    return;
  }
  if (e.target.closest("[data-product-close]"))
    $("#product-editor").hidden = true;
  const reset = e.target.closest("[data-product-reset]");
  if (reset) {
    if (!confirm(reset.textContent + "?")) return;
    guard(async () => {
      await api("product-reset", { id: reset.dataset.productReset });
      status("Hotovo.");
      await show("products");
    });
  }
  if (e.target.closest("[data-save-stock]"))
    guard(() => saveStock(e.target.closest("tr")));
  if (e.target.closest("[data-save-all-stock]")) guard(saveAllStock);
  const customer = e.target.closest("[data-customer]");
  if (customer) {
    const action = customer.dataset.action;
    const question = {
      block: "Zablokovat zákazníka? Nebude se moci přihlásit.",
      unblock: "Odblokovat zákazníka?",
      delete: "Trvale smazat účet zákazníka? Objednávky zůstanou.",
    }[action];
    if (confirm(question))
      guard(async () => {
        await api("customer", {
          id: Number(customer.dataset.customer),
          action,
        });
        status("Hotovo.");
        await show("customers");
      });
  }
  const del = e.target.closest("[data-delete-code]");
  if (del && confirm(`Smazat kód ${del.dataset.deleteCode}?`))
    guard(async () => {
      await api("codes/delete", { code: del.dataset.deleteCode });
      await show("codes");
    });
});
document.addEventListener("input", (e) => {
  if (e.target.matches(".stock-price-table input")) markStockChanged(e.target);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches(".stock-price-table input")) {
    e.preventDefault();
    guard(() => saveStock(e.target.closest("tr")));
  }
});
$("#login-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const b = f.querySelector("button");
  b.disabled = true;
  guard(async () => {
    try {
      await api("login", { password: f.elements.password.value });
      f.reset();
      status("");
      await show("overview");
    } finally {
      b.disabled = false;
    }
  });
});
$("#logout").addEventListener("click", () =>
  guard(async () => {
    await api("logout", {});
    $("#admin-content").innerHTML = "";
    showLogin();
    status("Jste odhlášeni.");
  }),
);
guard(async () => {
  config = await api("session");
  if (config.authenticated) return show("overview");
  showLogin();
  if (!config.configured)
    status(
      "Administrace ještě nemá heslo. V Cloudflare nastavte tajnou proměnnou ADMIN_PASSWORD (alespoň 12 znaků) a web znovu nasaďte.",
      true,
    );
});

document.addEventListener("submit", (e) => {
  // Not e.target.id: a form field named "id" would shadow it.
  if (!e.target.matches("#product-form")) return;
  e.preventDefault();
  const form = e.target;
  guard(async () => {
    const product = productFromForm(form);
    await api("product", { product, new: Boolean(form.dataset.new) });
    status(`Produkt „${product.name}“ je uložený.`);
    category = product.category;
    await show("products");
  });
});

document.addEventListener("change", (e) => {
  const input = e.target.closest("[data-photo-upload]");
  if (!input?.files.length) return;
  const section = input.closest("[data-photo-product]");
  const productId = section.dataset.photoProduct;
  guard(async () => {
    const files = [...input.files];
    // Keep the photos that are on the website now; new ones go after them.
    await importBuiltin(productId, builtinOf(section));
    for (const [i, file] of files.entries()) {
      status(`Nahrávám fotku ${i + 1} z ${files.length}…`);
      await api("product-image", {
        product_id: productId,
        ...(await preparePhoto(file)),
      });
    }
    status(
      files.length === 1
        ? "Fotka je nahraná."
        : `Nahráno ${files.length} fotek.`,
    );
    await reopenProduct(productId);
  });
});

document.addEventListener("submit", (e) => {
  const form = e.target.closest(".review-reply-form");
  if (!form) return;
  e.preventDefault();
  guard(async () => {
    await api("review", {
      id: Number(form.dataset.review),
      action: "reply",
      reply: form.elements.reply.value,
    });
    status("Odpověď je uložená a zveřejněná.");
    await show("reviews");
  });
});
