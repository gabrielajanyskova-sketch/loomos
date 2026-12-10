/** Round safety label for the bottom of a candle (text flows inside the circle). */
import { seller, sellerAddress } from "./site.mjs";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export const SAFETY_TEXT =
  "Nenechávejte hořet bez dozoru. Mimo dosah dětí, zvířat a hořlavých předmětů. Stavte na nehořlavou podložku mimo průvan. Zkracujte knot, hořte max. 4 h, nehaste vodou.";
/** With the EN 15494 pictograms the text only adds what the pictures do not say. */
export const SAFETY_TEXT_WITH_ICONS =
  "Stavte na nehořlavou podložku mimo průvan. Zkracujte knot, hořte max. 4 h.";

/** Safety pictograms per ČSN EN 15494 (from svicky.cz's reference sheet, distance set to 10 cm). */
const PICTOGRAMS = [
  ["varovani", "Obecný symbol varování"],
  ["bez-dozoru", "Hořící svíčku nikdy nenechávejte bez dozoru"],
  ["deti-zvirata", "Hořící svíčku umístěte mimo dosah dětí a domácích zvířat"],
  [
    "odstup-10cm",
    "Mezi hořícími svíčkami vždy ponechte vzdálenost nejméně 10 cm",
  ],
  [
    "horlave-predmety",
    "Hořící svíčku nenechávejte v blízkosti předmětů, které se mohou snadno vznítit",
  ],
];
export const EN15494_ICONS = PICTOGRAMS.map(
  ([file, alt]) =>
    `<img class="label-icon" src="/assets/img/pikto/${file}.svg" alt="${alt}" width="256" height="256">`,
);

/** HTML of one label; sizes are applied by the caller through CSS custom properties. */
/** GHS07 exclamation mark (CLP): red diamond, white background, black symbol. */
export const GHS07 =
  '<svg class="label-ghs" viewBox="0 0 100 100" role="img" aria-label="Výstražný symbol GHS07 – vykřičník"><path d="M50 4 96 50 50 96 4 50Z" fill="#fff" stroke="#e00" stroke-width="7" stroke-linejoin="miter"/><path d="M44 25h12l-2.5 36h-7Z" fill="#000"/><circle cx="50" cy="71" r="6" fill="#000"/></svg>';

export function labelHtml({
  name,
  grams,
  contains,
  extra,
  pictogram,
  phone,
  batch,
  icons,
}) {
  const maker = [
    `${seller.name}, ${sellerAddress}`,
    phone ? `tel. ${phone}` : "",
    "loomos.cz",
    // The batch shares the maker line: a line of its own does not fit the longest scents.
    batch ? `šarže ${batch}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return `<div class="label-circle"><div class="label-text"><span class="label-shape left" aria-hidden="true"></span><span class="label-shape right" aria-hidden="true"></span><p class="label-name"><strong>${esc(name)}</strong> · sójová svíčka ${esc(grams)} g</p>${pictogram ? `<p class="label-pictogram">${GHS07}</p>` : ""}${extra ? `<p>${esc(extra)}</p>` : ""}${contains ? `<p>Obsahuje ${esc(contains)}. Může vyvolat alergickou reakci.</p>` : ""}${icons === false ? "" : `<p class="label-icons">${EN15494_ICONS.join("")}</p>`}<p class="label-safety">${esc(icons === false ? SAFETY_TEXT : SAFETY_TEXT_WITH_ICONS)}</p><p class="label-maker">${esc(maker)}</p></div></div>`;
}

/**
 * Label formatting rules of the revised CLP regulation (EU) 2024/2865 (expected from 1. 1. 2028):
 * x-height of at least 1.2 mm for packaging up to 0.5 l/kg and line spacing of at least 120 %.
 * DM Sans has an x-height of 0.526 em, so 6.6 pt gives 1.22 mm.
 */
export const CLP_FORMAT = {
  minXHeightMm: 1.2,
  xHeightRatio: 0.526,
  minFontPt: 6.6,
  lineHeight: 1.2,
};
export const xHeightMm = (fontPt) =>
  Math.round(fontPt * 0.352778 * CLP_FORMAT.xHeightRatio * 100) / 100;

/** Smallest circle (mm) in which the label text fits, measured in the browser. */
export function smallestFit(el, settings, from = 40, to = 140) {
  for (let d = from; d <= to; d++) {
    sizeLabel(el, { ...settings, diameter: d });
    if (!overflows(el)) return d;
  }
  return null;
}

/** Size a rendered label (mm / pt) without inline style attributes (CSP-safe). */
export function sizeLabel(el, { diameter, font }) {
  el.style.setProperty("--label-d", `${diameter}mm`);
  el.style.setProperty("--label-font", `${font}pt`);
}
/**
 * Sizes a label and, when the text does not fit, leaves out the optional burning tip
 * (the safety pictograms above it say the same). Mandatory texts are never removed.
 * Returns {fits, dropped}.
 */
export function fitLabel(el, settings, reserveMm = 1) {
  const first = el.querySelector(".label-text p");
  if (first) first.style.paddingTop = "";
  // Measured in a slightly smaller circle: print renders text a hair wider than the screen.
  const check = () => {
    sizeLabel(el, { ...settings, diameter: settings.diameter - reserveMm });
    const over = overflows(el);
    sizeLabel(el, settings);
    return !over;
  };
  if (check()) {
    centerLabel(el, check);
    return { fits: true, dropped: false };
  }
  const tip = el.querySelector(".label-safety");
  if (!tip || !el.querySelector(".label-icons"))
    return { fits: false, dropped: false };
  tip.remove();
  const fits = check();
  if (fits) centerLabel(el, check);
  return { fits, dropped: true };
}
/**
 * Moves the text down so the gap above it equals the gap below it. Text starting right at the
 * narrow top of the circle gets cut when the printer shifts the sheet a little, and a short
 * label would otherwise sit at the top with empty space underneath. In a circle the lines get
 * wider lower down, so the balance is found in a few steps; it never makes the text overflow.
 */
export function centerLabel(el, fits = () => !overflows(el)) {
  const text = el.querySelector(".label-text");
  const paragraphs = text?.querySelectorAll("p");
  if (!paragraphs?.length) return;
  const first = paragraphs[0];
  const last = paragraphs[paragraphs.length - 1];
  first.style.paddingTop = "";
  const minimum = parseFloat(getComputedStyle(first).paddingTop) || 0;
  const bottomGap = () =>
    text.clientHeight - (last.offsetTop + last.offsetHeight);
  let pad = minimum;
  for (let i = 0; i < 8; i++) {
    const next = Math.max(minimum, (pad + bottomGap()) / 2);
    if (Math.abs(next - pad) < 0.5) break;
    pad = next;
    first.style.paddingTop = `${pad}px`;
  }
  // Never trade fitting for looks: step back up until everything fits again.
  while (pad > minimum && !fits()) {
    pad = Math.max(minimum, pad - 2);
    first.style.paddingTop = `${pad}px`;
  }
}
/** True when the text does not fit inside the circle. */
export const overflows = (el) => {
  const text = el.querySelector(".label-text");
  return text.scrollHeight > text.clientHeight + 1;
};

/**
 * Front labels for the jar (rectangle, width × height in mm). The default sheet layout is the
 * largest grid that fits on A4 with at least 5 mm left for the printer, centred on the page.
 */
export const FRONT_SIZES = {
  small: { name: "Malá", width: 50, height: 60 },
  big: { name: "Velká", width: 60, height: 70 },
};
export function frontLayout({ width, height }, gap = 0) {
  const fit = (page, size) => Math.floor((page - 10 + gap) / (size + gap));
  const columns = fit(210, width);
  const rows = fit(297, height);
  const round = (n) => Math.round(n * 10) / 10;
  return {
    columns,
    rows,
    gap,
    margin_left: round((210 - columns * width - (columns - 1) * gap) / 2),
    margin_top: round((297 - rows * height - (rows - 1) * gap) / 2),
  };
}
/** HTML of one front label; the size class sets its dimensions in mm. The notes (what the scent
 * smells of, e.g. "mořská sůl · citrusy") start with a small letter, like a description. */
export function frontLabelHtml({ size, name, notes, grams, hours }) {
  const meta = [grams ? `${grams} g` : "", hours ? `hoří ±${hours} h` : ""]
    .filter(Boolean)
    .join(" · ");
  return `<div class="front-label front-${size === "small" ? "small" : "big"}"><img class="front-logo" src="/assets/img/logo-print.svg" alt="LOOMOS" width="1000" height="937"><p class="front-kind">Sójová svíčka</p><p class="front-name">${esc(name)}</p>${notes ? `<p class="front-notes">${esc(notes.charAt(0).toLowerCase() + notes.slice(1))}</p>` : ""}<p class="front-meta">${esc(meta)}</p><p class="front-made">Ručně vyrobeno · loomos.cz</p></div>`;
}
