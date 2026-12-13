# FoundryVTT - Magic Items

![GitHub issues](https://img.shields.io/github/issues-raw/p4535992/foundryvtt-magic-items-dnd5e?style=for-the-badge)

![Latest Release Download Count](https://img.shields.io/github/downloads/p4535992/foundryvtt-magic-items-dnd5e/latest/module.zip?color=2b82fc&label=DOWNLOADS&style=for-the-badge)

[![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fmagicitems&colorB=006400&style=for-the-badge)](https://forge-vtt.com/bazaar#package=magicitems)

![Foundry Core Compatible Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-magic-items-dnd5e%2Fmain%2Fsrc%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=orange&style=for-the-badge)

![Latest Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-magic-items-dnd5e%2Fmain%2Fsrc%2Fmodule.json&label=Latest%20Release&prefix=v&query=$.version&colorB=red&style=for-the-badge)

[![Foundry Hub Endorsements](https://img.shields.io/endpoint?logoColor=white&url=https%3A%2F%2Fwww.foundryvtt-hub.com%2Fwp-json%2Fhubapi%2Fv1%2Fpackage%2Fmagicitems%2Fshield%2Fendorsements&style=for-the-badge)](https://www.foundryvtt-hub.com/package/magicitems/)

![GitHub all releases](https://img.shields.io/github/downloads/p4535992/foundryvtt-magic-items-dnd5e/total?style=for-the-badge)

[![Translation status](https://hosted.weblate.org/widget/magic-items/287x66-grey.png)](https://hosted.weblate.org/engage/magic-items/)

[![JavaScript](https://img.shields.io/badge/source-JavaScript-f7df1e)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Foundry VTT](https://img.shields.io/badge/Foundry_VTT-v14_target-orange)](https://foundryvtt.com/api/v14/)
[![Vite](https://img.shields.io/badge/build-Vite-646cff)](https://vite.dev/guide/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

### If you want to buy me a coffee [![alt-text](https://img.shields.io/badge/-Patreon-%23ff424d?style=for-the-badge)](https://www.patreon.com/p4535992)

This module for Foundry VTT adds the ability to create magical items with spells or feats that belong to the item itself, such as staffs or magic
wands, which will be automatically inherited from the character who owns the item. It runs on **dnd5e 6**, **Black Flag** and
**Pathfinder 2e**, and stores everything in the native documents of the running system.

---

An official continuation of [Magic Items](https://gitlab.com/riccisi/foundryvtt-magic-items/).

If you have an issue that requires quick contact, I've created a [Discord](https://discord.gg/58s7xnNC4j) community.

## Supported systems

The module describes each system with a small profile (`src/scripts/systems/`) and keeps one code path for the magic item
logic: a profile only declares which item types can carry the configuration, where the charges live, which sheet classes
receive the tab and which hooks fire when an entry is used.

| System         | Engine       | Entries                                                                                                     | Charges       | Sheet integration                                                                                        |
| -------------- | ------------ | ----------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------- |
| dnd5e 6.x      | `activities` | Native `cast` activities flagged as entries                                                                 | `system.uses` | ApplicationV2 part on `ItemSheet5e` and `ContainerSheet`, plus the Tidy 5e Sheets item tab               |
| Black Flag 3.x | `activities` | Native activities flagged as entries (same shape as dnd5e 6)                                                | `system.uses` | ApplicationV2 part on the Black Flag item sheets (`EquipmentSheet`, `ContainerSheet`, `FeatureSheet`, …) |
| Pathfinder 2e  | `pf2e`       | The spell embedded in `system.spell` of a consumable (scroll, wand, spell gem), other entries as references | `system.uses` | Tab inserted in the ApplicationV1 PF2e item sheet (navigation entry plus section in the sheet body)      |

`mgc` alignment, the actor spellbook filter and the embedded copies are dnd5e-only: Black Flag has no `mgc` property and
no spellbook context hook, and PF2e keeps the spell inside the item, so it needs no external reference to protect.

On Black Flag a Cast activity delegates to the cached spell and never spends the uses of the item it belongs to, so the
module spends the charges of a cast entry itself and runs the destruction check; the per-entry options dialog hides the
attack and save override and the consumption scaling, because Black Flag stores numeric modifiers and scales by amount.

Each system has its own operator guide, with the stored fields, the differences and dedicated screenshots:
[dnd5e](wiki/systems/dnd5e.md), [Black Flag](wiki/systems/black-flag.md) and [Pathfinder 2e](wiki/systems/pf2e.md).
The [feature matrix](wiki/systems/README.md) summarizes which control exists on which system.

## What it adds to the dnd5e system

dnd5e 6 can already cast spells and use feats from an item: a `cast` activity with an `itemUses` consumption
target and the `mgc` property are enough. What the system does not provide is a place to build and review that
setup. The module adds that authoring layer and stores every value in the native documents, so nothing is
duplicated in a parallel format:

| Base dnd5e 6                                                                                                                  | With Magic Items                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Every spell needs a hand-made `cast` activity with `spell.uuid`, `spell.spellbook` and its own `itemUses` consumption target. | Drag the spell from any compendium into the Magic Item tab: the activity, its consumption and the `mgc` property are created for you.      |
| Feats are separate items; reusing one on an item means cloning its activities by hand.                                        | Drop the feat: its activities are copied onto the item with the charge cost, and the original feat is left untouched.                      |
| Charges are edited in the Details tab, away from the activities that spend them.                                              | Max charges, recovery period/type/formula and the remaining charges with `+`/`-` sit next to the entry list.                               |
| Reading the charge cost of an entry means opening each activity sheet.                                                        | The entry list shows the cost of every spell, feat and table, and edits it inline.                                                         |
| `uses.autoDestroy` destroys the item on the last use, without any check or message.                                           | Three destruction modes (always, `1` on a d20, custom DC), a custom chat flavor and a chat announcement, still quantity-aware.             |
| Roll tables are standalone documents; nothing links them to an item or to its charges.                                        | Table entries with three usage modes (as spell, as feat, at use): the module draws the table, uses the drawn items and spends the charges. |
| The `spellbook` flag lives inside the cast activity sheet.                                                                    | One click on the entry decides whether the spell is listed in the actor "Additional Spells" section.                                       |
| `activity.visibility` can hide an activity, but there is no "requires equipped" requirement.                                  | Per-entry visibility: equipped, identified, attuned and magical, all applied to the actor spellbook.                                       |
| A single activity can be limited only through the `uses` block of its own sheet.                                              | Each entry can carry its own limited uses (e.g. `1` per day) next to the shared item charges.                                              |
| Attack and save overrides live in the cast activity sheet, as raw formulas.                                                   | The entry options dialog sets the spellcasting ability, the attack bonus, the save DC and the override flag.                               |
| Consuming extra resources to upcast is a checkbox buried in the activity consumption.                                         | One select marks the entry as scaling with the cast level, next to its charge cost.                                                        |
| A `spell.uuid` breaks as soon as the compendium it points at is missing.                                                      | Any entry can embed a copy of its document in the item, so the item travels without the compendium it was built from.                      |
| No ready-made content.                                                                                                        | Three compendiums (28 items, 6 feats, 2 roll tables) already wired this way.                                                               |

Beyond the tab:

- The same tab is injected into `ItemSheet5e` and `ContainerSheet` as a native sheet part, and registered on
  Tidy 5e Sheets item sheets through its API, from a single shared context.
- The `mgc` property is kept in sync with the magic item flag, so dnd5e's own `magicAvailable` check keeps the
  entries usable and listed.
- Destruction is triggered by the native `dnd5e.postUseActivity` hook, so it also fires when an activity is used
  from the Activities tab or from a macro.
- `ModuleApi` exposes `getStatus()`, `open()` and `openSettings()` to other modules, plus `item()`, `actor()`
  and `items()` to drive every entry operation from JavaScript; the only settings left are
  "Hide Settings Tab From Players" and debug logging.

## Translation

You can publicly help with the translation of this module on [Weblate](https://hosted.weblate.org/engage/magic-items/).

## Installation

You can download the module from [Foundry package listing](https://foundryvtt.com/packages/magicitems).

It's always easiest to install modules from the in game add-on browser.

To install this module manually:

1.  Inside the Foundry "Configuration and Setup" screen, click "Add-on Modules"
2.  Click "Install Module"
3.  In the "Manifest URL" field, paste the following url:
    `https://github.com/p4535992/foundryvtt-magic-items-dnd5e/releases/latest/download/module.json`
4.  Click 'Install' and wait for installation to complete
5.  Don't forget to enable the module in game using the "Manage Module" button

## Usage Instructions

1. Once activated, a new tab named 'Magic Item' will be available on the item sheets of the running system: on dnd5e for
   'weapon', 'equipment', 'consumable', 'tool', 'backpack' and 'feat', on Black Flag for its own item types, and on PF2e
   for weapons, armor, consumables, equipment and the other physical types.
2. In this tab, you can drag spells from a compendium and configure its consumption which will be subtracted from the total number of charges each time the spell is used.
3. It is also possible to configure the max number of charges, if they can be can be recharged and when, and if the item will be destroyed when the charges reach 0.

On dnd5e and Black Flag every dropped spell becomes a native `cast` activity, so the item can also be used from the
Activities tab of the sheet, and the charges are the native item uses (`system.uses`) recharged by the system recovery
cycle. On PF2e the spell is embedded in the consumable (`system.spell`) and the charges are `system.uses`, exactly like a
native scroll or wand.

<div align="center">

![example0](/wiki/example0.png?raw=true)

</div>

Using combinations of these parameters is possible to create, for example:

- A legendary staff equipped with great thaumaturgical spells

<div align="center">

![example1](/wiki/example1.png?raw=true)

</div>

- A globe with a perennial light spell.

<div align="center">

![example2](/wiki/example2.png?raw=true)

</div>

- A scroll with a powerful necromantic spell that dissolves once pronounced.

<div align="center">

![example3](/wiki/example3.png?raw=true)

</div>

In addition to spells, it is also possible to assign feats to the items, or combinations of both:

<div align="center">

![example5](/wiki/example5.png?raw=true)

</div>

When a character owns one or more magic items, the spells they provide are listed in the actor sheet
spellbook inside an "Additional Spells" section, grouped by item and together with the remaining charges:

<div align="center">

![example4](/wiki/example4.png?raw=true)

</div>

Feats assigned to an item keep their own mechanics as native activities, so they are used from the
Activities tab of the item sheet, where the charge cost of each activity is shown:

<div align="center">

![example6](/wiki/example6.png?raw=true)

</div>

From here you can cast spells or use the item activities and monitor the consumption/recharges.

### Entry controls

Every row of the list reports where its document lives, so a broken reference is visible before the item is
used:

| Icon              | Meaning                                                                    |
| ----------------- | -------------------------------------------------------------------------- |
| Book (green)      | The entry points at a compendium document.                                 |
| Globe (orange)    | The entry points at a world document.                                      |
| Box (red)         | The entry is a feat clone, so it has no external reference to follow.      |
| Scissors (purple) | The entry is detached: it uses the copy stored in the item.                |
| Link slash (grey) | The original document cannot be found; the copy stored in the entry stays. |
| Archive badge     | The entry stores its own copy of the referenced document.                  |

- Every entry stores a copy of its document when it is created and when it is re-linked, so the item travels
  without the compendium it was built from: when it is imported into a world where the original document is
  missing, the module recreates the copy in the `Magic Items: Embedded` folder and repoints the entry. The
  archive badge marks the rows that hold a copy. The linked document stays the one used when the entry is
  cast or rolled; the copy is the fallback the module materializes when the original cannot be found.
- The **scissors** button on a row cuts the link on purpose: the copy is written to the `Magic Items: Embedded`
  folder and the entry points at it, so the copy becomes the document the entry uses. The row then reports the
  detached state. Dropping another document on the row re-links it and clears the detached state.
- The **rotate** button in the legend refreshes the copy of every entry from its original document, in the
  world or in the compendium. The run is reported in a notification; the entries whose original is gone keep
  their copy and report the missing state, and the detached entries are left alone.
- The **download** button appears only on a row that has no copy yet, which is the case of the items built with
  an older version, and stores the copy of the referenced spell or table inside the item.
- The **scissors** button in the legend detaches every entry at once, and the **trash** button removes them all
  after a confirmation.
- Dropping a spell or a table **on an existing row** re-links that entry instead of adding a second one: a grey
  (missing) reference is repaired by dropping the replacement document on it, and the copy is rewritten from the
  new document.
- When a spell or a table used by a magic item is deleted from the world or from a compendium, the module stores a
  copy of it in the item, so the item keeps its content instead of only a dangling reference. The row then reports
  the missing state, because the original is gone, and the copy is used when the item is imported elsewhere. The
  `Keep a copy of deleted references` setting turns this off.
- The **Is a Magic Item?** checkbox at the top of the tab switches the module off for that item: the tab hides
  its charges and entries, and the item goes back to the plain dnd5e behaviour (native activities, native uses,
  no destruction check, no spellbook filtering, no reference snapshots).
- The **sliders** button opens the entry options: per-entry limited uses and recovery, the visibility
  requirements (equipped, identified, attuned, magical), the attack and save override of a cast entry and its
  consumption scaling. Attunement, identification and magic are native `activity.visibility` fields enforced by
  dnd5e; the equipped requirement is applied by the module to the actor spellbook.

<div align="center">

![example7](/wiki/example7.png?raw=true)

</div>

## Settings

The module keeps only the settings that still change its behaviour:

| Setting                           | Scope  | Purpose                                                               |
| --------------------------------- | ------ | --------------------------------------------------------------------- |
| Keep a copy of deleted references | World  | Embed a copy of a spell or table deleted while an item still uses it. |
| Hide Settings Tab From Players    | World  | Hide the Magic Item tab from players.                                 |
| Debug                             | Client | Write module diagnostics to the browser console.                      |

Charges, recovery, destruction and the entry list are configured per item in the Magic Item tab.

## API

All information about the API and the sheet integration can be found in [API](./wiki/api.md).

## Compatibility

The module targets Foundry VTT 14 and the following game systems:

| **System**                                                   | **Compatibility** | **Additional information**                                                                                                                                                                                                            |
| ------------------------------------------------------------ | :---------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [dnd5e](https://foundryvtt.com/packages/dnd5e) 6.x           |        ✔️         | Verified with dnd5e 6.1.2. Native item and actor sheets plus Tidy 5e Sheets.                                                                                                                                                          |
| [Black Flag](https://foundryvtt.com/packages/black-flag) 3.x |        ✔️         | Verified with Black Flag 3.0.079 on Foundry 14.371. Same activity engine as dnd5e 6, so the tab behaves the same; the module spends the charges of a cast entry, and the attack/save override and the consumption scaling are hidden. |
| [Pathfinder 2e](https://foundryvtt.com/packages/pf2e) 8.x    |        ✔️         | Verified with PF2e 8.7.2 on Foundry 14.371. Entries map onto the native embedded spell of a consumable and onto `system.uses`.                                                                                                        |

Sheet families:

| **Sheet**                                                                              | **Compatibility** | **Additional information**                                                                            |
| -------------------------------------------------------------------------------------- | :---------------: | ----------------------------------------------------------------------------------------------------- |
| Native dnd5e 6 item and actor sheets (`ItemSheet5e`, `ContainerSheet`, `ActorSheet5e`) |        ✔️         | The Magic Item tab is injected as an ApplicationV2 sheet part.                                        |
| [Tidy 5e Sheets](https://github.com/kgar/foundry-vtt-tidy-5e-sheets/)                  |        ✔️         | Item tab registered through `registerItemTab` and `models.HandlebarsTab`; verified with Tidy 15.2.0.  |
| Native Black Flag item sheets                                                          |        ✔️         | ApplicationV2 part registered on the Black Flag item sheet classes.                                   |
| Native PF2e item sheet                                                                 |        ✔️         | ApplicationV1 sheet without parts: the tab adds its navigation entry and its section on every render. |

On dnd5e 6 and Black Flag the sheets open in play mode, so the configuration controls follow the sheet mode: switch the
sheet to edit mode (the mode toggle in the window header) to change the flags, while the use and charge buttons stay
active thanks to the `always-interactive` class those systems honour.

Other sheet modules are not supported: third-party rewrites of the dnd5e sheets (for example the Compact
DnDBeyond-like sheet) are out of scope.

## Data model

On dnd5e and Black Flag, magic item entries are native activities, not module-specific flag arrays:

| Data                                | Location                                                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Spell entry                         | `system.activities.<id>` of type `cast`, carrying `spell.uuid`, `spell.spellbook` and `consumption.targets[0].type = "itemUses"`.      |
| Feat entry                          | The feat's own activities cloned onto the item with the same `itemUses` consumption.                                                   |
| Roll table entry                    | `flags.magicitems.tables`, an array of `{uuid, name, img, usage, cost}`.                                                               |
| Charges                             | `system.uses.max`, `system.uses.spent` and `system.uses.recovery`.                                                                     |
| Per-entry limits                    | `system.activities.<id>.uses` (native activity uses, independent from the item charges).                                               |
| Visibility                          | `system.activities.<id>.visibility.requireAttunement`, `requireIdentification`, `requireMagic` and `flags.magicitems.requireEquipped`. |
| Attack and save override            | `system.activities.<id>.spell.ability` and `spell.challenge.{attack, save, override}`.                                                 |
| Consumption scaling                 | `system.activities.<id>.consumption.targets[0].scaling.{mode, formula}` (`mode: "level"` scales with the cast level).                  |
| Embedded copy                       | `flags.magicitems.embedded.{type, uuid, source}` on the activity, or an `embedded` object on the table row.                            |
| Detached entry                      | `flags.magicitems.detached` on the activity, or `detached` on the table row, plus `sourceUuid` on the row for the original UUID.       |
| Activation, sorting and destruction | `flags.magicitems.enabled`, `sorting`, `destroy`, `destroyCheck`, `destroyDC`, `destroyFlavorText`.                                    |

Entries created through the tab carry `flags.magicitems.entry` and `flags.magicitems.sourceUuid`, which is how the tab
lists them without touching activities created by hand in the native Activities tab.

The bundled compendiums (`Magic Items`, `Magic Items: Item Feats`, `Magic Items: Item Tables`) use the same layout, so
an imported item already exposes its entries as activities and its charges as native uses.

Pathfinder 2e has no activities, so the same tab writes the native consumable data instead:

| Data             | Location                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Embedded spell   | `system.spell` of a `consumable` with `category` `scroll`, `wand` or `spell-gem`, plus `flags.magicitems.nativeSpell` (source UUID). |
| Other entries    | `flags.magicitems.entries`, an array of `{uuid, name, img, kind, level, cost}`.                                                      |
| Roll table entry | `flags.magicitems.tables`, an array of `{uuid, name, img, usage, cost}`.                                                             |
| Charges          | `system.uses.max` and `system.uses.value`.                                                                                           |

Recovery profiles, per-entry uses, visibility, scaling and embedded copies have no PF2e equivalent, so the tab hides
those controls and the item keeps its native behaviour.

# Development

## Requirements

- Node.js `>=24.14.1 <25` and npm `11.9.0`, as declared in `package.json`.
- A local Foundry VTT installation for `npm run link`, `npm run hot` and `npm run foundry`.

## Install dependencies

```bash
npm install
```

`npm install` also installs the repository Git hooks from `.githooks`, so staged files are formatted before each commit.

## Project layout

| Path                     | Purpose                                                                       |
| ------------------------ | ----------------------------------------------------------------------------- |
| `src/module.js`          | Runtime entry point loaded by Foundry.                                        |
| `src/module.json`        | Module manifest; its `id` and `version` drive the build and the package name. |
| `src/scripts/`           | Flat JavaScript sources, hooks, applications, socket and domain model.        |
| `src/lang/`              | Localization files; the build replaces the `__MODULE_ID__` root namespace.    |
| `src/templates/`         | Handlebars templates copied into the distribution.                            |
| `src/styles/module.scss` | Single stylesheet entry compiled to `styles/module.css`.                      |
| `src/assets/`            | Icons and the bundled Babele compendium translations.                         |
| `packs-src/`             | Unpacked compendium sources compiled into `packs/`.                           |
| `build/`                 | Build, pack, release, link and validation tooling.                            |
| `tests/`                 | Node test suite executed with `node --test`.                                  |
| `wiki/`                  | Developer documentation shipped inside the release archive.                   |
| `wiki/systems/`          | Operator guides per game system, with the screenshots of each sheet.          |

## Local Foundry configuration

Copy `foundryconfig.example.json` to `foundryconfig.json` and set `dataPath` and the version entry that matches your
installation. The file is ignored by Git.

## npm scripts

| Script                    | Purpose                                                                      |
| ------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`             | Build the module into `dist/magicitems` for local testing.                   |
| `npm run watch`           | Rebuild on change; reload Foundry to pick up the new bundle.                 |
| `npm run hot`             | Serve `src` through Vite against a previously linked build.                  |
| `npm run build`           | Production build of the installable module.                                  |
| `npm run stage`           | Build a release candidate with the development lock file kept.               |
| `npm run link`            | Link `dist/magicitems` into the configured Foundry `Data/modules` directory. |
| `npm run foundry`         | Launch the locally configured Foundry installation.                          |
| `npm run pack`            | Compile `packs-src` into the declared compendium packs.                      |
| `npm run unpack`          | Extract the compiled packs back into `packs-src`.                            |
| `npm run lint`            | Run ESLint and the JSON/manifest source contract.                            |
| `npm run lint:fix`        | Apply the ESLint autofixes.                                                  |
| `npm run format`          | Format the repository with Prettier.                                         |
| `npm run test`            | Run the Node test suite.                                                     |
| `npm run types:check`     | Generate declarations and validate the public types.                         |
| `npm run docs`            | Generate the TypeDoc reference in `.generated/reference`.                    |
| `npm run check`           | Run the complete quality gate described below.                               |
| `npm run release:prepare` | Produce the release archive and checksums.                                   |
| `npm run verify:package`  | Verify a prepared release archive.                                           |

## Quality gate

```bash
npm run check
```

The gate runs ESLint, the JSON and manifest source contract, Prettier, the TypeScript declaration checks, TypeDoc, the
Node test suite, the production build and the distribution check.

## Known deviations from the template baseline

- The runtime keeps its historical `magicitems` translation namespace, `flags.magicitems` document paths and
  `.magicitems` CSS class names, so renaming the package does not rewrite that historical content.
- `src/templates/magic-item-tab.hbs` is excluded from Prettier because it uses Handlebars mustache attributes that the
  configured HTML-based parser cannot read.
- TypeDoc reports missing documentation as warnings instead of errors while the runtime is documented
  incrementally.
- Source files under `src/` follow the template's lowercase-with-hyphens rule; the language files keep Foundry locale
  identifiers such as `pt-BR.json` and `zh_SIMPLIFIED.json` because `src/module.json` and the Foundry language picker
  reference them by locale code.

## [Changelog](./CHANGELOG.md)

## Issues

Any issues, bugs, or feature requests are always welcome to be reported directly to the [Issue Tracker](https://github.com/p4535992/foundryvtt-magic-items-dnd5e/issues).

## License

This package is under an [MIT license](LICENSE) and the [Foundry Virtual Tabletop Limited License Agreement for module development](https://foundryvtt.com/article/license/).

## Credit

This is a maintained version of Magic Items module, originally created by Simone.

[Magic Items](https://gitlab.com/riccisi/foundryvtt-magic-items) is a module for Foundry VTT by Simone and is licensed under a [Creative Commons Attribution 4.0 International License](http://creativecommons.org/licenses/by/4.0/).

This repository rewrites the module for Foundry VTT 14 and dnd5e 6 starting from [PwQt/magic-items-2](https://github.com/PwQt/magic-items-2).
