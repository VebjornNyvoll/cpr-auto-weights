/**
 * Quick smoke test: run the estimator on representative fake items and
 * eyeball the output vs mmuton's hand-authored weights.
 *
 * Usage: node test-estimator.mjs
 */
import { estimateItemWeight } from "./scripts/main.mjs";

const cases = [
  // name, fake item, mmuton expected (from default-weights.json)
  ["Medium pistol (.357 equivalent)", { type: "weapon", name: "Liberty", system: { weaponType: "medPistol", magazine: { max: 12 }, rof: 2 } }, "~1.0"],
  ["Heavy pistol", { type: "weapon", name: "Magnum", system: { weaponType: "heavyPistol", magazine: { max: 8 }, rof: 2 } }, "~1.5"],
  ["Assault rifle (Arasaka Variable = 4)", { type: "weapon", name: "Arasaka Prototype Variable Assault Rifle", system: { weaponType: "assaultRifle", magazine: { max: 30 }, rof: 1 } }, "4"],
  ["SMG (ARS-5 = 2)", { type: "weapon", name: "ARS-5", system: { weaponType: "smg", magazine: { max: 40 }, rof: 1 } }, "2"],
  ["Sniper rifle (BMG-500 = 4)", { type: "weapon", name: "BMG-500", system: { weaponType: "sniperRifle", magazine: { max: 10 } } }, "4-5"],
  ["Shotgun (Bearcat = 3, Beast = 3)", { type: "weapon", name: "Bearcat", system: { weaponType: "shotgun", magazine: { max: 4 } } }, "3"],
  ["Baseball Bat (med melee = 2)", { type: "weapon", name: "Baseball Bat", system: { weaponType: "medMelee" } }, "2"],
  ["Chainsaw (heavy melee = 3)", { type: "weapon", name: "Chainsaw", system: { weaponType: "heavyMelee" } }, "3"],
  ["Light melee (Avenger = 0.5)", { type: "weapon", name: "Avenger", system: { weaponType: "lightMelee" } }, "0.5"],

  ["Light armor SP 11", { type: "armor", name: "Kevlar", system: { isBodyLocation: true, bodyLocation: { sp: 11 }, headLocation: { sp: 0 } } }, "~2.5"],
  ["Medium armor SP 12", { type: "armor", name: "Light Armorjack", system: { isBodyLocation: true, bodyLocation: { sp: 12 }, headLocation: { sp: 0 } } }, "~5"],
  ["Heavy armor SP 14", { type: "armor", name: "Heavy Armorjack", system: { isBodyLocation: true, bodyLocation: { sp: 14 }, headLocation: { sp: 0 } } }, "~8"],
  ["MetalGear SP 18", { type: "armor", name: "MetalGear", system: { isBodyLocation: true, bodyLocation: { sp: 18 }, headLocation: { sp: 0 } } }, "~12"],
  ["Bodyweight Suit SP 11", { type: "armor", name: "Bodyweight Suit", system: { isBodyLocation: true, bodyLocation: { sp: 11 } } }, "5 (mmuton)"],
  ["Helmet (head SP 11)", { type: "armor", name: "Light Helmet", system: { isHeadLocation: true, headLocation: { sp: 11 } } }, "~1.5"],
  ["Bullet Proof Shield", { type: "armor", name: "Bullet Proof Shield", system: { isShield: true, shieldHitPoints: { max: 10 } } }, "1"],

  ["Arrow variety", { type: "ammo", name: "Arrow (Basic)", system: { variety: "arrow", amount: 1 } }, "0.2 per 10 (mmuton)"],
  ["Med pistol ammo", { type: "ammo", name: "Medium Pistol Rounds", system: { variety: "medPistol", amount: 1 } }, "~0.1 per 10"],
  ["Rifle rounds", { type: "ammo", name: "Rifle Rounds", system: { variety: "rifle", amount: 1 } }, "~0.25 per 10"],
  ["Rocket", { type: "ammo", name: "Rocket", system: { variety: "rocket", amount: 1 } }, "1.2 (single)"],

  ["Medtech Bag", { type: "gear", name: "Medtech Bag", system: {} }, "~2"],
  ["Binoculars", { type: "gear", name: "Binoculars", system: {} }, "0.5 (mmuton)"],
  ["Flashlight", { type: "gear", name: "Flashlight", system: {} }, "0.3"],
  ["Carryall", { type: "gear", name: "Carryall", system: {} }, "1 (mmuton)"],

  ["Clothing item", { type: "clothing", name: "Asia Pop Bottoms", system: {} }, "0.2 (mmuton)"],

  ["Cyberware (light)", { type: "cyberware", name: "Amplified Hearing", system: { humanityLoss: { static: 0 } } }, "0.5 (mmuton)"],
  ["Cyberware (medium)", { type: "cyberware", name: "Biomonitor", system: { humanityLoss: { static: 3 } } }, "0.5 (mmuton)"],
  ["Cyberware (heavy)", { type: "cyberware", name: "Battleglove", system: { humanityLoss: { static: 12 } } }, "2 (mmuton)"],
];

console.log("item                                       estimate   mmuton");
console.log("-------------------------------------------------------------");
for (const [label, item, expected] of cases) {
  const w = estimateItemWeight(item);
  console.log(`${label.padEnd(42)} ${String(w).padStart(6)}   ${expected}`);
}
