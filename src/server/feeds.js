/**
 * Product feeds for price comparison and shopping sites, all built from the same catalog
 * rows (one row per size, sizes grouped by the product id):
 *   /api/feed/heureka.xml  Heureka.cz (heureka.js)
 *   /api/feed/zbozi.xml    Zboží.cz (Seznam)
 *   /api/feed/google.xml   Google Merchant Center (free listings and Shopping)
 */
import { publicCatalog, variantsOf } from "./catalog.js";
import { SHIPPING, FREE_SHIPPING_FROM } from "../../assets/js/pricing.mjs";
import { isCandle, isPrint3d } from "../../assets/js/catalog.mjs";
import { candlePhoto, candlePhotos } from "../../assets/js/ui.mjs";

export const xml = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c],
  );

export const xmlResponse = (body) =>
  new Response(`<?xml version="1.0" encoding="utf-8"?>\n${body}\n`, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });

/** Carrier codes of each site, keyed by the SHIPPING id from pricing.mjs. */
export const HEUREKA_DELIVERY = {
  zasilkovna: "ZASILKOVNA",
  domu: "ZASILKOVNA_NA_ADRESU",
  balikovna: "BALIKOVNA",
  balikovna_domu: "CESKA_POSTA",
};
const ZBOZI_DELIVERY = {
  zasilkovna: "ZASILKOVNA",
  domu: "ZASILKOVNA_NA_ADRESU",
  balikovna: "CESKA_POSTA_BALIKOVNA",
  balikovna_domu: "BALIKOVNA_NA_ADRESU",
};

/** [carrier code, price] for an item of the given price; free from FREE_SHIPPING_FROM. */
export const deliveries = (price, codes) =>
  Object.entries(codes)
    .filter(([id]) => SHIPPING[id])
    .map(([id, code]) => [
      code,
      price >= FREE_SHIPPING_FROM ? 0 : SHIPPING[id].price,
    ]);

/** One row per priced size of every public product that has a photo. */
export async function feedItems(db, origin) {
  const products = await publicCatalog(db);
  // Shopping sites need a photo: 3D prints are listed once they have one uploaded in admin.
  return products
    .filter((p) => !isPrint3d(p) || p.images?.length)
    .flatMap((p) =>
      variantsOf(p)
        .filter((v) => Number.isInteger(v.price))
        .map((v) => {
          const stock = p.stock?.[v.id];
          const candle = isCandle(p);
          const print = isPrint3d(p);
          return {
            id: v.id ? `${p.id}-${v.id}` : p.id,
            group: p.variants?.length ? p.id : null,
            name: p.name,
            title: candle
              ? `Sójová svíčka LOOMOS ${p.name}${v.name ? " — " + v.name.toLowerCase() : ""}`
              : print
                ? `LOOMOS 3D tisk ${p.name}`
                : `Lapač slunce LOOMOS ${p.name}`,
            description: p.description,
            url: `${origin}/produkty/${p.id}${v.id ? `?velikost=${v.id}` : ""}`,
            image: p.images?.length
              ? `${origin}/api/img?id=${p.images[0].id}`
              : candle
                ? `${origin}${candlePhotos.has(p.id) ? candlePhoto(p.id) : "/assets/img/candle-960.webp"}`
                : `${origin}/assets/img/${p.id}-960.webp`,
            price: v.price,
            size: v.detail || null,
            soldOut: stock === 0,
            // Made to order when stock is not tracked.
            deliveryDays: stock == null ? 7 : 3,
            heurekaCategory: candle
              ? "Dům a zahrada | Bytové doplňky | Svíčky"
              : "Dům a zahrada | Bytové doplňky | Dekorace",
            productType: candle
              ? "Svíčky > Sójové svíčky"
              : print
                ? "3D tisk"
                : "Dekorace > Lapače slunce",
          };
        }),
    );
}

/** Zboží.cz feed (Seznam): same rows, Zboží carrier codes. */
export async function zbozi(db, request) {
  const items = await feedItems(db, new URL(request.url).origin);
  return xmlResponse(
    `<SHOP xmlns="http://www.zbozi.cz/ns/offer/1.0">${items
      .map(
        (i) =>
          `<SHOPITEM><ITEM_ID>${xml(i.id)}</ITEM_ID>${i.group ? `<ITEMGROUP_ID>${xml(i.group)}</ITEMGROUP_ID>` : ""}<PRODUCTNAME>${xml(i.title)}</PRODUCTNAME><PRODUCT>${xml(i.title)}</PRODUCT><DESCRIPTION>${xml(i.description)}</DESCRIPTION><URL>${xml(i.url)}</URL><IMGURL>${xml(i.image)}</IMGURL><PRICE_VAT>${i.price}</PRICE_VAT><MANUFACTURER>LOOMOS</MANUFACTURER><BRAND>LOOMOS</BRAND><CATEGORYTEXT>${xml(i.heurekaCategory)}</CATEGORYTEXT><DELIVERY_DATE>${i.soldOut ? -1 : i.deliveryDays}</DELIVERY_DATE>${deliveries(
            i.price,
            ZBOZI_DELIVERY,
          )
            .map(
              ([id, price]) =>
                `<DELIVERY><DELIVERY_ID>${id}</DELIVERY_ID><DELIVERY_PRICE>${price}</DELIVERY_PRICE></DELIVERY>`,
            )
            .join(
              "",
            )}${i.size ? `<PARAM><PARAM_NAME>Velikost</PARAM_NAME><VAL>${xml(i.size)}</VAL></PARAM>` : ""}</SHOPITEM>`,
      )
      .join("\n")}</SHOP>`,
  );
}

/** Google Merchant Center feed (RSS 2.0 with the g: namespace). */
export async function google(db, request) {
  const origin = new URL(request.url).origin;
  const items = await feedItems(db, origin);
  const cheapest = Math.min(
    ...Object.values(SHIPPING)
      .map((s) => s.price)
      .filter((price) => price > 0),
  );
  return xmlResponse(
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>LOOMOS</title><link>${origin}/</link><description>LOOMOS — sójové svíčky, lapače slunce a 3D tisk</description>${items
      .map(
        (i) =>
          `<item><g:id>${xml(i.id)}</g:id>${i.group ? `<g:item_group_id>${xml(i.group)}</g:item_group_id>` : ""}<g:title>${xml(i.title)}</g:title><g:description>${xml(i.description)}</g:description><g:link>${xml(i.url)}</g:link><g:image_link>${xml(i.image)}</g:image_link><g:availability>${i.soldOut ? "out_of_stock" : "in_stock"}</g:availability><g:price>${i.price}.00 CZK</g:price><g:brand>LOOMOS</g:brand><g:condition>new</g:condition><g:identifier_exists>no</g:identifier_exists><g:product_type>${xml(i.productType)}</g:product_type>${i.size ? `<g:size>${xml(i.size)}</g:size>` : ""}<g:shipping><g:country>CZ</g:country><g:price>${i.price >= FREE_SHIPPING_FROM ? 0 : cheapest}.00 CZK</g:price></g:shipping></item>`,
      )
      .join("\n")}</channel></rss>`,
  );
}
