/**
 * CPR Auto Weights
 *
 * Estimates a weight (kg) for Cyberpunk Red items based on their type and
 * system attributes, and writes the estimate to the flag read by
 * mmuton's Cyberpunk Red Weight System:
 *
 *     item.flags["mmutons-cyberpunk-red-weight-system"].weight = { value: Number }
 *
 * mmuton's module scales by `system.amount` itself (see its `getItemWeight`),
 * so we always write per-unit weight.
 *
 * The GM can override any estimated weight — overrides are preserved and
 * never overwritten unless the "Overwrite manual weights" setting is on or
 * the GM explicitly calls the recalculate API.
 *
 * CPR field paths verified against cyberpunk-red-core source
 * (src/modules/datamodels/item/*.js).
 */

const MODULE_ID = "cpr-auto-weights";
const WEIGHT_MODULE_ID = "mmutons-cyberpunk-red-weight-system";
const WEIGHT_FLAG = "weight";       // { value: Number }
const AUTO_FLAG = "autoWeight";     // our own flag: true if we set the weight

// ---------------------------------------------------------------------------
// Weight tables (kg, per-unit)
// Aligned with the order-of-magnitude of mmuton's default-weights.json.
// ---------------------------------------------------------------------------

/**
 * Base weights by CPR weapon type.
 * Keys come from CONFIG.CPR.weaponTypes (config.js:182).
 */
const WEAPON_TYPE_WEIGHTS = {
  // Pistols
  medPistol: 1.0,
  heavyPistol: 1.5,
  vHeavyPistol: 2.0,
  // SMG / rifles
  smg: 2.0,
  heavySmg: 3.0,
  assaultRifle: 4.0,
  sniperRifle: 5.0,
  shotgun: 3.0,
  bow: 1.5,
  grenadeLauncher: 4.0,
  rocketLauncher: 8.0,
  thrownWeapon: 0.5,
  // Melee
  lightMelee: 0.5,
  medMelee: 1.5,
  heavyMelee: 3.0,
  vHeavyMelee: 4.0,
  // Intrinsic
  martialArts: 0,
  unarmed: 0,
};

/**
 * Ammo weight per single round, by CPR ammo variety.
 * Keys come from CONFIG.CPR.ammoVarieties (config.js:204).
 * Values align with mmuton's defaults (10-round pack ≈ these × 10).
 */
const AMMO_WEIGHT_PER_ROUND = {
  arrow: 0.02,
  battery: 0.1,
  grenade: 0.4,
  heavyPistol: 0.015,
  medPistol: 0.01,
  paintball: 0.01,
  rifle: 0.025,
  rocket: 1.2,
  shotgunShell: 0.035,
  shotgunSlug: 0.045,
  vHeavyPistol: 0.02,
  custom: 0.02,
};

/** Fallback defaults (kg, per unit) by Foundry item type. */
const ITEM_TYPE_DEFAULTS = {
  weapon: 1.5,
  armor: 3.0,
  ammo: 0.02,      // overridden by variety
  gear: 0.5,
  clothing: 0.2,   // matches mmuton clothing defaults
  cyberware: 0.5,
  drug: 0.1,
  itemUpgrade: 0.1,
  cyberdeck: 1.0,
  vehicle: 0,
  netarch: 0,
  program: 0,
  role: 0,
  skill: 0,
  criticalInjury: 0,
};

// ---------------------------------------------------------------------------
// Per-type estimators
// ---------------------------------------------------------------------------

/**
 * Estimate a weight in kg for a CPR item (per single unit — mmuton's
 * module multiplies by system.amount itself).
 *
 * @param {Item|object} item Foundry Item document or { type, system, name } shape
 * @returns {number} Rounded to 2 decimals, always >= 0.
 */
export function estimateItemWeight(item) {
  const type = item?.type;
  const system = item?.system ?? {};
  const name = (item?.name ?? "").trim();
  let weight;

  switch (type) {
    case "weapon":
      weight = estimateWeaponWeight(system);
      break;
    case "armor":
      weight = estimateArmorWeight(system, name);
      break;
    case "ammo":
      weight = estimateAmmoWeight(system);
      break;
    case "gear":
      weight = estimateGearWeight(system, name);
      break;
    case "clothing":
      weight = ITEM_TYPE_DEFAULTS.clothing;
      break;
    case "cyberware":
      weight = estimateCyberwareWeight(system);
      break;
    case "itemUpgrade":
      weight = ITEM_TYPE_DEFAULTS.itemUpgrade;
      break;
    case "drug":
      weight = ITEM_TYPE_DEFAULTS.drug;
      break;
    case "cyberdeck":
      weight = ITEM_TYPE_DEFAULTS.cyberdeck;
      break;
    default:
      weight = ITEM_TYPE_DEFAULTS[type] ?? 0;
  }

  return Math.max(0, Math.round(weight * 100) / 100);
}

function estimateWeaponWeight(system) {
  const wt = system.weaponType;
  let w = WEAPON_TYPE_WEIGHTS[wt] ?? ITEM_TYPE_DEFAULTS.weapon;

  // Large magazines add meaningful mass (belts, drums).
  const mag = Number(system.magazine?.max ?? 0);
  if (mag >= 100) w += 2.0;
  else if (mag >= 50) w += 1.0;
  else if (mag >= 30) w += 0.3;

  // Autofire-capable weapons run a bit heavier.
  const rof = Number(system.rof ?? 1);
  if (rof >= 2) w += 0.2;

  // Concealable weapons trend lighter.
  if (system.concealable?.concealable) w *= 0.85;

  // Quality nudges.
  if (system.quality === "excellent") w *= 0.95;
  else if (system.quality === "poor") w *= 1.1;

  return w;
}

function estimateArmorWeight(system, name) {
  // Shields are comparatively light.
  if (system.isShield) {
    const hp = Number(system.shieldHitPoints?.max ?? 10);
    if (hp >= 15) return 2.0;
    return 1.0;
  }

  // Head armor (helmets) are lighter than body armor.
  if (system.isHeadLocation) {
    const sp = Number(system.headLocation?.sp ?? 0);
    if (sp >= 14) return 2.5;
    if (sp >= 11) return 1.5;
    if (sp >= 7) return 1.0;
    return 0.5;
  }

  // Bodyweight suits are deliberately concealable / light — detect by name
  // since CPR has no dedicated field for "bodyweight" armor.
  const isBodyweight = /bodyweight|subdermal/i.test(name);

  const sp = Number(system.bodyLocation?.sp ?? 0);
  if (isBodyweight) {
    // Bodyweight Suit in mmuton's defaults is 5 kg; subdermal plates ~4 kg.
    if (sp >= 14) return 6.0;
    return 5.0;
  }
  if (sp >= 18) return 12.0;   // MetalGear / experimental
  if (sp >= 14) return 8.0;    // heavy armorjack
  if (sp >= 12) return 5.0;    // medium armorjack
  if (sp >= 7) return 2.5;     // light armorjack / leathers
  if (sp > 0) return 1.0;      // kevlar / T-shirt
  return 0.2;
}

function estimateAmmoWeight(system) {
  const variety = system.variety ?? "custom";
  return AMMO_WEIGHT_PER_ROUND[variety] ?? ITEM_TYPE_DEFAULTS.ammo;
}

function estimateGearWeight(system, name) {
  // Name-based heuristics for common gear — falls through to a flat default.
  const n = name.toLowerCase();
  if (/medtech bag|medical bag|trauma|medkit/.test(n)) return 2.0;
  if (/tool|kit|techtool|electronics? set/.test(n)) return 1.5;
  if (/rope|cable/.test(n)) return 2.5;
  if (/battery|power cell|cell pack/.test(n)) return 0.5;
  if (/flashlight|torch/.test(n)) return 0.3;
  if (/binoculars|scanner|viewer/.test(n)) return 0.8;
  if (/bag|backpack|carryall|duffel/.test(n)) return 1.0;
  if (/tent|shelter/.test(n)) return 3.0;
  if (/rations?|food|water/.test(n)) return 0.5;
  return ITEM_TYPE_DEFAULTS.gear;
}

function estimateCyberwareWeight(system) {
  // Proxy bulk via humanity loss (roughly correlates with size of chrome).
  // mmuton's defaults cluster around 0.5 kg for small chrome, 1-2 kg for big pieces.
  const hl = Number(system.humanityLoss?.static ?? 0);
  if (hl >= 12) return 2.0;
  if (hl >= 7) return 1.0;
  return 0.5;
}

// ---------------------------------------------------------------------------
// Foundry hooks
// ---------------------------------------------------------------------------

// Guard so the estimator can be imported in Node (for tests) without Foundry globals.
if (typeof Hooks !== "undefined") registerHooks();

function registerHooks() {
Hooks.once("init", () => {
  console.log(`${MODULE_ID} | Initializing`);

  game.settings.register(MODULE_ID, "enabled", {
    name: `${MODULE_ID}.settings.enabled`,
    hint: `${MODULE_ID}.settings.enabledHint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  game.settings.register(MODULE_ID, "overwriteManual", {
    name: `${MODULE_ID}.settings.overwriteManual`,
    hint: `${MODULE_ID}.settings.overwriteManualHint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register(MODULE_ID, "migrationVersion", {
    scope: "world",
    config: false,
    type: String,
    default: "",
  });
});

Hooks.once("ready", async () => {
  if (!game.settings.get(MODULE_ID, "enabled")) return;

  if (!game.modules.get(WEIGHT_MODULE_ID)?.active) {
    ui.notifications?.warn(
      `[${MODULE_ID}] The required module "${WEIGHT_MODULE_ID}" is not active. ` +
      `Auto-weights will still be stamped, but totals won't be shown until it is enabled.`
    );
  }

  // One-shot migration: stamp weights on world items that have no weight yet.
  await maybeMigrate();

  // Expose a stable macro-friendly API.
  const mod = game.modules.get(MODULE_ID);
  if (mod) {
    mod.api = {
      estimateItemWeight,
      recalculate,
      recalculateAll,
    };
  }

  console.log(`${MODULE_ID} | Ready`);
});

/** On item creation, estimate & stamp a weight if there isn't one. */
Hooks.on("preCreateItem", (item, data /* , options, userId */) => {
  if (!game.settings.get(MODULE_ID, "enabled")) return;

  const existing = foundry.utils.getProperty(
    data,
    `flags.${WEIGHT_MODULE_ID}.${WEIGHT_FLAG}`
  );
  if (hasWeightValue(existing) && !game.settings.get(MODULE_ID, "overwriteManual")) {
    return; // Respect any weight shipped with the item (e.g., from a Weighted compendium).
  }

  const estimate = estimateItemWeight({
    type: data.type,
    system: data.system ?? {},
    name: data.name,
  });

  item.updateSource(buildFlagUpdate(estimate));
});

/** On item update, re-estimate if a relevant attribute changed (auto items only). */
Hooks.on("preUpdateItem", (item, changes /* , options, userId */) => {
  if (!game.settings.get(MODULE_ID, "enabled")) return;
  if (!changesAffectWeight(changes)) return;

  const wasAuto = !!item.getFlag?.(MODULE_ID, AUTO_FLAG);
  if (!wasAuto && !game.settings.get(MODULE_ID, "overwriteManual")) return;

  const merged = foundry.utils.mergeObject(item.toObject(), changes, {
    inplace: false,
  });
  const estimate = estimateItemWeight({
    type: merged.type,
    system: merged.system ?? {},
    name: merged.name,
  });

  foundry.utils.mergeObject(changes, buildFlagUpdate(estimate));
});
} // end registerHooks

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Recalculate the auto-weight for a single Item or all Items on an Actor.
 * Honors the "Overwrite manual weights" setting.
 */
async function recalculate(target, { force = false } = {}) {
  if (!target) return;
  if (target.documentName === "Item") return recalculateItem(target, force);
  if (target.documentName === "Actor") {
    const updates = [];
    for (const item of target.items) {
      const payload = buildItemUpdate(item, force);
      if (payload) updates.push(payload);
    }
    if (updates.length) {
      await target.updateEmbeddedDocuments("Item", updates);
    }
    return updates.length;
  }
}

/**
 * Recalculate every item in the world directory and every item on every actor.
 * Useful after tweaking the estimation tables. Honors "Overwrite manual" unless force=true.
 */
async function recalculateAll({ force = false } = {}) {
  let n = 0;
  // World-level items directory
  for (const item of game.items) {
    const payload = buildItemUpdate(item, force);
    if (payload) {
      await item.update(payload);
      n += 1;
    }
  }
  // Actors (and their embedded items)
  for (const actor of game.actors) {
    const updates = [];
    for (const item of actor.items) {
      const payload = buildItemUpdate(item, force);
      if (payload) updates.push(payload);
    }
    if (updates.length) {
      await actor.updateEmbeddedDocuments("Item", updates);
      n += updates.length;
    }
  }
  ui.notifications?.info(`[${MODULE_ID}] Recalculated ${n} item weights.`);
  return n;
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

/**
 * Build the flag/update payload that mmuton's module reads.
 * Stored shape: { value: Number } — matching its `getItemWeight`.
 */
function buildFlagUpdate(weight) {
  const update = {};
  foundry.utils.setProperty(
    update,
    `flags.${WEIGHT_MODULE_ID}.${WEIGHT_FLAG}`,
    { value: weight }
  );
  foundry.utils.setProperty(update, `flags.${MODULE_ID}.${AUTO_FLAG}`, true);
  return update;
}

function hasWeightValue(weightFlag) {
  if (!weightFlag || typeof weightFlag !== "object") return false;
  const v = Number(weightFlag.value);
  return Number.isFinite(v) && v > 0;
}

async function recalculateItem(item, force) {
  const payload = buildItemUpdate(item, force);
  if (!payload) return 0;
  await item.update(payload);
  return 1;
}

function buildItemUpdate(item, force) {
  const existing = item.getFlag?.(WEIGHT_MODULE_ID, WEIGHT_FLAG);
  const wasAuto = !!item.getFlag?.(MODULE_ID, AUTO_FLAG);
  const overwriteManual = game.settings.get(MODULE_ID, "overwriteManual");
  if (hasWeightValue(existing) && !wasAuto && !overwriteManual && !force) {
    return null;
  }
  const estimate = estimateItemWeight(item);
  const payload = { _id: item.id, ...buildFlagUpdate(estimate) };
  return payload;
}

/** Attributes whose change should trigger re-estimation of an auto item. */
const WEIGHT_RELEVANT_KEYS = [
  "type",
  "name",
  "system.weaponType",
  "system.magazine",
  "system.magazine.max",
  "system.rof",
  "system.concealable",
  "system.concealable.concealable",
  "system.quality",
  "system.variety",
  "system.bodyLocation",
  "system.bodyLocation.sp",
  "system.headLocation",
  "system.headLocation.sp",
  "system.isBodyLocation",
  "system.isHeadLocation",
  "system.isShield",
  "system.shieldHitPoints",
  "system.shieldHitPoints.max",
  "system.humanityLoss",
  "system.humanityLoss.static",
];

function changesAffectWeight(changes) {
  return WEIGHT_RELEVANT_KEYS.some((k) => foundry.utils.hasProperty(changes, k));
}

// ---------------------------------------------------------------------------
// Migration: stamp weights on items that don't have one yet.
// Runs once per module version bump. GM-only.
// ---------------------------------------------------------------------------

const MIGRATION_VERSION = "0.1.0";

async function maybeMigrate() {
  if (!game.user.isGM) return;
  if (game.settings.get(MODULE_ID, "migrationVersion") === MIGRATION_VERSION) return;

  let n = 0;

  // World directory items
  for (const item of game.items) {
    const existing = item.getFlag(WEIGHT_MODULE_ID, WEIGHT_FLAG);
    if (hasWeightValue(existing)) continue;
    const estimate = estimateItemWeight(item);
    if (estimate <= 0) continue;
    await item.update(buildFlagUpdate(estimate));
    n += 1;
  }

  // Actor-owned items
  for (const actor of game.actors) {
    const updates = [];
    for (const item of actor.items) {
      const existing = item.getFlag(WEIGHT_MODULE_ID, WEIGHT_FLAG);
      if (hasWeightValue(existing)) continue;
      const estimate = estimateItemWeight(item);
      if (estimate <= 0) continue;
      updates.push({ _id: item.id, ...buildFlagUpdate(estimate) });
    }
    if (updates.length) {
      await actor.updateEmbeddedDocuments("Item", updates);
      n += updates.length;
    }
  }

  await game.settings.set(MODULE_ID, "migrationVersion", MIGRATION_VERSION);
  if (n > 0) {
    ui.notifications?.info(`[${MODULE_ID}] Estimated weights for ${n} existing items.`);
  }
}
