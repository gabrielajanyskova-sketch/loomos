import {
  personalizedTiming,
  personalizedWithdrawal,
} from "./personalized-legal.mjs";
import {
  FONTS,
  OFFERED_FONT_IDS,
  COLORS,
  SIZES,
  normalizeKeychain,
} from "./keychain-config.mjs";
import {
  makeGeometry,
  meshes,
  verifyMesh,
  previewPaths,
  loadFont,
} from "./keychain-mesh.mjs";
const defaults = {
  name: "Valentýnka",
  font: "pacifico",
  base: "pink",
  letter: "white",
  size: 95,
  ring: "left",
};
const choices = (items) =>
  Object.entries(items)
    .map(([v, label]) => `<option value="${v}">${label}</option>`)
    .join("");
const colors = (key, available, initial) =>
  Object.entries(COLORS)
    .filter(([id]) => available.includes(id))
    .map(
      ([v, [label]]) =>
        `<label class="kc-swatch kc-${v}"><input type="radio" name="${key}" value="${v}" aria-label="${label}" ${initial[key] === v ? "checked" : ""}><span title="${label}"></span></label>`,
    )
    .join("");
export function mountKeychain(root, onAdd, available) {
  if (!Array.isArray(available) || available.length < 2) {
    root.innerHTML =
      '<h2 id="keychain-title">Vyberte si <em>provedení.</em></h2><p class="notice">Aktuálně není dostatek barev pro dvoubarevné klíčenky. Zkuste to prosím později.</p>';
    return;
  }
  const base = available.includes(defaults.base) ? defaults.base : available[0];
  const letter =
    available.includes(defaults.letter) && defaults.letter !== base
      ? defaults.letter
      : available.find((id) => id !== base);
  const initial = { ...defaults, base, letter };

  root.innerHTML = `<h2 id="keychain-title">Vyberte si <em>provedení.</em></h2><p>Vytvořte si osobní dárek. Každou klíčenku vytisknu na přání, kroužek je v ceně.</p><div class="kc-layout"><div class="kc-visual"><div class="kc-stage"><svg id="kc-preview" role="img" aria-label="Náhled klíčenky" viewBox="0 0 110 55"></svg></div><p class="kc-dim muted" aria-live="polite"></p><small class="muted">Náhled je orientační. Finální návrh klíčenky vám po objednání zašlu ke schválení. Výroba proběhne až po vašem odsouhlasení. Odstín filamentu se může mírně lišit.</small></div><form class="kc-form"><label>Jméno nebo text<input name="name" value="Valentýnka" required maxlength="16" autocomplete="off"></label><label>Písmo<select name="font">${choices(Object.fromEntries(OFFERED_FONT_IDS.map((id) => [id, FONTS[id]])))}</select></label><fieldset><legend>Barva podkladu</legend><div class="kc-palette">${colors("base", available, initial)}</div></fieldset><fieldset><legend>Barva nápisu</legend><div class="kc-palette">${colors("letter", available, initial)}</div></fieldset><div class="kc-options"><label>Maximální délka<select name="size">${choices(Object.fromEntries(Object.entries(SIZES).map(([s, p]) => [s, `${s} mm`]))).replace('value="95"', 'value="95" selected')}</select></label><label>Umístění očka<select name="ring"><option value="left">Z levého boku</option><option value="top">Nahoře</option></select></label></div><label>Počet kusů<input type="number" name="qty" min="1" max="20" value="1" required></label><p class="kc-error error" role="alert"></p><div class="kc-buy"><strong class="kc-price" aria-live="polite">${SIZES[initial.size]} Kč</strong><button class="button" type="submit" disabled>Přidat do košíku</button></div><a class="text-link" href="/kosik">Přejít do košíku →</a><small>${personalizedTiming}</small><small>${personalizedWithdrawal} <a href="/obchodni-podminky#odstoupeni">Podrobnosti</a>.</small></form></div>`;
  const form = root.querySelector("form"),
    svg = root.querySelector("svg"),
    error = root.querySelector(".kc-error"),
    button = form.querySelector("button"),
    price = root.querySelector(".kc-price"),
    dim = root.querySelector(".kc-dim");
  let generation = 0,
    valid = null,
    timer;
  const cache = new Map();
  const fontFor = (id) => {
    if (!cache.has(id))
      cache.set(
        id,
        loadFont(id).catch((e) => {
          cache.delete(id);
          throw e;
        }),
      );
    return cache.get(id);
  };
  const update = async () => {
    const serial = ++generation;
    valid = null;
    button.disabled = true;
    error.textContent = "";
    try {
      const data = Object.fromEntries(new FormData(form)),
        config = normalizeKeychain(data),
        qty = Number(data.qty);
      if (
        !available.includes(config.base) ||
        !available.includes(config.letter)
      )
        throw Error("Barva není dostupná.");
      if (!Number.isInteger(qty) || qty < 1 || qty > 20)
        throw Error("Zadejte 1 až 20 kusů.");
      price.textContent = `${SIZES[config.size] * qty} Kč`;
      const bytes = await fontFor(config.font);
      if (serial !== generation) return;
      const g = makeGeometry(config, bytes),
        ms = meshes(g);
      verifyMesh(ms.base);
      verifyMesh(ms.letters);
      const p = previewPaths(g),
        b = g.bounds,
        w = b.maxX - b.minX,
        h = b.maxY - b.minY;
      svg.setAttribute(
        "viewBox",
        `${b.minX - 5} ${-b.maxY - 6} ${w + 10} ${h + 14}`,
      );
      const ns = "http://www.w3.org/2000/svg";
      svg.replaceChildren();
      for (const [d, fill, shift] of [
        [p.base, COLORS[config.base][1], 2],
        [p.base, COLORS[config.base][1], 0],
        [p.letters, COLORS[config.letter][1], 0],
      ]) {
        const el = document.createElementNS(ns, "path");
        el.setAttribute("d", d);
        el.setAttribute("fill", fill);
        el.setAttribute("fill-rule", "evenodd");
        if (shift) {
          el.setAttribute("transform", "translate(0 2)");
          el.setAttribute("opacity", ".6");
        }
        svg.append(el);
      }
      dim.textContent = `${w.toFixed(1).replace(".", ",")} × ${h.toFixed(1).replace(".", ",")} mm · tloušťka 5 mm`;
      valid = { config, qty };
      button.disabled = false;
    } catch (e) {
      if (serial === generation) {
        error.textContent = e.message;
        svg.replaceChildren();
        dim.textContent = "";
        price.textContent = "—";
      }
    }
  };
  form.addEventListener("input", () => {
    valid = null;
    button.disabled = true;
    generation++;
    clearTimeout(timer);
    timer = setTimeout(update, 110);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (valid) {
      onAdd(valid.config, valid.qty);
      button.textContent = "Přidáno ✓";
      setTimeout(() => (button.textContent = "Přidat do košíku"), 1200);
    }
  });
  update();
}
