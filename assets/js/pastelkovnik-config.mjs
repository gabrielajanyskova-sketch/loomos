// Shared configuration for storefront and authoritative server checkout.
import { COLORS, OFFERED_COLOR_IDS } from "./keychain-config.mjs";
export const PENCIL_ID = "pastelkovnik-na-prani";
export const PENCIL_SIZES = {
  3: { price: 349, width: 180, label: "3 přihrádky" },
  4: { price: 399, width: 205, label: "4 přihrádky" },
};
export function normalizePencil(raw) {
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
  const { base, letter } = raw;
  const pockets = Number(raw.pockets);
  if (
    !Number.isInteger(pockets) ||
    !Object.hasOwn(PENCIL_SIZES, pockets) ||
    !OFFERED_COLOR_IDS.includes(base) ||
    !OFFERED_COLOR_IDS.includes(letter)
  )
    throw Error("Vyberte počet přihrádek a platné barvy.");
  if (base === letter) throw Error("Zvolte dvě odlišné barvy.");
  return { name, font: "pacifico", base, letter, pockets };
}
export const pencilKey = (c) =>
  PENCIL_ID + "::" + JSON.stringify(normalizePencil(c));
export function pencilLine(item) {
  const config = normalizePencil(item.config);
  const size = PENCIL_SIZES[config.pockets];
  return {
    key: pencilKey(config),
    id: PENCIL_ID,
    variant: "",
    config,
    name: `Pastelkovník „${config.name}“ — ${size.label}, ${COLORS[config.base][0]} / ${COLORS[config.letter][0]}`,
    price: size.price,
    qty: item.qty,
  };
}
