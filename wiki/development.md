# Developing Magic Items

## Requirements

- The Node.js version pinned in `.nvmrc` and the npm version in the `packageManager` field of `package.json`.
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
| `src/lang/`              | Localization files with the `magicitems` root from the manifest.              |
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

## README guidelines

Write the [README](../README.md) for GMs and players. Keep installation, configuration, examples, compatibility, support and credits there. When updating the project or importing template changes, keep the source layout, internal implementation, build commands, checks and release instructions in this guide. Record release history in [CHANGELOG.md](../CHANGELOG.md).
