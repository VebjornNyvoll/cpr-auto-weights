# CPR Auto Weights

Automatically estimates and applies item weights for Cyberpunk Red, integrating with [mmuton's Cyberpunk Red Weight System](https://foundryvtt.com/packages/mmutons-cyberpunk-red-weight-system). Weights are derived from item attributes (type, damage, tags, ROF, magazine capacity, SP, etc.) so both core CPR items and custom/homebrew items get reasonable estimates. GMs can override any estimated value and the module will preserve the override.

## How it works

- On item creation, the module inspects the item's type and system data and writes an estimated weight (kg) to the field used by the weight-system module (configurable).
- On item update, if a weight-relevant attribute changes, the estimate is recalculated — but only for items the module originally estimated. Items with manual GM weights are left alone unless "Overwrite manual weights" is enabled.
- A manual recalculation API is exposed for macros:

  ```js
  game.modules.get("cpr-auto-weights").api.recalculate(actor);     // all items on an actor
  game.modules.get("cpr-auto-weights").api.recalculate(item);      // single item
  game.modules.get("cpr-auto-weights").api.estimateItemWeight(item); // returns the estimated kg
  ```

## Settings

- **Enable Auto Weights** — master switch.
- **Weight field path** — dot-path where the weight is written. Defaults to `flags.mmutons-cyberpunk-red-weight-system.weight` and also mirrors to `system.weight`.
- **Overwrite manual weights** — when enabled, recalculates even items with manually set weights.

## Dependencies

- System: `cyberpunk-red-core` (>= 0.89.1)
- Required module: `mmutons-cyberpunk-red-weight-system`

## Installation

### Foundry Module Browser
Search for "CPR Auto Weights" in the Foundry VTT module browser.

### Manual Installation
1. In Foundry VTT, go to Settings > Add-on Modules > Install Module
2. Paste this manifest URL: `https://github.com/VebjornNyvoll/cpr-auto-weights/releases/latest/download/module.json`
3. Click Install

## Development

1. Clone this repo into your Foundry `Data/modules/` directory
2. Restart Foundry and enable the module in your world

## Release

1. Update `version` in `module.json`
2. Commit and push
3. Create a GitHub Release with a tag matching the version (e.g., `v1.0.0`)
4. The GitHub Actions workflow will build and attach the module zip
