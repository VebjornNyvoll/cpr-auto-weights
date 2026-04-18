/**
 * CPR Auto Weights
 *
 * Estimates a weight (kg) for Cyberpunk Red items based on their type and
 * system attributes, and stores the estimate into the field used by
 * mmuton's Cyberpunk Red Weight System so it shows up in inventory totals.
 *
 * The GM can override any estimated weight; overrides are preserved and
 * never clobbered unless the GM explicitly re-runs the "recalculate" action.
 */

const MODULE_ID = "cpr-auto-weights";
const WEIGHT_MODULE_ID = "mmutons-cyberpunk-red-weight-system";

/**
 * Flag key used to remember that we set the weight automatically.
 * If this flag is missing, the weight is treated as a manual override and
 * will not be overwritten on update.
 */
const AUTO_FLAG = "autoWeight";

/**
 * Where we write the weight. The mmuton weight-system module is expected
 * to read either a flag or a system field; we mirror to both locations so
 * the integration is resilient to either implementation.
 *
 * Configurable via the "weightFieldPath" setting (dot-path on the item).
 */
const DEFAULT_WEIGHT_FIELD = `flags.${WEIGHT_MODULE_ID}.weight`;

// ---------------------------------------------------------------------------
// Weight estimation tables
// ---------------------------------------------------------------------------

/**
 * Base weights (kg) by CPR weapon "type" (system.weaponType) and size/role.
 * Values are rough real-world estimates for a loaded weapon.
 */
const WEAPON_TYPE_WEIGHTS = {
  // Ranged
  pistol: 1.0,           // medium pistol
  smg: 2.5,
  shotgun: 3.5,
  assaultRifle: 3.8,
  sniperRifle: 5.5,
  bowsAndCrossbows: 2.0,
  grenadeLauncher: 4.0,
  rocketLauncher: 8.0,
  heavyWeapon: 10.0,

  // Melee
  lightMelee: 0.5,       // knife, brass knuckles
  mediumMelee: 1.5,      // baton, machete
  heavyMelee: 2.5,       // sword, axe
  veryHeavyMelee: 4.0,   // greatsword, polearm
  martialArts: 0.0,
  brawling: 0.0,
  exotic: 1.5,
};

/** Modifiers applied to weapon base weight for known CPR tags/qualities. */
const WEAPON_TAG_MODIFIERS = {
  excellent: 0.9,    // higher-quality build often means lighter materials
  poor: 1.1,
  heavy: 1.5,
  light: 0.7,
  concealable: 0.85,
  smart: 1.1,
  techweapon: 1.1,
};

/**
 * Armor weight (kg) scales with SP. These brackets follow the CPR core rules
 * categories: light (SP 7-11), medium (SP 12-13), heavy (SP 14+), plus
 * bodyweight armor (SP 11/18) which is noticeably lighter.
 */
function estimateArmorWeight(system) {
  const sp = Number(system?.bodyLocation?.sp ?? system?.sp ?? 0);
  const isBodyweight = !!system?.isBodyweight || /bodyweight/i.test(system?.type ?? "");

  if (isBodyweight) {
    if (sp >= 18) return 4.0;
    return 1.5;
  }
  if (sp >= 18) return 12.0; // MetalGear, ACPA-adjacent
  if (sp >= 14) return 8.0;  // heavy armorjack
  if (sp >= 12) return 5.0;  // medium armorjack
  if (sp >= 7) return 2.5;   // light armorjack / leathers
  if (sp > 0) return 1.0;    // kevlar / T-shirt
  return 0.2;
}

/** Ammo (kg) per 10 rounds, by variant. */
const AMMO_WEIGHT_PER_10 = {
  basic: 0.15,
  armorPiercing: 0.18,
  expansive: 0.18,
  incendiary: 0.2,
  poison: 0.2,
  rubber: 0.1,
  smart: 0.2,
  emp: 0.2,
  sleep: 0.15,
  biotoxin: 0.2,
  flechette: 0.18,
  slug: 0.25,
  battery: 0.3,
  grenade: 0.4,
  rocket: 1.2,
  arrow: 0.05,
};

/** Default per-item fallbacks (kg) by CPR item type. */
const ITEM_TYPE_DEFAULTS = {
  weapon: 1.5,
  armor: 3.0,
  ammo: 0.15,
  gear: 0.5,
  clothing: 0.3,
  cyberware: 0.2,
  netarch: 0.0,
  program: 0.0,
  criticalInjury: 0.0,
  role: 0.0,
  skill: 0.0,
  drug: 0.05,
  itemUpgrade: 0.1,
  vehicle: 0.0,
};

// ---------------------------------------------------------------------------
// Estimation
// ---------------------------------------------------------------------------

/**
 * Estimate a weight in kg for a CPR item.
 *
 * @param {Item} item Foundry Item document (or plain source data)
 * @returns {number} Rounded to 2 decimals, always >= 0.
 */
export function estimateItemWeight(item) {
  const type = item?.type;
  const system = item?.system ?? {};
  let weight;

  switch (type) {
    case "weapon":
      weight = estimateWeaponWeight(system);
      break;
    case "armor":
      weight = estimateArmorWeight(system);
      break;
    case "ammo":
      weight = estimateAmmoWeight(system);
      break;
    case "gear":
      weight = estimateGearWeight(system);
      break;
    case "clothing":
      weight = 0.3;
      break;
    case "cyberware":
      weight = estimateCyberwareWeight(system);
      break;
    default:
      weight = ITEM_TYPE_DEFAULTS[type] ?? 0;
  }

  // Multiply by "amount" for stackable items (ammo is handled internally).
  if (type !== "ammo" && type !== "weapon" && type !== "armor") {
    const amount = Number(system.amount ?? 1);
    if (amount > 1) weight *= amount;
  }

  return Math.max(0, Math.round(weight * 100) / 100);
}

function estimateWeaponWeight(system) {
  const wt = system.weaponType ?? system.type;
  let w = WEAPON_TYPE_WEIGHTS[wt] ?? ITEM_TYPE_DEFAULTS.weapon;

  // Magazine capacity nudges weight up for large belts/drums.
  const mag = Number(system.magazine?.max ?? system.magazine ?? 0);
  if (mag >= 100) w += 2.0;
  else if (mag >= 50) w += 1.0;
  else if (mag >= 30) w += 0.3;

  // ROF > 1 suggests an autoloader / more mechanism.
  const rof = Number(system.rof ?? 1);
  if (rof >= 2) w += 0.2;

  // Apply tag/quality modifiers (multiplicative).
  const tags = collectTags(system);
  for (const tag of tags) {
    const mod = WEAPON_TAG_MODIFIERS[tag];
    if (mod) w *= mod;
  }

  return w;
}

function estimateAmmoWeight(system) {
  const variant = system.variety ?? system.variant ?? "basic";
  const per10 = AMMO_WEIGHT_PER_10[variant] ?? AMMO_WEIGHT_PER_10.basic;
  const amount = Number(system.amount ?? 1);
  return (per10 / 10) * amount;
}

function estimateGearWeight(system) {
  // Some gear has explicit hints in the name/description; default otherwise.
  const name = (system.name ?? "").toLowerCase();
  if (/medtech bag|medical bag|trauma/.test(name)) return 2.0;
  if (/tool|kit|techtool/.test(name)) return 1.5;
  if (/rope|cable/.test(name)) return 2.5;
  if (/battery|power cell/.test(name)) return 0.5;
  if (/flashlight|torch/.test(name)) return 0.3;
  if (/binoculars|scanner/.test(name)) return 0.8;
  const amount = Number(system.amount ?? 1);
  return ITEM_TYPE_DEFAULTS.gear * amount;
}

function estimateCyberwareWeight(system) {
  // Most cyberware is installed; "carry weight" mostly matters pre-install.
  const fs = Number(system.humanityLoss?.static ?? system.humanityDV ?? 0);
  // Use humanity loss as a proxy for bulk.
  if (fs >= 12) return 2.0;
  if (fs >= 7) return 1.0;
  if (fs >= 3) return 0.5;
  return 0.2;
}

function collectTags(system) {
  const out = new Set();
  const maybePush = (v) => {
    if (!v) return;
    if (Array.isArray(v)) v.forEach(maybePush);
    else if (typeof v === "object") Object.entries(v).forEach(([k, on]) => { if (on) out.add(k); });
    else if (typeof v === "string") out.add(v);
  };
  maybePush(system.tags);
  maybePush(system.quality);
  maybePush(system.weaponTags);
  return out;
}

// ---------------------------------------------------------------------------
// Foundry hooks
// ---------------------------------------------------------------------------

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

  game.settings.register(MODULE_ID, "weightFieldPath", {
    name: `${MODULE_ID}.settings.weightFieldPath`,
    hint: `${MODULE_ID}.settings.weightFieldPathHint`,
    scope: "world",
    config: true,
    type: String,
    default: DEFAULT_WEIGHT_FIELD,
  });

  game.settings.register(MODULE_ID, "overwriteManual", {
    name: `${MODULE_ID}.settings.overwriteManual`,
    hint: `${MODULE_ID}.settings.overwriteManualHint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });
});

Hooks.once("ready", () => {
  if (!game.settings.get(MODULE_ID, "enabled")) return;

  if (!game.modules.get(WEIGHT_MODULE_ID)?.active) {
    ui.notifications?.warn(
      `[${MODULE_ID}] The required module "${WEIGHT_MODULE_ID}" is not active. Auto-weights will still be computed, but may not be displayed.`
    );
  }

  console.log(`${MODULE_ID} | Ready`);
});

/**
 * On item create: estimate and stamp a weight.
 */
Hooks.on("preCreateItem", (item, data /* , options, userId */) => {
  if (!game.settings.get(MODULE_ID, "enabled")) return;
  if (hasExistingWeight(data) && !game.settings.get(MODULE_ID, "overwriteManual")) return;
  const estimate = estimateItemWeight({ type: data.type, system: data.system ?? {} });
  applyWeight(item, data, estimate, /*viaCreate*/ true);
});

/**
 * On item update: re-estimate if a relevant attribute changed.
 */
Hooks.on("preUpdateItem", (item, changes /* , options, userId */) => {
  if (!game.settings.get(MODULE_ID, "enabled")) return;
  if (!changesAffectWeight(changes)) return;
  const wasAuto = !!item.getFlag?.(MODULE_ID, AUTO_FLAG);
  if (!wasAuto && !game.settings.get(MODULE_ID, "overwriteManual")) return;

  const merged = foundry.utils.mergeObject(item.toObject(), changes, { inplace: false });
  const estimate = estimateItemWeight({ type: merged.type, system: merged.system ?? {} });
  applyWeight(item, changes, estimate, /*viaCreate*/ false);
});

/**
 * Expose a manual "recalculate for selected" action via a macro-friendly API.
 *   game.modules.get("cpr-auto-weights").api.recalculate(actor)
 *   game.modules.get("cpr-auto-weights").api.recalculate(item)
 */
Hooks.once("ready", () => {
  const api = {
    estimateItemWeight,
    recalculate: async (target) => {
      if (!target) return;
      if (target.documentName === "Item") {
        return recalculateItem(target);
      }
      if (target.documentName === "Actor") {
        const updates = [];
        for (const item of target.items) {
          const estimate = estimateItemWeight(item);
          updates.push(weightUpdatePayload(item, estimate));
        }
        return target.updateEmbeddedDocuments("Item", updates);
      }
    },
  };
  const mod = game.modules.get(MODULE_ID);
  if (mod) mod.api = api;
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fieldPath() {
  return game.settings.get(MODULE_ID, "weightFieldPath") || DEFAULT_WEIGHT_FIELD;
}

function hasExistingWeight(data) {
  const path = fieldPath();
  const v = foundry.utils.getProperty(data, path);
  return v !== undefined && v !== null && v !== "";
}

function applyWeight(item, target, value, viaCreate) {
  const path = fieldPath();
  foundry.utils.setProperty(target, path, value);
  // Also mirror to system.weight if the system has one; harmless if ignored.
  if (foundry.utils.hasProperty(target, "system")) {
    foundry.utils.setProperty(target, "system.weight", value);
  }
  foundry.utils.setProperty(target, `flags.${MODULE_ID}.${AUTO_FLAG}`, true);

  if (!viaCreate) {
    console.debug(`${MODULE_ID} | Updated weight of ${item?.name ?? "item"} -> ${value}kg`);
  }
}

async function recalculateItem(item) {
  const estimate = estimateItemWeight(item);
  const update = weightUpdatePayload(item, estimate);
  return item.update(update);
}

function weightUpdatePayload(item, value) {
  const path = fieldPath();
  const update = { _id: item.id };
  foundry.utils.setProperty(update, path, value);
  foundry.utils.setProperty(update, "system.weight", value);
  foundry.utils.setProperty(update, `flags.${MODULE_ID}.${AUTO_FLAG}`, true);
  return update;
}

/** Attributes whose change should trigger re-estimation. */
const WEIGHT_RELEVANT_KEYS = [
  "type",
  "system.weaponType",
  "system.magazine",
  "system.rof",
  "system.tags",
  "system.weaponTags",
  "system.quality",
  "system.amount",
  "system.variety",
  "system.variant",
  "system.bodyLocation",
  "system.sp",
  "system.isBodyweight",
  "system.humanityLoss",
];

function changesAffectWeight(changes) {
  return WEIGHT_RELEVANT_KEYS.some((k) => foundry.utils.hasProperty(changes, k));
}
