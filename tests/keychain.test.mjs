import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import opentype from "opentype.js";
import { unzipSync, strFromU8 } from "fflate";
import {
  FONTS,
  KEYCHAIN_ID,
  normalizeKeychain,
  keychainLine,
} from "../assets/js/keychain-config.mjs";
import { readCart } from "../assets/js/catalog.mjs";
import { priceCart } from "../assets/js/pricing.mjs";
import {
  makeGeometry,
  meshes,
  verifyMesh,
  export3mf,
  exportStl,
} from "../assets/js/keychain-mesh.mjs";
const config = {
  name: "Valentýnka",
  font: "pacifico",
  base: "pink",
  letter: "white",
  ring: "left",
  size: 95,
};
const fontBytes = (id) => {
  const b = readFileSync(
    new URL(`../assets/fonts/keychain/${id}.ttf`, import.meta.url),
  );
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
test("all offered fonts include complete Czech alphabet and digits", () => {
  for (const id of Object.keys(FONTS)) {
    const font = opentype.parse(fontBytes(id));
    for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž0123456789-")
      assert.ok(font.charToGlyphIndex(c) > 0, `${id}: ${c}`);
  }
});
test("config validates characters, options, sizes; client cannot set price", () => {
  assert.equal(
    normalizeKeychain({ ...config, name: "  Valentýnka " }).name,
    "Valentýnka",
  );
  assert.throws(() => normalizeKeychain({ ...config, name: "<b>" }));
  assert.throws(() => normalizeKeychain({ ...config, font: "unlicensed" }));
  assert.throws(() => normalizeKeychain({ ...config, base: "white" }));
  const a = keychainLine({ id: KEYCHAIN_ID, config, qty: 2, price: 1 });
  assert.equal(a.price, 129);
  assert.equal(priceCart({ lines: [a] }).total, 258);
  const b = { id: KEYCHAIN_ID, config: { ...config, name: "Jiří" }, qty: 1 };
  assert.equal(
    readCart(JSON.stringify([{ id: KEYCHAIN_ID, config, qty: 2 }, b, b]))
      .length,
    2,
  );
  assert.equal(readCart(JSON.stringify([b, b]))[0].qty, 2);
});
test("all five fonts create closed printable colour meshes with Czech names and both eye positions", () => {
  for (const font of Object.keys(FONTS))
    for (const name of ["Valentýnka", "Jiří", "Štěpán", "Žofie", "Dáňa"])
      for (const ring of ["left", "top"]) {
        const g = makeGeometry(
          { ...config, font, name, ring },
          fontBytes(font),
        );
        const m = meshes(g);
        assert.ok(verifyMesh(m.base) > 0);
        assert.ok(verifyMesh(m.letters) > 0);
        assert.ok(g.bounds.maxX - g.bounds.minX <= 96);
        const zip = unzipSync(export3mf(g, m));
        assert.match(strFromU8(zip["3D/3dmodel.model"]), /<components>/);
        assert.ok(exportStl(m.base).length > 84);
        assert.ok(exportStl(m.letters).length > 84);
      }
});
test("solid backing fills gaps between letters and accents, leaving only the ring hole", () => {
  for (const font of Object.keys(FONTS))
    for (const size of [70, 95, 120]) {
      const g = makeGeometry(
        { ...config, name: "Eliáš", font, size },
        fontBytes(font),
      );
      const roots = g.base.Childs();
      assert.equal(roots.length, 1, font);
      assert.equal(roots[0].Childs().length, 1, font);
      assert.ok(roots[0].Childs()[0].IsHole(), font);
      const m = meshes(g);
      assert.ok(verifyMesh(m.base) > 0);
      assert.ok(verifyMesh(m.letters) > 0);
      assert.ok(g.bounds.maxX - g.bounds.minX <= size + 1);
    }
});

test("Valentýnka original style also exports one closed combined STL", () => {
  const g = makeGeometry(config, fontBytes(config.font));
  const m = meshes(g);
  assert.ok(verifyMesh(m.whole) > 0);
  assert.ok(exportStl(m.whole).length > 84);
});

test("availability contains the nine real filament choices and rejects disabled colours", async () => {
  const { OFFERED_COLOR_IDS, normalizeAvailableColors } = await import(
    "../assets/js/keychain-config.mjs"
  );
  const { availableColors, save, assertAvailableColors } = await import(
    "../src/server/keychain.js"
  );
  assert.equal(OFFERED_COLOR_IDS.length, 9);
  assert.deepEqual(OFFERED_COLOR_IDS, [
    "pink",
    "white",
    "black",
    "mint",
    "blue",
    "yellow",
    "orange",
    "red",
    "green",
  ]);
  assert.throws(() => normalizeAvailableColors(["purple"]));
  assert.throws(() => normalizeAvailableColors(["pink", "pink"]));
  let saved = null;
  const db = {
    prepare() {
      return {
        async first() {
          return saved === null ? null : { value: saved };
        },
        bind(v) {
          return {
            async run() {
              saved = v;
            },
          };
        },
      };
    },
  };
  assert.deepEqual(await availableColors(db), OFFERED_COLOR_IDS);
  await assertAvailableColors(db, [{ config }]);
  const req = new Request("https://example.test/api/admin/keychain-colors", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://example.test",
    },
    body: JSON.stringify({ available: ["green", "white", "orange"] }),
  });
  assert.equal((await save(db, req)).status, 200);
  assert.deepEqual(await availableColors(db), ["white", "orange", "green"]);
  await assert.rejects(
    () => assertAvailableColors(db, [{ config }]),
    (e) => e.status === 409,
  );
  await assertAvailableColors(db, [{ config: { ...config, base: "green" } }]);
});
