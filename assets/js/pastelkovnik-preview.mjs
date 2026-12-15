// Orthographic product illustration based on the V4 print dimensions (in mm).
// Canvas rendering is local; no name or selected colour is sent to a service.
import { COLORS } from "./keychain-config.mjs";
import { PENCIL_SIZES } from "./pastelkovnik-config.mjs";

export const PENCIL_GEOMETRY = Object.freeze({
  depth: 66,
  height: 68,
  wall: 2.4,
  frontWall: 5.2,
  floor: 3.2,
  corner: 8,
  nameHeight: 72,
  nameOverhang: 8,
  nameDepth: 5.2,
  recess: 1.8,
  nameBottom: 2.8,
});

// Both variants share one camera scale so switching to 205 mm actually extends
// the holder by 25 mm without shrinking its height or the depth of the pockets.
export function previewScale(canvasWidth, canvasHeight) {
  const maxWidth = Math.max(
    ...Object.values(PENCIL_SIZES).map((size) => size.width),
  );
  return Math.min(canvasWidth / (maxWidth + 51), canvasHeight / 115);
}

export function pocketBounds(width, count) {
  const { wall, depth, frontWall } = PENCIL_GEOMETRY;
  const left = -width / 2 + wall;
  const step = (width - 2 * wall) / count;
  return Array.from({ length: count }, (_, i) => ({
    x0: left + i * step + (i ? wall / 2 : 0),
    x1: left + (i + 1) * step - (i < count - 1 ? wall / 2 : 0),
    y0: -depth / 2 + frontWall,
    y1: depth / 2 - wall,
  }));
}

// Smoothly rounded shell, with smaller radii at the cavity's outside corners.
function roundedRect(x0, y0, x1, y1, radii) {
  const r = Array.isArray(radii) ? radii : Array(4).fill(radii);
  const corners = [
    [x1 - r[0], y0 + r[0], -Math.PI / 2, r[0]],
    [x1 - r[1], y1 - r[1], 0, r[1]],
    [x0 + r[2], y1 - r[2], Math.PI / 2, r[2]],
    [x0 + r[3], y0 + r[3], Math.PI, r[3]],
  ];
  return corners.flatMap(([x, y, angle, radius]) =>
    radius
      ? Array.from({ length: 10 }, (_, i) => {
          const a = angle + (i * Math.PI) / 18;
          return [x + radius * Math.cos(a), y + radius * Math.sin(a)];
        })
      : [[x, y]],
  );
}

function shade(hex, amount) {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16));
  return (
    "rgb(" +
    rgb
      .map((v) =>
        Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount),
      )
      .join(",") +
    ")"
  );
}

export function paintPencil(canvas, { name, width, pockets, base, letter }) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !COLORS[base] || !COLORS[letter]) return;
  const W = canvas.width,
    H = canvas.height;
  const g = PENCIL_GEOMETRY;
  const body = COLORS[base][1],
    ink = COLORS[letter][1];
  // Similar front three-quarter perspective to the actual print-model render.
  const yaw = 0.16,
    pitch = 0.42;
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.sin(pitch) * b,
    d = -Math.sin(pitch) * a,
    e = -Math.cos(pitch);
  const scale = previewScale(W, H);
  const originX = W / 2,
    originY = H / 2 + scale * 31;
  const project = ([x, y, z]) => [
    originX + scale * (a * x + b * y),
    originY + scale * (c * x + d * y + e * z),
  ];
  const path = (points) => {
    points.forEach((point, i) => {
      const [x, y] = project(point);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };
  const at = (points, z) => points.map(([x, y]) => [x, y, z]);
  const poly = (points, fill) => {
    ctx.beginPath();
    path(points);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const grad = (from, to, stopA, stopB) => {
    const v = ctx.createLinearGradient(...project(from), ...project(to));
    v.addColorStop(0, stopA);
    v.addColorStop(1, stopB);
    return v;
  };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, W * 0.18, H);
  bg.addColorStop(0, "#faf5ee");
  bg.addColorStop(1, "#e5d8c8");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const outer = roundedRect(
    -width / 2,
    -g.depth / 2,
    width / 2,
    g.depth / 2,
    g.corner,
  );
  const holes = pocketBounds(width, pockets).map(({ x0, x1, y0, y1 }, i) =>
    roundedRect(x0, y0, x1, y1, [
      i === pockets - 1 ? 2.8 : 0,
      i === pockets - 1 ? 2.8 : 0,
      i === 0 ? 2.8 : 0,
      i === 0 ? 2.8 : 0,
    ]),
  );

  // Contact shadow on the studio surface.
  ctx.save();
  ctx.shadowColor = "#30211555";
  ctx.shadowBlur = W * 0.025;
  ctx.shadowOffsetX = W * 0.013;
  ctx.shadowOffsetY = H * 0.022;
  poly(at(outer, 0), "#65574b28");
  ctx.restore();

  // Visible external faces, with different light levels at the rounded ends.
  for (let i = 0; i < outer.length; i++) {
    const A = outer[i],
      B = outer[(i + 1) % outer.length];
    const dx = B[0] - A[0],
      dy = B[1] - A[1];
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const nx = dy / len,
      ny = -dx / len;
    if (nx * b - ny * a <= 0) continue;
    const light = -0.19 + 0.27 * Math.max(0, -ny) - 0.12 * Math.max(0, nx);
    const fill = grad(
      [0, 0, g.height],
      [0, 0, 0],
      shade(body, light),
      shade(body, light - 0.12),
    );
    poly(
      [
        [...A, 0],
        [...B, 0],
        [...B, g.height],
        [...A, g.height],
      ],
      fill,
    );
  }

  // Draw each cavity clipped to its real top opening. This keeps the rear and
  // side interior walls visible without drawing the floor through the front.
  for (const hole of holes) {
    ctx.save();
    ctx.beginPath();
    path(at(hole, g.height));
    ctx.clip();
    poly(at(hole, g.height), shade(body, -0.62));
    poly(at(hole, g.floor), shade(body, -0.37));
    for (let i = 0; i < hole.length; i++) {
      const A = hole[i],
        B = hole[(i + 1) % hole.length];
      const dx = B[0] - A[0],
        dy = B[1] - A[1];
      const len = Math.hypot(dx, dy);
      if (!len) continue;
      const nx = -dy / len,
        ny = dx / len;
      if (nx * b - ny * a <= 0) continue;
      const light = -0.26 - 0.14 * Math.max(0, nx);
      poly(
        [
          [...A, g.floor],
          [...B, g.floor],
          [...B, g.height],
          [...A, g.height],
        ],
        grad(
          [0, 0, g.height],
          [0, 0, g.floor],
          shade(body, light),
          shade(body, -0.63),
        ),
      );
    }
    ctx.restore();
  }

  ctx.beginPath();
  path(at(outer, g.height));
  holes.forEach((hole) => path(at(hole, g.height)));
  ctx.fillStyle = grad(
    [0, -33, g.height],
    [0, 33, g.height],
    shade(body, 0.27),
    shade(body, 0.12),
  );
  ctx.fill("evenodd");

  // Raised separate Pacifico insert: 72 mm high, slight side/top overhang and
  // 3.4 mm proud of the face. Very unusual names preserve readable proportions.
  const displayName = name.trim() || "Vaše jméno";
  ctx.font = '100px "Pacifico"';
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(displayName);
  const glyphWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const glyphHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  if (!glyphWidth || !glyphHeight) return;
  let textWidth = width + g.nameOverhang,
    textHeight = g.nameHeight;
  const ratio = glyphWidth / glyphHeight;
  // Keep the intended size for ordinary names, limit extreme distortion.
  const minRatio = ratio * 0.65,
    maxRatio = ratio * 1.65;
  if (textWidth / textHeight > maxRatio) textWidth = maxRatio * textHeight;
  if (textWidth / textHeight < minRatio) textHeight = textWidth / minRatio;
  const sx = textWidth / glyphWidth,
    sy = textHeight / glyphHeight;
  const baseline = g.nameBottom + textHeight - m.actualBoundingBoxAscent * sy;
  const startX = -textWidth / 2 + m.actualBoundingBoxLeft * sx;
  const letterPlane = (y, color, stroke = false) => {
    const [x, yy] = project([startX, y, baseline]);
    ctx.setTransform(scale * a * sx, scale * c * sx, 0, -scale * e * sy, x, yy);
    ctx.font = '100px "Pacifico"';
    ctx.fillStyle = color;
    ctx.fillText(displayName, 0, 0);
    if (stroke) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.76 / Math.min(sx, sy);
      ctx.lineJoin = "round";
      ctx.strokeText(displayName, 0, 0);
    }
  };
  const rear = -g.depth / 2 + g.recess;
  // The text shadow is subtle and only where the insert sits against the wall.
  ctx.save();
  letterPlane(-g.depth / 2 - 0.18, shade(body, -0.32), true);
  ctx.restore();
  for (let i = 0; i <= 16; i++) {
    letterPlane(
      rear - (g.nameDepth * i) / 16,
      shade(ink, -0.32 + 0.16 * (i / 16)),
      true,
    );
  }
  letterPlane(rear - g.nameDepth, shade(ink, 0.045), true);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
