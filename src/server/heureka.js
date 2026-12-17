/**
 * Heureka.cz: "Ověřeno zákazníky" (satisfaction questionnaire after an order, opt-out in checkout)
 * and the XML product feed for the price comparison. Active only with the HEUREKA_API_KEY secret.
 */
import { json } from "./http.js";
import {
  deliveries,
  feedItems,
  HEUREKA_DELIVERY,
  xml,
  xmlResponse,
} from "./feeds.js";

/** Public flags the checkout needs (no secrets). */
export const config = (db, request, env) =>
  json({ heureka: Boolean(env.HEUREKA_API_KEY) });

/** Order log for the questionnaire; never blocks or fails the order. */
export async function logOrder(env, order, number) {
  if (!env.HEUREKA_API_KEY) return false;
  try {
    const response = await fetch(
      env.HEUREKA_API_URL ||
        "https://api.heureka.cz/shop-certification/v2/order/log",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: env.HEUREKA_API_KEY,
          email: order.customer.email,
          orderId: Number(number),
          productItemIds: [
            ...new Set(
              order.items.map((i) =>
                i.variant ? `${i.id}-${i.variant}` : i.id,
              ),
            ),
          ],
        }),
      },
    );
    if (!response.ok)
      console.log(`Heureka order log failed: ${response.status}`);
    return response.ok;
  } catch {
    console.log("Heureka order log failed: network");
    return false;
  }
}

/** Heureka XML feed: one SHOPITEM per size, sizes grouped by ITEMGROUP_ID. */
export async function feed(db, request) {
  const items = await feedItems(db, new URL(request.url).origin);
  return xmlResponse(
    `<SHOP>${items
      .map(
        (i) =>
          `<SHOPITEM><ITEM_ID>${xml(i.id)}</ITEM_ID>${i.group ? `<ITEMGROUP_ID>${xml(i.group)}</ITEMGROUP_ID>` : ""}<PRODUCTNAME>${xml(i.title)}</PRODUCTNAME><PRODUCT>${xml(i.name)}</PRODUCT><DESCRIPTION>${xml(i.description)}</DESCRIPTION><URL>${xml(i.url)}</URL><IMGURL>${xml(i.image)}</IMGURL><PRICE_VAT>${i.price}</PRICE_VAT><MANUFACTURER>LOOMOS</MANUFACTURER><CATEGORYTEXT>${xml(i.heurekaCategory)}</CATEGORYTEXT><DELIVERY_DATE>${i.soldOut ? "" : i.deliveryDays}</DELIVERY_DATE>${deliveries(
            i.price,
            HEUREKA_DELIVERY,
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
