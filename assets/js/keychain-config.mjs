// Shared customer/server validation; all prices are set here, not supplied by the customer.
export const KEYCHAIN_ID = "klicenka-na-prani";
export const FONTS = {
  pacifico: "Oblé psací · Pacifico",
  lobster: "Elegantní · Lobster",
  berkshireswash: "Pohádkové · Berkshire Swash",
  nunito: "Hravé · Nunito",
  baloo2: "Baculaté · Baloo 2",
};
export const OFFERED_FONT_IDS = ["pacifico", "lobster", "berkshireswash"];
// Approximations of the owner's filament shades. Keep the old purple id readable in historical orders.
export const COLORS = {
  pink: ["Výrazná růžová", "#F34B85"],
  white: ["Bílá", "#FFFFFF"],
  black: ["Černá", "#242424"],
  mint: ["Tyrkysová", "#42D3B3"],
  blue: ["Královská modrá", "#2854D4"],
  yellow: ["Žlutá", "#FAD523"],
  orange: ["Oranžová", "#EF8B31"],
  red: ["Červená", "#ED3428"],
  green: ["Zelená", "#278A3B"],
  purple: ["Fialová (dřívější nabídka)", "#B6A0DD"],
};
export const OFFERED_COLOR_IDS = Object.keys(COLORS).filter(
  (id) => id !== "purple",
);
export function normalizeAvailableColors(ids) {
  if (
    !Array.isArray(ids) ||
    ids.some((id) => !OFFERED_COLOR_IDS.includes(id)) ||
    new Set(ids).size !== ids.length
  )
    throw Error("Neplatná nabídka barev.");
  return OFFERED_COLOR_IDS.filter((id) => ids.includes(id));
}
export const SIZES = { 70: 99, 95: 129, 120: 159 };
export function normalizeKeychain(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.name !== "string")
    throw Error("Zadejte jméno.");
  const name = raw.name.normalize("NFC").trim().replace(/ +/g, " ");
  if (
    !/^[A-Za-zÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž0-9]+(?:[ -][A-Za-zÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž0-9]+)*$/.test(
      name,
    ) ||
    name.length > 16
  )
    throw Error("Použijte 1–16 českých písmen, číslic, mezery nebo spojovník.");
  const { font, base, letter, ring } = raw;
  const size = Number(raw.size);
  if (
    !Object.hasOwn(FONTS, font) ||
    !Object.hasOwn(COLORS, base) ||
    !Object.hasOwn(COLORS, letter) ||
    !Object.hasOwn(SIZES, size) ||
    !["left", "top"].includes(ring)
  )
    throw Error("Vyberte platné vlastnosti klíčenky.");
  if (base === letter) throw Error("Zvolte dvě odlišné barvy.");
  if ((name.length > 10 && size < 95) || (name.length > 13 && size < 120))
    throw Error("Pro delší jméno vyberte větší klíčenku.");
  return { name, font, base, letter, size, ring };
}
export const keychainKey = (c) =>
  KEYCHAIN_ID + "::" + JSON.stringify(normalizeKeychain(c));
export function keychainLine(item) {
  const config = normalizeKeychain(item.config);
  return {
    key: keychainKey(config),
    id: KEYCHAIN_ID,
    variant: "",
    config,
    name: `Klíčenka „${config.name}“ — ${config.size} mm, ${FONTS[config.font]}, ${COLORS[config.base][0]} / ${COLORS[config.letter][0]}, očko ${config.ring === "left" ? "vlevo" : "nahoře"}`,
    price: SIZES[config.size],
    qty: item.qty,
  };
}
