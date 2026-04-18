# CPR Auto Weights

Automatically estimates and applies per-item weights for Cyberpunk Red, wiring directly into the flag read by [mmuton's Cyberpunk Red Weight System](https://foundryvtt.com/packages/mmutons-cyberpunk-red-weight-system). Weights are derived from each item's type and CPR system attributes — weapon type, ROF, magazine size, armor SP, ammo variety, humanity loss — so both core CPR items and custom/homebrew ones get a reasonable estimate.

The GM can still enter any weight manually; this module never overwrites a manual value unless you opt in.

## How it works

- On item **create** (`preCreateItem`), a weight is estimated and written to `flags.mmutons-cyberpunk-red-weight-system.weight = { value: <kg> }` — the exact shape mmuton's module reads in `getItemWeight`.
- On item **update** (`preUpdateItem`), the weight is re-estimated only for items this module originally stamped (tracked via `flags.cpr-auto-weights.autoWeight`). Items with manual weights are left alone unless "Overwrite manual weights" is enabled.
- On first **ready** after install, a one-time migration stamps weights on any item in the world directory or on any actor that doesn't have one yet.
- mmuton's module scales by `system.amount` itself, so weights written here are always per single unit.

## What gets estimated

| Type | Based on |
|------|----------|
| weapon | `system.weaponType`, `system.magazine.max`, `system.rof`, `system.concealable`, `system.quality` |
| armor | `system.isShield` / `isHeadLocation`, `system.bodyLocation.sp`, `system.headLocation.sp`, `system.shieldHitPoints.max`, name heuristics for bodyweight suits |
| ammo | `system.variety` |
| gear | name-based heuristics (medtech bag, tool kit, rope, battery, flashlight, …) with a sensible default |
| clothing | flat 0.2 kg |
| cyberware | `system.humanityLoss.static` as a bulk proxy |
| itemUpgrade / drug / cyberdeck | sensible flat defaults |

Table values are calibrated against mmuton's `default-weights.json` so estimates line up with his hand-written weights.

## Settings

- **Enable Auto Weights** — master switch.
- **Overwrite manual weights** — when on, recalculates even items with a manually set or compendium-provided weight.

## Macro API

```js
const api = game.modules.get("cpr-auto-weights").api;

api.estimateItemWeight(item);      // number (kg)
api.recalculate(item);             // single item
api.recalculate(actor);            // all items on one actor
api.recalculateAll();              // world directory + every actor
api.recalculateAll({ force: true }); // also overwrite manual weights
```

## Dependencies

- System: `cyberpunk-red-core` (≥ 0.89.1)
- Required module: `mmutons-cyberpunk-red-weight-system`

## Installation

### Foundry Module Browser
Search for "CPR Auto Weights" in the Foundry VTT module browser.

### Manual
1. Settings → Add-on Modules → Install Module
2. Paste manifest URL: `https://github.com/VebjornNyvoll/cpr-auto-weights/releases/latest/download/module.json`
3. Click Install

### Local Development
Clone this repo (or symlink it) into your Foundry `Data/modules/` directory, restart Foundry, enable in your world.

## Release

1. Bump `version` in `module.json`
2. Commit, push
3. Create a GitHub Release with a matching tag (e.g. `v1.0.0`)
4. The `release.yml` workflow builds `module.zip` and attaches it

## License

MIT — see [LICENSE](LICENSE).
