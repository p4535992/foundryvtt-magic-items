# Module no longer in active development. Should you want to continue development, feel free to contact me via GitHub or Discord.

# FoundryVTT - Magic Items

![](https://img.shields.io/endpoint?url=https%3A%2F%2Ffoundryshields.com%2Fversion%3Fstyle%3Dflat%26url%3Dhttps%3A%2F%2Fgithub.com%2FPwQt%2Fmagic-items-2%2Freleases%2Flatest%2Fdownload%2Fmodule.json)
![](https://img.shields.io/endpoint?url=https%3A%2F%2Ffoundryshields.com%2Fsystem%3FnameType%3Dfoundry%26showVersion%3D1%26style%3Dflat%26url%3Dhttps%3A%2F%2Fgithub.com%2FPwQt%2Fmagic-items-2%2Freleases%2Flatest%2Fdownload%2Fmodule.json)
![](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fmagicitems&colorB=blueviolet)

![GitHub Release](https://img.shields.io/github/v/release/pwqt/magic-items-2)
![GitHub Downloads (specific asset, latest release)](https://img.shields.io/github/downloads/pwqt/magic-items-2/latest/module.zip)
![GitHub Downloads (all assets, all releases)](https://img.shields.io/github/downloads/pwqt/magic-items-2/total)

This module for Foundry VTT and specific for the **DnD5e system**, adds the ability to create magical items with spells or feats that belong to the item itself, such as staffs or
magic wands, which will be automatically inherited from the character who owns the item.

---

An official continuation of [Magic Items](https://gitlab.com/riccisi/foundryvtt-magic-items/).

If you have an issue that requires quick contact, I've created a [Discord](https://discord.gg/58s7xnNC4j) community.

---

If you wish to buy me a coffee, follow this link:

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/J3J6UHCX0)

## D&D 4 Upgrade

Last working version for D&D 4.x is [5.0.0-beta.2](https://github.com/PwQt/magic-items-2/releases/tag/5.0.0-beta.2)

## Translation

You can now publicly help with translation on Weblate.

<a href="https://hosted.weblate.org/engage/magic-items/">
<img src="https://hosted.weblate.org/widget/magic-items/287x66-grey.png" alt="Translation status" />
</a>

## Installation

You can download the module from [Foundry package listing](https://foundryvtt.com/packages/magicitems).

It's always easiest to install modules from the in game add-on browser.

To install this module manually:

1.  Inside the Foundry "Configuration and Setup" screen, click "Add-on Modules"
2.  Click "Install Module"
3.  In the "Manifest URL" field, paste the following url:
    `https://github.com/PwQt/magic-items-2/releases/latest/download/module.json`
4.  Click 'Install' and wait for installation to complete
5.  Don't forget to enable the module in game using the "Manage Module" button

## Usage Instructions

1. Once activated, a new tab named 'Magic Item' will be available for each items of type 'weapon', 'equipment' or 'consumable'.
2. In this tab, you can drag spells from a compendium and configure its consumption which will be subtracted from the total number of charges each time the spell is used.
3. It is also possible to configure the max number of charges, if they can be can be recharged and when, and if the item will be destroyed when the charges reach 0.

Every dropped spell becomes a native `cast` activity, so the item can also be used from the Activities tab of the sheet,
and the charges are the native item uses (`system.uses`) recharged by the core dnd5e recovery cycle.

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

When a character is equipped with one or more magical objects, within his sheet in the spellbook/features section,
a set of inherited spells/feats divided by item will be displayed after his owned items:

<div align="center">

![example4](/wiki/example4.png?raw=true)

</div>

<div align="center">

![example6](/wiki/example6.png?raw=true)

</div>

From here you can cast spells or use feats provided by the items and monitor the consumption/recharges.

## Settings

The module keeps only the settings that still change its behaviour:

| Setting                        | Scope  | Purpose                                          |
| ------------------------------ | ------ | ------------------------------------------------ |
| Hide Settings Tab From Players | World  | Hide the Magic Item tab from players.            |
| Debug                          | Client | Write module diagnostics to the browser console. |

Charges, recovery, destruction and the entry list are configured per item in the Magic Item tab.

## Api

All informations about the api and the sheet integration can be found here [API](./wiki/api.md)

## Compatibility

The module targets Foundry VTT 14 and dnd5e 6.x and supports two sheet families only:

| **Sheet**                                                                              | **Compatibility** | **Additional information**                                                                           |
| -------------------------------------------------------------------------------------- | :---------------: | ---------------------------------------------------------------------------------------------------- |
| Native dnd5e 6 item and actor sheets (`ItemSheet5e`, `ContainerSheet`, `ActorSheet5e`) |        ✔️         | The Magic Item tab is injected as an ApplicationV2 sheet part.                                       |
| [Tidy 5e Sheets](https://github.com/kgar/foundry-vtt-tidy-5e-sheets/)                  |        ✔️         | Item tab registered through `registerItemTab` and `models.HandlebarsTab`; verified with Tidy 15.2.0. |

Other sheet modules are not supported: legacy dnd5e sheets and third-party rewrites (for example the
Compact DnDBeyond-like sheet) are out of scope for the dnd5e 6 rebuild.

## Data model

Magic item entries are native dnd5e activities, not module-specific flag arrays:

| Data                                | Location                                                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Spell entry                         | `system.activities.<id>` of type `cast`, carrying `spell.uuid`, `spell.spellbook` and `consumption.targets[0].type = "itemUses"`. |
| Feat entry                          | The feat's own activities cloned onto the item with the same `itemUses` consumption.                                              |
| Roll table entry                    | `flags.magicitems.tables`, an array of `{uuid, name, img, usage, cost}`.                                                          |
| Charges                             | `system.uses.max`, `system.uses.spent` and `system.uses.recovery`.                                                                |
| Activation, sorting and destruction | `flags.magicitems.enabled`, `equipped`, `attuned`, `sorting`, `destroy`, `destroyCheck`, `destroyDC`, `destroyFlavorText`.        |

Entries created through the tab carry `flags.magicitems.entry` and `flags.magicitems.sourceUuid`, which is how the tab
lists them without touching activities created by hand in the native Activities tab.

The bundled compendiums (`Magic Items`, `Magic Items: Item Feats`, `Magic Items: Item Tables`) use the same layout, so
an imported item already exposes its entries as activities and its charges as native uses.

### Upgrading from 4.x

The rebuild does not migrate the previous flag payload: spells and feats are read from the item activities, and roll
tables only from the array form of `flags.magicitems.tables`. Items configured for dnd5e 3/4 must be re-configured in
the Magic Item tab.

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
  `.magicitems` CSS class names, so renaming the package does not rewrite that legacy content.
- `src/templates/magic-item-tab.hbs` is excluded from Prettier because it uses Handlebars mustache attributes that the
  configured HTML-based parser cannot read.
- TypeDoc reports missing documentation as warnings instead of errors while the runtime is documented
  incrementally.
- Source files under `src/` follow the template's lowercase-with-hyphens rule; the language files keep Foundry locale
  identifiers such as `pt-BR.json` and `zh_SIMPLIFIED.json` because `src/module.json` and the Foundry language picker
  reference them by locale code.

## [Changelog](./CHANGELOG.md)

## Issues

Any issues, bugs, or feature requests are always welcome to be reported directly to the [Issue Tracker](https://github.com/PwQt/magic-items-2/issues).

## License

This package is under an [MIT license](LICENSE) and the [Foundry Virtual Tabletop Limited License Agreement for module development](https://foundryvtt.com/article/license/).

## Credit

This is a maintained version of Magic Items module, originally created by Simone.

[Magic Items](https://gitlab.com/riccisi/foundryvtt-magic-items) is a module for Foundry VTT by Simone and is licensed under a [Creative Commons Attribution 4.0 International License](http://creativecommons.org/licenses/by/4.0/).
