/** API router for Cloudflare Pages Functions (functions/api/[[route]].js). */
import { database } from "./db.js";
import { HttpError, json } from "./http.js";
import * as shop from "./shop.js";
import * as account from "./account.js";
import * as admin from "./admin.js";
import * as workshop from "./workshop.js";
import * as products from "./products.js";
import * as inquiry from "./inquiry.js";
import * as images from "./images.js";
import * as alerts from "./alerts.js";
import * as reviews from "./reviews.js";
import * as heureka from "./heureka.js";
import * as feeds from "./feeds.js";
import * as withdrawal from "./withdrawal.js";
import * as keychain from "./keychain.js";

const routes = {
  "GET /api/keychain-colors": keychain.list,
  "GET /api/products": (db) => shop.products(db),
  "POST /api/codes/check": shop.checkCode,
  "POST /api/orders": shop.createOrder,
  "GET /api/orders/view": shop.viewOrder,
  "GET /api/qr": shop.qrImage,
  "GET /api/invoice": withdrawal.customerInvoice,
  "POST /api/withdrawal": withdrawal.withdraw,
  "POST /api/inquiry": inquiry.create,
  "GET /api/img": images.serve,
  "POST /api/stock-alert": alerts.subscribe,
  "GET /api/reviews": reviews.forProduct,
  "GET /api/config": heureka.config,
  "GET /api/feed/heureka.xml": heureka.feed,
  "GET /api/feed/zbozi.xml": feeds.zbozi,
  "GET /api/feed/google.xml": feeds.google,
  "GET /api/reviews/pending": reviews.pending,
  "POST /api/reviews": reviews.create,

  "GET /api/account/me": account.me,
  "POST /api/account/register": account.register,
  "POST /api/account/login": account.login,
  "POST /api/account/logout": account.logout,
  "POST /api/account/update": account.update,
  "POST /api/account/password": account.changePassword,
  "POST /api/account/forgot": account.forgot,
  "POST /api/account/reset": account.reset,
  "GET /api/account/orders": account.myOrders,
  "POST /api/account/delete": account.deleteAccount,

  "GET /api/admin/session": admin.session,
  "POST /api/admin/login": admin.login,
  "POST /api/admin/logout": admin.logout,
};
const adminRoutes = {
  "GET /api/admin/keychain-colors": keychain.list,
  "POST /api/admin/keychain-colors": keychain.save,
  "GET /api/admin/overview": admin.overview,
  "GET /api/admin/orders": admin.orders,
  "POST /api/admin/order-status": admin.setStatus,
  "POST /api/admin/order-delete": admin.deleteOrder,
  "POST /api/admin/invoice": admin.createInvoice,
  "GET /api/admin/invoice": admin.invoiceDownload,
  "GET /api/admin/withdrawals": admin.withdrawals,
  "POST /api/admin/withdrawal-resolved": admin.resolveWithdrawal,
  "POST /api/admin/packeta-packet": admin.packet,
  "GET /api/admin/inquiries": inquiry.list,
  "GET /api/admin/inquiry-file": inquiry.file,
  "POST /api/admin/inquiry": inquiry.update,
  "GET /api/admin/products": products.list,
  "POST /api/admin/product": products.save,
  "POST /api/admin/product-reset": products.reset,
  "POST /api/admin/product-delete": products.remove,
  "POST /api/admin/product-image": images.upload,
  "POST /api/admin/product-image-update": images.update,
  "GET /api/admin/stock-alerts": alerts.overview,
  "GET /api/admin/reviews": reviews.adminList,
  "POST /api/admin/review": reviews.adminUpdate,
  "GET /api/admin/stock": admin.stock,
  "POST /api/admin/stock": admin.setStock,
  "POST /api/admin/prices": admin.setPrice,
  "GET /api/admin/customers": admin.customers,
  "POST /api/admin/customer": admin.customerAction,
  "GET /api/admin/codes": admin.codes,
  "POST /api/admin/codes": admin.saveCode,
  "POST /api/admin/codes/delete": admin.deleteCode,
  "GET /api/admin/workshop": workshop.overview,
  "POST /api/admin/workshop/settings": workshop.saveSettings,
  "POST /api/admin/workshop/jar": workshop.saveJar,
  "POST /api/admin/workshop/batch": workshop.saveBatch,
  "POST /api/admin/workshop/batch-done": workshop.finishBatch,
  "POST /api/admin/workshop/batch-delete": workshop.deleteBatch,
  "POST /api/admin/workshop/label": workshop.saveLabel,
  "POST /api/admin/workshop/wax": workshop.saveWax,
  "POST /api/admin/workshop/wick-test": workshop.saveWickTest,
  "POST /api/admin/workshop/wick-test-delete": workshop.deleteWickTest,
  "POST /api/admin/workshop/label-settings": workshop.saveLabelSettings,
};

export async function handle(request, env, ctx) {
  const url = new URL(request.url);
  const key = `${request.method === "HEAD" ? "GET" : request.method} ${url.pathname.replace(/\/$/, "")}`;
  const route = routes[key] || adminRoutes[key];
  if (!route) {
    const known = [...Object.keys(routes), ...Object.keys(adminRoutes)].some(
      (k) => k.endsWith(" " + url.pathname.replace(/\/$/, "")),
    );
    return json(
      { error: known ? "Nepovolená metoda." : "Nenalezeno." },
      known ? 405 : 404,
    );
  }
  try {
    const db = await database(env);
    if (adminRoutes[key]) await admin.requireAdmin(db, request);
    const response = await route(db, request, env, ctx);
    // Any admin change can bring stock back (stock, prices, workshop batch, cancelled order).
    if (adminRoutes[key] && request.method === "POST" && response.ok) {
      const job = alerts
        .notifyRestocked(db, env, url.origin)
        .catch((error) =>
          console.log(`Restock e-mails failed: ${error?.message}`),
        );
      if (ctx?.waitUntil) ctx.waitUntil(job);
      else await job;
    }
    return response;
  } catch (error) {
    if (error instanceof HttpError)
      return json({ error: error.message }, error.status);
    if (error?.expose)
      return json({ error: error.expose }, error.status || 500);
    console.log(`API error on ${key}: ${error?.message || error}`);
    return json({ error: "Něco se nepovedlo. Zkuste to prosím znovu." }, 500);
  }
}
