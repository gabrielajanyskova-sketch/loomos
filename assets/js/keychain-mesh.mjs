import opentype from "opentype.js";
import ClipperLib from "clipper-lib";
import earcut from "earcut";
import { zipSync, strToU8 } from "fflate";
import { normalizeKeychain, COLORS } from "./keychain-config.mjs";
const C = ClipperLib,
  S = 1000,
  P = C.PolyType,
  F = C.PolyFillType;
const ip = (x, y) => ({ X: Math.round(x * S), Y: Math.round(y * S) });
const circle = (x, y, r) =>
  Array.from({ length: 64 }, (_, i) =>
    ip(
      x + r * Math.cos((i * 2 * Math.PI) / 64),
      y + r * Math.sin((i * 2 * Math.PI) / 64),
    ),
  );
function clip(a, b = [], type = C.ClipType.ctUnion) {
  const cl = new C.Clipper();
  cl.StrictlySimple = true;
  cl.PreserveCollinear = type === C.ClipType.ctDifference;
  cl.AddPaths(a, P.ptSubject, true);
  if (b.length) cl.AddPaths(b, P.ptClip, true);
  const tree = new C.PolyTree();
  cl.Execute(type, tree, F.pftNonZero, F.pftNonZero);
  return tree;
}
const paths = (tree) => C.Clipper.PolyTreeToPaths(tree);
function groups(tree) {
  const out = [];
  function visit(n) {
    if (n.Contour().length && !n.IsHole())
      out.push([
        n.Contour(),
        ...n
          .Childs()
          .filter((c) => c.IsHole())
          .map((c) => c.Contour()),
      ]);
    n.Childs().forEach(visit);
  }
  visit(tree);
  return out;
}
const offset = (p, r) => {
  const co = new C.ClipperOffset(2, 20);
  co.AddPaths(p, C.JoinType.jtRound, C.EndType.etClosedPolygon);
  const out = new C.Paths();
  co.Execute(out, r * S);
  return out;
};
function contours(font, name) {
  const result = [];
  let current = [],
    last;
  const point = (x, y) => [x, -y];
  const add = (p) => {
    current.push(p);
    last = p;
  };
  for (const cmd of font.getPath(name, 0, 0, 100, { kerning: true }).commands) {
    if (cmd.type === "M") {
      if (current.length >= 3) result.push(current);
      current = [];
      add(point(cmd.x, cmd.y));
    } else if (cmd.type === "L") add(point(cmd.x, cmd.y));
    else if (cmd.type === "Q" || cmd.type === "C") {
      const a = last,
        b = point(cmd.x1, cmd.y1),
        d = point(cmd.x, cmd.y),
        c = cmd.type === "C" ? point(cmd.x2, cmd.y2) : null;
      const n = Math.max(
        4,
        Math.ceil(
          (Math.hypot(a[0] - b[0], a[1] - b[1]) +
            Math.hypot(b[0] - d[0], b[1] - d[1]) +
            (c ? Math.hypot(c[0] - b[0], c[1] - b[1]) : 0)) /
            2,
        ),
      );
      for (let i = 1; i <= n; i++) {
        const t = i / n,
          u = 1 - t;
        add(
          a.map((v, j) =>
            c
              ? u ** 3 * v +
                3 * u * u * t * b[j] +
                3 * u * t * t * c[j] +
                t ** 3 * d[j]
              : u * u * v + 2 * u * t * b[j] + t * t * d[j],
          ),
        );
      }
    } else if (cmd.type === "Z") {
      if (current.length >= 3) result.push(current);
      current = [];
    }
  }
  if (current.length >= 3) result.push(current);
  return result;
}
const box = (p) => {
  const a = p.flat();
  return {
    minX: Math.min(...a.map((v) => v.X)) / S,
    maxX: Math.max(...a.map((v) => v.X)) / S,
    minY: Math.min(...a.map((v) => v.Y)) / S,
    maxY: Math.max(...a.map((v) => v.Y)) / S,
  };
};
// Morphological closing bridges the gaps between letters and diacritics while
// retaining a soft, name-shaped outline. Fill all enclosed holes in the backing.
function fullBacking(textPaths) {
  const margin = 2.6;
  const original = offset(textPaths, margin);
  for (const radius of [7, 10, 15, 22, 35]) {
    const expanded = offset(original, radius);
    const filled = groups(clip(expanded)).map((g) => g[0]);
    const closed = offset(filled, -radius);
    // Union with the original margin to retain coverage despite rounding.
    const joined = groups(clip([...original, ...closed]));
    if (joined.length === 1) return [joined[0][0]];
  }
  throw Error("Podklad nelze spojit. Vyberte jiný font nebo kratší text.");
}
export function makeGeometry(input, fontBytes) {
  const config = normalizeKeychain(input),
    font = opentype.parse(fontBytes);
  if ([...config.name].some((c) => c !== " " && font.charToGlyphIndex(c) === 0))
    throw Error("Písmo neobsahuje některý znak.");
  const raw = contours(font, config.name),
    all = raw.flat();
  const xmin = Math.min(...all.map((v) => v[0])),
    xmax = Math.max(...all.map((v) => v[0])),
    ymin = Math.min(...all.map((v) => v[1]));
  const ymax = Math.max(...all.map((v) => v[1]));
  const scale = Math.min(
    (config.size - (config.ring === "left" ? 12 : 6)) / (xmax - xmin),
    38 / (ymax - ymin),
  );
  const lettering = clip(
    raw.map((p) =>
      p.map(([x, y]) => ip((x - xmin) * scale, (y - ymin) * scale)),
    ),
  );
  const textPaths = paths(lettering),
    bb = box(textPaths);
  if (bb.maxY - bb.minY < 8)
    throw Error("Písmo by bylo příliš malé. Vyberte větší rozměr.");
  const back = fullBacking(textPaths);
  const edge = textPaths
    .flat()
    .reduce((p, q) =>
      config.ring === "left" ? (q.X < p.X ? q : p) : q.Y > p.Y ? q : p,
    );
  const cx = edge.X / S + (config.ring === "left" ? -4 : 0),
    cy = edge.Y / S + (config.ring === "top" ? 4 : 0);
  const outer = circle(cx, cy, 5.3),
    hole = circle(cx, cy, 2.3);
  // A tight circular eye, fully integrated into the backing; only the eye is cut through.
  const union = clip([...back, outer]);
  const base = clip(paths(union), [hole], C.ClipType.ctDifference);
  if (groups(base).length !== 1)
    throw Error("Očko není spojené s podkladem. Zkuste jiné písmo.");
  if (paths(clip(textPaths, paths(base), C.ClipType.ctDifference)).length)
    throw Error("Nápis se nevejde na podklad.");
  return { config, base, lettering, bounds: box(paths(base)) };
}
function mesh() {
  const vertices = [],
    triangles = [],
    index = new Map();
  return {
    vertices,
    triangles,
    tri(a, b, c) {
      let ids = [a, b, c].map((v) => {
        const k = v.join(",");
        if (!index.has(k)) {
          index.set(k, vertices.length);
          vertices.push(v);
        }
        return index.get(k);
      });
      if (new Set(ids).size === 3) triangles.push(ids);
    },
  };
}
const xyz = (p, z) => [p.X / S, p.Y / S, z];
function caps(m, tree, z, up) {
  for (const group of groups(tree)) {
    const pts = group.flat(),
      holes = [];
    let n = group[0].length;
    for (const p of group.slice(1)) {
      holes.push(n);
      n += p.length;
    }
    const tris = earcut(
      pts.flatMap((p) => [p.X, p.Y]),
      holes,
      2,
    );
    for (let i = 0; i < tris.length; i += 3) {
      let [a, b, c] = tris.slice(i, i + 3).map((j) => pts[j]);
      const area = (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X);
      if (area > 0 !== up) [b, c] = [c, b];
      m.tri(xyz(a, z), xyz(b, z), xyz(c, z));
    }
  }
}
function walls(m, tree, z0, z1) {
  for (const p of paths(tree))
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length];
      m.tri(xyz(a, z0), xyz(b, z0), xyz(b, z1));
      m.tri(xyz(a, z0), xyz(b, z1), xyz(a, z1));
    }
}
function solid(tree, z0, z1) {
  const m = mesh();
  caps(m, tree, z0, false);
  caps(m, tree, z1, true);
  walls(m, tree, z0, z1);
  return m;
}
export function meshes(g) {
  const base = solid(g.base, 0, 4),
    letters = solid(g.lettering, 4, 5),
    whole = mesh();
  caps(whole, g.base, 0, false);
  walls(whole, g.base, 0, 4);
  const exposed = clip(
    paths(g.base),
    paths(g.lettering),
    C.ClipType.ctDifference,
  );
  caps(whole, exposed, 4, true);
  walls(whole, g.lettering, 4, 5);
  caps(whole, g.lettering, 5, true);
  return { base, letters, whole };
}
export function verifyMesh(m) {
  const edges = new Map();
  let vol = 0;
  for (const t of m.triangles) {
    const [a, b, c] = t.map((i) => m.vertices[i]);
    vol +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) +
        a[1] * (b[2] * c[0] - b[0] * c[2]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    for (let i = 0; i < 3; i++) {
      const x = t[i],
        y = t[(i + 1) % 3],
        key = x < y ? `${x},${y}` : `${y},${x}`;
      const slot = edges.get(key) || [0, 0];
      slot[x < y ? 0 : 1]++;
      edges.set(key, slot);
    }
  }
  if (!(vol > 0) || [...edges.values()].some(([a, b]) => a !== 1 || b !== 1))
    throw Error(
      "Model neprošel kontrolou uzavřenosti. Zkuste jiný font nebo větší velikost.",
    );
  return vol;
}
export function exportStl(m) {
  verifyMesh(m);
  const buf = new ArrayBuffer(84 + m.triangles.length * 50),
    d = new DataView(buf);
  d.setUint32(80, m.triangles.length, true);
  m.triangles.forEach((t, i) =>
    t.forEach((j, k) =>
      m.vertices[j].forEach((v, l) =>
        d.setFloat32(84 + i * 50 + 12 + k * 12 + l * 4, v, true),
      ),
    ),
  );
  return new Uint8Array(buf);
}
export function export3mf(g, ms) {
  verifyMesh(ms.base);
  verifyMesh(ms.letters);
  const obj = (id, m, col) =>
    `<object id="${id}" type="model" pid="1" pindex="${col}"><mesh><vertices>${m.vertices.map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`).join("")}</vertices><triangles>${m.triangles.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join("")}</triangles></mesh></object>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="1"><base name="Podklad" displaycolor="${COLORS[g.config.base][1]}FF"/><base name="Napis" displaycolor="${COLORS[g.config.letter][1]}FF"/></basematerials>${obj(2, ms.base, 0)}${obj(3, ms.letters, 1)}<object id="4" type="model"><components><component objectid="2"/><component objectid="3"/></components></object></resources><build><item objectid="4"/></build></model>`;
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    ),
    "3D/3dmodel.model": strToU8(xml),
  });
}
export function previewPaths(g) {
  const path = (t) =>
    paths(t)
      .map((p) => "M" + p.map((v) => `${v.X / S},${-v.Y / S}`).join("L") + "Z")
      .join("");
  return { base: path(g.base), letters: path(g.lettering) };
}
export async function loadFont(font) {
  const r = await fetch(`/assets/fonts/keychain/${font}-v1.ttf`);
  if (!r.ok) throw Error("Písmo se nepodařilo načíst.");
  return r.arrayBuffer();
}
