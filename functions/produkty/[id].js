import { cachedLiveOffer } from "../../src/server/product-schema.js";

/**
 * Products added in admin have no prebuilt page: serve the product template with their id.
 * Prebuilt product pages get the current price, stock and rating in their structured data.
 */
/** Sun catchers removed from the offer lead to the sun catcher page. */
const REMOVED = new Set([
  "lapac-slunce-sova",
  "lapac-slunce-vila",
  "lapac-slunce-medvidek",
  "lapac-slunce-traktor",
]);

export async function onRequest({ request, params, next, env, waitUntil }) {
  const id = String(params.id || "").replace(/\.html$/, "");
  if (REMOVED.has(id))
    return Response.redirect(new URL("/lapace-slunce", request.url), 301);
  const response = await next();
  if (response.status !== 404)
    return cachedLiveOffer(request, response, env.DB, id, waitUntil);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return response;
  const template = await env.ASSETS.fetch(
    new URL("/produkty/_sablona", request.url),
  );
  if (!template.ok) return response;
  const html = (await template.text()).replaceAll("__PRODUCT_ID__", id);
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, follow",
    },
  });
}
