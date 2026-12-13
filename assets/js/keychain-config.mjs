// Shared customer/server validation; all prices are set here, not supplied by the customer.
export const KEYCHAIN_ID = "klicenka-na-prani";
export const FONTS = {
  pacifico: "Oblé psací · Pacifico",
  lobster: "Elegantní · Lobster",
  berkshireswash: "Pohádkové · Berkshire Swash",
  nunito: "Hravé · Nunito",
  baloo2: "Baculaté · Baloo 2",
};
export const COLORS = {
  pink: ["Růžová", "#F477A7"],
  white: ["Bílá", "#FFFFFF"],
  black: ["Černá", "#282828"],
  purple: ["Fialová", "#B6A0DD"],
  mint: ["Mátová", "#9ED8C8"],
  blue: ["Světle modrá", "#8CBDEC"],
  yellow: ["Žlutá", "#F4D16C"],
  red: ["Červená", "#DD5F65"],
};
export const SIZES = { 70: 119, 95: 149, 120: 179 };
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
