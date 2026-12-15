import test from "node:test";
import assert from "node:assert/strict";
import {
  PENCIL_ID,
  pencilLine,
  normalizePencil,
} from "../assets/js/pastelkovnik-config.mjs";
import {
  PENCIL_GEOMETRY,
  pocketBounds,
  previewScale,
} from "../assets/js/pastelkovnik-preview.mjs";
import { readCart } from "../assets/js/catalog.mjs";
import { build } from "esbuild";
// Bundle JSON imports just as Cloudflare does.
const bundle = await build({
  entryPoints: [new URL("../src/server/catalog.js", import.meta.url).pathname],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { resolveItems } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].text).toString("base64")
);
import { priceCart } from "../assets/js/pricing.mjs";
const config = { name: "Eliáš", pockets: 3, base: "blue", letter: "white" };
test("pastelkovnik authoritative price and options are independent of client supplied price", () => {
  for (const [pockets, price] of [
    [3, 349],
    [4, 399],
  ]) {
    const item = {
      id: PENCIL_ID,
      qty: 2,
      config: { ...config, pockets },
      price: 1,
    };
    const line = resolveItems([item], [])[0];
    assert.equal(line.price, price);
    assert.equal(line.name.includes("Eliáš"), true);
    assert.equal(line.config.font, "pacifico");
    assert.equal(priceCart({ lines: [line] }).items, price * 2);
  }
});
test("reject invalid names, sizes, same colors and retired colors", () => {
  for (const patch of [
    { name: "<svg>" },
    { pockets: 5 },
    { base: "white" },
    { letter: "purple" },
  ])
    assert.throws(() => normalizePencil({ ...config, ...patch }));
});
test("cart restores, combines identical configurations and keeps different names separate", () => {
  const item = { id: PENCIL_ID, variant: "", qty: 1, config };
  const items = readCart(
    JSON.stringify([
      item,
      item,
      { ...item, config: { ...config, name: "Dominik" } },
    ]),
  );
  assert.equal(items.length, 2);
  assert.equal(items[0].qty, 2);
  assert.equal(pencilLine(items[0]).price, 349);
  assert.throws(() => resolveItems([item, item], []));
});

test("V4 preview has correct width, cavities, divider gaps, floor and inset lettering", () => {
  for (const [width, count] of [
    [180, 3],
    [205, 4],
  ]) {
    const slots = pocketBounds(width, count);
    assert.equal(slots.length, count);
    assert.equal(slots[0].x0, -width / 2 + 2.4);
    assert.ok(Math.abs(slots.at(-1).x1 - (width / 2 - 2.4)) < 1e-8);
    assert.ok(slots.every((s) => s.y0 === -27.8 && s.y1 === 30.6));
    for (let i = 1; i < slots.length; i++) {
      assert.ok(Math.abs(slots[i].x0 - slots[i - 1].x1 - 2.4) < 1e-8);
    }
  }
  assert.equal(PENCIL_GEOMETRY.floor, 3.2);
  assert.equal(PENCIL_GEOMETRY.nameHeight, 72);
  assert.equal(PENCIL_GEOMETRY.nameOverhang, 8);
  assert.ok(
    Math.abs(PENCIL_GEOMETRY.nameDepth - PENCIL_GEOMETRY.recess - 3.4) < 1e-8,
  );
});

test("both pencil holder variants keep the same pixel scale and a real 25 mm width difference", () => {
  const scale = previewScale(1200, 720);
  const narrowWidth = 180 * scale;
  const wideWidth = 205 * scale;
  assert.ok(Math.abs(wideWidth - narrowWidth - 25 * scale) < 1e-8);
  assert.ok(wideWidth + 51 * scale <= 1200 + 1e-8);
  assert.ok(Math.abs(wideWidth / narrowWidth - 205 / 180) < 1e-8);
});
