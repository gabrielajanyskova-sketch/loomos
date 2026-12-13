// Availability is stored separately from the immutable color IDs used by historical orders.
import {
  OFFERED_COLOR_IDS,
  OFFERED_FONT_IDS,
  normalizeAvailableColors,
  COLORS,
} from "../../assets/js/keychain-config.mjs";
import { assertSameOrigin, fail, json, readJson } from "./http.js";
export async function availableColors(db) {
  const row = await db
    .prepare("SELECT value FROM keychain_settings WHERE key='available_colors'")
    .first();
  return row
    ? normalizeAvailableColors(JSON.parse(row.value))
    : [...OFFERED_COLOR_IDS];
}
export async function list(db) {
  return json({ available: await availableColors(db) });
}
export async function save(db, request) {
  assertSameOrigin(request);
  const data = await readJson(request, 2048);
  let available;
  try {
    available = normalizeAvailableColors(data.available);
  } catch (e) {
    fail(400, e.message);
  }
  await db
    .prepare(
      "INSERT INTO keychain_settings (key,value) VALUES ('available_colors',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    )
    .bind(JSON.stringify(available))
    .run();
  return json({ available });
}
export async function assertAvailableColors(db, lines) {
  const configs = lines
    .filter((line) => line.config)
    .map((line) => line.config);
  if (!configs.length) return;
  const available = await availableColors(db);
  for (const c of configs) {
    if (!OFFERED_FONT_IDS.includes(c.font))
      fail(
        409,
        "Toto písmo již není v nabídce. Odeberte klíčenku z košíku a vyberte jiné písmo.",
      );
    for (const id of [c.base, c.letter]) {
      if (!available.includes(id))
        fail(
          409,
          `Barva ${COLORS[id]?.[0] || id} již není dostupná. Odeberte klíčenku z košíku a vyberte jinou barvu.`,
        );
    }
  }
}
