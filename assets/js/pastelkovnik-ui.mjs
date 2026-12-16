import {
  personalizedTiming,
  personalizedWithdrawal,
} from "./personalized-legal.mjs";
import { COLORS } from "./keychain-config.mjs";
import { PENCIL_SIZES, normalizePencil } from "./pastelkovnik-config.mjs";
import { paintPencil } from "./pastelkovnik-preview.mjs";
const swatches = (key, available, initial) =>
  available
    .map(
      (id) =>
        `<label class="kc-swatch kc-${id}"><input type="radio" name="${key}" value="${id}" aria-label="${COLORS[id][0]}" ${initial === id ? "checked" : ""}><span title="${COLORS[id][0]}"></span></label>`,
    )
    .join("");
export function mountPencil(root, onAdd, available) {
  if (!Array.isArray(available) || available.length < 2) {
    root.innerHTML =
      '<p class="notice">Aktuálně není dostatek barev pro dvoubarevný pastelkovník. Zkuste to prosím později.</p>';
    return;
  }
  const base = available.includes("blue") ? "blue" : available[0];
  const letter =
    available.includes("white") && base !== "white"
      ? "white"
      : available.find((id) => id !== base);
  root.innerHTML = `<div class="kc-layout pencil-layout"><div class="kc-visual"><figure class="pencil-preview"><canvas width="1200" height="720" role="img" aria-label="Orientační prostorový náhled pastelkovníku">Náhled pastelkovníku podle zadaného jména a barev.</canvas><figcaption>Náhled vašeho pastelkovníku</figcaption></figure><p class="kc-dim muted" aria-live="polite"></p><small class="muted pencil-preview-note">Náhled vychází z rozměrů tiskového modelu. Skutečné odstíny a proporce neobvyklých jmen se mohou mírně lišit. Finální návrh zašlu ke schválení před výrobou.</small><figure class="pencil-product-photo"><img src="/assets/img/pastelkovnik-foto-c7ace525.webp" width="1200" height="900" alt="Modrý pastelkovník Dominik se čtyřmi přihrádkami a tyrkysový Daniel se třemi"><figcaption>Foto s AI úpravou pozadí · detaily se mohou mírně lišit</figcaption></figure></div><form class="kc-form pencil-form"><label>Jméno nebo krátký text<input name="name" placeholder="např. Dominik" maxlength="16" required autocomplete="off"></label><label>Počet přihrádek<select name="pockets"><option value="3">3 přihrádky · 349 Kč</option><option value="4">4 přihrádky · 399 Kč</option></select></label><fieldset><legend>Barva pastelkovníku</legend><div class="kc-palette">${swatches("base", available, base)}</div><small class="pencil-base-label"></small></fieldset><fieldset><legend>Barva jména</legend><div class="kc-palette">${swatches("letter", available, letter)}</div><small class="pencil-letter-label"></small></fieldset><label>Počet kusů<input name="qty" type="number" min="1" max="20" required value="1"></label><p class="kc-error error" role="alert"></p><div class="kc-buy"><strong class="kc-price" aria-live="polite">349 Kč</strong><button class="button" type="submit" disabled>Přidat do košíku</button></div><a class="text-link" href="/kosik">Přejít do košíku →</a><small>Vyrobeno na přání z PLA, písmo Pacifico. ${personalizedTiming}</small><small>${personalizedWithdrawal} <a href="/obchodni-podminky#odstoupeni">Podrobnosti</a>.</small></form></div>`;
  const form = root.querySelector("form"),
    canvas = root.querySelector("canvas"),
    price = root.querySelector(".kc-price"),
    error = root.querySelector(".kc-error"),
    button = form.querySelector("button");
  let valid = null;
  function update(showError = false) {
    valid = null;
    button.disabled = true;
    error.textContent = "";
    const data = Object.fromEntries(new FormData(form)),
      size = PENCIL_SIZES[Number(data.pockets)],
      qty = Number(data.qty);
    if (!size) return;
    const previewName = data.name.trim() || "Vaše jméno";
    paintPencil(canvas, {
      name: previewName,
      width: size.width,
      pockets: Number(data.pockets),
      base: data.base,
      letter: data.letter,
    });
    canvas.setAttribute(
      "aria-label",
      `Náhled: ${previewName}, ${data.pockets} přihrádky, ${COLORS[data.base][0]}, písmo ${COLORS[data.letter][0]}`,
    );
    root.querySelector(".pencil-base-label").textContent = COLORS[data.base][0];
    root.querySelector(".pencil-letter-label").textContent =
      COLORS[data.letter][0];
    root.querySelector(".kc-dim").textContent =
      `${(size.width / 10).toLocaleString("cs-CZ")} × 6,6 × 6,8 cm (tělo, bez přesahu jména)`;
    price.textContent =
      Number.isInteger(qty) && qty >= 1 && qty <= 20
        ? `${size.price * qty} Kč`
        : "—";
    try {
      const config = normalizePencil(data);
      if (
        !available.includes(config.base) ||
        !available.includes(config.letter)
      )
        throw Error("Barva není dostupná.");
      if (!Number.isInteger(qty) || qty < 1 || qty > 20)
        throw Error("Zadejte 1 až 20 kusů.");
      valid = { config, qty };
      button.disabled = false;
    } catch (e) {
      if (showError || data.name.trim() || data.base === data.letter)
        error.textContent = e.message;
    }
  }
  form.addEventListener("input", () => update());
  form.addEventListener("change", () => update());
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    update(true);
    if (!valid || !form.reportValidity()) return;
    onAdd(valid.config, valid.qty);
    button.textContent = "Přidáno ✓";
    setTimeout(() => (button.textContent = "Přidat do košíku"), 1200);
  });
  update();
  // Repaint when the real Pacifico font has loaded (rather than a browser fallback).
  document.fonts
    ?.load('100px "Pacifico"')
    .then(() => update())
    .catch(() => {});
}
