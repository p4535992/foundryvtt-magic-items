## [Unreleased]

## [14.0.1] - 2026-12-19

### Added

- System profile seam (`src/scripts/systems/`): `dnd5e`, `black-flag` and `pf2e` profiles declare the supported item types, the options of the tab, the sheet classes, the hooks and the spell-level reader, so the magic item logic keeps one code path and branches only on the profile `engine`.
- `createMagicItem()` factory: dnd5e and Black Flag share `MagicItem` (same activity engine), PF2e gets `Pf2eMagicItem`, which maps the entries on the native consumable data (`system.spell` for scrolls, wands and spell gems, `system.uses` for the charges) and stores the remaining references in `flags.magicitems`.
- Black Flag support: the tab is registered as an ApplicationV2 part on the Black Flag item sheets, the part context comes from a one-time wrap of `BaseItemSheet.prototype._preparePartContext` (Black Flag has no part-context hook) and the destruction check runs on `blackFlag.postActivateActivity`.
- PF2e support: `Pf2eMagicItemTab` adds the same template as a tab of the ApplicationV1 PF2e item sheet (navigation entry plus section in the sheet body), and the template hides the recovery and detach controls the system cannot honour.
- `SheetSave` localization key for the entry options dialog.
- Per-system operator guides under `wiki/systems/` (`dnd5e.md`, `black-flag.md`, `pf2e.md` and the feature matrix in `README.md`), with the screenshots captured by the module lab on a real Foundry installation.

### Changed

- `module.json` declares `black-flag` and `pf2e` next to `dnd5e` in `relationships.systems`, so the module can be enabled on the three systems.
- The runtime hooks follow the profile: Tidy 5e Sheets and the `mgc` alignment are registered only on dnd5e, and the embedded-copy hooks only on the activity engine.
- The API, the actor wrapper and the tab resolve their configuration object through `createMagicItem()`, so `ModuleApi#item()`, `actor()` and `items()` work on every supported system.
- The `SheetEnabledHint` and `SheetDisabledNotice` strings no longer name dnd5e, because the tab is also offered on Black Flag and PF2e.

### Fixed

- Package only runtime files from `src/` and compiled packs. Keep the wiki, tests and repository documents out of the module ZIP.

- Using a stored PF2e entry that points to a compendium document no longer throws: PF2e refuses to build a chat card for an item no actor owns, so the entry posts its description with the owning actor as speaker.
- Magic item entries now work on Black Flag: the system names the "spend one use of this item" consumption target `item` (dnd5e calls it `itemUses`), keeps the Cast data model in `system.spell` with `circle` and numeric `challenge` values, and has no `Item#createActivity`, `Item#updateActivity`, `Item#deleteActivity` or `Activity#use`, so creation, updates, deletion, activation and the destruction hook now go through the system profile.
- Black Flag never spends the uses of the item a Cast activity belongs to, so `MagicItem#use()` spends the charges of a cast entry itself and runs the destruction check; the per-entry options dialog hides the attack and save override and the consumption scaling, which Black Flag stores as numeric modifiers and by amount.
- The Magic Item tab was rendered but inert on Black Flag: its controls were wired on `renderItemSheet`, the ApplicationV1 hook, while Black Flag sheets are ApplicationV2 and fire `renderBaseItemSheet`, so no listener was attached and the charge buttons, the use button and the entry actions did nothing.
- Using a roll table entry on Black Flag drew the table and then threw before spending the charges, because the drawn item was used through `Item#use()`, which Black Flag does not have; the item now posts its own card and the cost is spent.
- `MagicItem#embedEntry()` read the linked spell from `activity.spell`, which exists only on dnd5e, so the download button of a Black Flag entry did nothing and the embedded copy could never be materialized; it now reads the spell through the same tolerant reader as the rest of the domain.

## [14.0.0] - 2026-12-12

### Added

- Magic Item tab on the native dnd5e 6 item sheet (`ItemSheet5e` part and tab, `ContainerSheet` support) and on Tidy 5e Sheets through `api.models.HandlebarsTab`; both paths share `MagicItemTab.buildContext()` and were verified with Tidy 5e Sheets 15.2.0 on Foundry 14.371 and dnd5e 6.1.2.
- Entries are native item activities (`flags.magicitems.entry` and `flags.magicitems.sourceUuid`) and charges are the native item uses, so casting, recovery and destruction run through dnd5e.
- `ModuleApi` with `whenReady`, `ready`, `status`, `error`, `getStatus()`, `open()` and `openSettings()`, plus the native Foundry 14 query service with explicit authorization and `QUERY_USER` checks.
- Rebuilt `Magic Items`, `Magic Items: Item Feats` and `Magic Items: Item Tables` compendiums carrying activities, uses and document links.
- Per-entry options dialog: limited uses and recovery of the single activity (`activity.uses`), visibility requirements, attack and save override (`spell.challenge`), and consumption scaling with the cast level (`consumption.scaling.mode = "level"`).
- Entry link indicator: book for a compendium document, globe for a world document, link slash when the reference is missing, box for a feat clone, plus an archive badge on the rows that store their own copy.
- Embedded references: every entry stores a snapshot of the referenced spell or table when it is created and when it is re-linked, and `createItem` recreates it in the `Magic Items: Embedded` world folder when the original document is missing, so the item travels without its compendium.
- `requireEquipped` entry visibility applied to the actor spellbook through `dnd5e.prepareSheetContext`, since dnd5e 6 enforces attunement, identification and magic but has no equipped requirement.
- Deleting a spell or a table used by a magic item stores a copy of it in the item (`deleteItem`/`deleteRollTable` hooks and `MagicItem.snapshotReferences()`), refreshing the copy of the entries that already carry one, so the item keeps its content instead of only a dangling reference; the world setting `Keep a copy of deleted references` (`autoEmbed`) turns this off.
- Manual refresh of the copies (`MagicItem#syncEntries()` and the rotate button in the entry legend): every entry is re-linked to its world or compendium document, the copy is rewritten from the current source and the run is reported in a notification; an entry whose original is gone keeps its copy and reports the missing state.
- Dropping a spell or a table on an existing entry row re-links that entry (`MagicItem#relinkEntry`) instead of adding a second one, which repairs a missing reference without rebuilding the item and stores the copy of the new document.
- Legend buttons to detach every entry at once, cutting its link so the copy stored in the item becomes the document it uses (`detachEntries()`, with the scissors button on a row for a single entry), and to remove every entry after a confirmation (`clearEntries()`); `relinkEntry()` attaches a detached entry to a document again and `embedEntries()` stores the copies without cutting the links.
- Detached entries: `flags.magicitems.detached` (and `detached` on the table row) marks an entry whose copy was materialized in the `Magic Items: Embedded` folder and repointed, so the copy wins over the original; the row reports the new `detached` state with a scissors icon, and `syncEntries()` skips these entries instead of refreshing them from the old original.
- Public API rebuilt around `game.modules.get("magicitems").api`: `item()` resolves a magic item from a document, a UUID or an `{actor, id|name}` reference, `actor()` exposes the magic items of an actor (`items`, `all`, `find`, `use`, `add`) and `items()` lists the world or actor items, so every entry operation is available from JavaScript; `MagicItem#entry()` resolves an entry by id, UUID or name.
- `MagicItem#setEnabled()` and the `Is a Magic Item?` checkbox: a disabled item goes back to the plain dnd5e behaviour, with the tab hiding its charges and entries and the module skipping its destruction check, spellbook filtering and reference snapshots.
- Compendium icons aligned with the dnd5e 6 assets: the monster results of `Random Animal` use the system tokens and the `Wand of Wonder Effects` results use the system d20 icon instead of the generic Foundry placeholders.

### Changed

- Requires Foundry 14 (verified 14.371) and dnd5e 6.1.2; the build, packaging and quality gate follow the module template (`npm run check`).
- Three settings remain: `Keep a copy of deleted references` (`autoEmbed`, world), `Hide Settings Tab From Players` (world) and `Debug` (client). Charges, recovery, destruction and the entry list are configured per item in the Magic Item tab.
- Version numbering restarts at `14.0.0` to align the release tag with the Foundry 14 line; the 4.x history is preserved below.
- README rebuilt on the standard project header (badges, Patreon), with screenshots regenerated from the new UI, the actor sheet section documented as the "Additional Spells" list plus the item Activities tab, and a comparison table of what the module adds over the base dnd5e system; references to earlier game-system versions were removed.

### Removed

- The legacy runtime (22 scripts and 6 templates) and the macro helpers `actor`, `roll`, `magicItemAttack`, `magicItemAttackFast`, `magicItemMultipleSpellsTrinket`, `magicItemMultipleSpellsWeapon`, `execActorShortRest`, `execActorLongRest` together with the `migration` namespace.
- The `MagicItems` global alias and the `window.MagicItems` shim: the API is reachable only through `game.modules.get("magicitems").api`.
- The socketlib dependency: the module uses Foundry native queries.

## Previous releases

### 4.2.5

#### Bugfixes

- [#194] Update to deprecated CONST property, which made the sheet possibly not-visible
- [#170] Not applying proficiency bonus on spell attack
- [#178] Various Babele-related fixes

#### Features

- [#170] Added a custom attack bonus option per spell

### 4.2.4

#### Bugfixes

- [#184] update to-be-deprecated methods by @PwQt

#### Features

- [#185] Summoning on Magic Items spells by @PwQt

### 4.2.3

- [#169] fix to incorrect spell scaling removal

### 4.2.2.\*

- Remove deprecated elements from module.json

### 4.2.1

- Update default packs to have proper attunement options as in their descriptions [#162]

### 4.2.0

- Added compatibility with D&D 3.3+ especially with the new NPC sheet,
    - This version _MIGHT_ break compatibility with default D&D sheets for D&D versions 3.2- due to adding one more `<div>` tag
- Added proper Item quantity subtraction whenever an actor posseses more than one instance of items.
- Upgraded deprecated methods from `globalThis` to `foundry.utils`

### 4.1.5.1

- Missing .json in the russian language pack in module.json file.

### 4.1.5

#### Bugfixes

- #138 allow localized cast to item name by @PwQt in https://github.com/PwQt/magic-items-2/pull/141
- #134 fix to recharging on formula by @PwQt in https://github.com/PwQt/magic-items-2/pull/142

#### New features

- Display chat message showing how many charges the item has on use ( #5 ) by @PwQt in https://github.com/PwQt/magic-items-2/pull/117
- Add some api method for anyone find it useful by @p4535992 in https://github.com/PwQt/magic-items-2/pull/125

#### Localization

- Update pt-BR.json by @Kharmans in https://github.com/PwQt/magic-items-2/pull/118
- Update German by @davidbmaier
- Add Russian language

### 4.1.4

- Bugfix to bug introduced in 4.1.3

### 4.1.3

#### Features

- Make Spell Components and Feature Action Type visible in Features list/Spellbook [#88]
- Add a possibility of not scaling spell damage (like acid splash/firebolt) [#73]

#### Bugfixes

- Fix babele being accessed when it's packs object wasn't yet initialized [#99]

### 4.1.2.1

- Github workflow fixes

### 4.1.2

- little bug fixing on the vite config and the pack utils
- Adjust midi-qol effect apply method

### 4.1.1

- Enable compatibility with D&D5e 3.1+

### 4.1.0

#### Bugfixes

- Tidy 5e styling fixes to make drag-drop field extend until the end of the tab. - thx @kgar
- Removal of redundant code about activeEffect launch from Spells
- Migration of internal pack link to `magicitems` instead of `magic-items-2`
- Pack update to feature the v10 foundry dataset `system` instead of `data`
- Allow Spells/Feats added to feats to circumvent the "Only Identified" setting

#### Features

- Auto publish to FoundryVTT Github action
- New API method to allow compendium migrations from Magic Items 2 to Magic Items - details below

### Magic Items 4.0

- Migration to "magicitems" module-id

---

### 1.7.3 - ℹ️ - Last "Magic Items 2" version pre-migration to other module-id

- Message about migrations

### 1.7.2

- Update pt-BR.json by @Kharmans in https://github.com/PwQt/magic-items-2/pull/87
- Null exception for 1.7.1 bugfix

### 1.7.1

- Do not show the _custom_ Apply Effect box whenever DFreds Convenient Effects automatization is enabled in Midi-Qol settings - #84
- Polish and Spanish translation updates

### 1.7.0

- [BREAKING CHANGES] Many bug fixing and some not retrocompatibility changes by @p4535992 in #82
- Fix to packs
- Drop support for pre-3.0 version of D&D module

### 1.6.3.1

- Translations update (Spanish)

### 1.6.3

- [#71] Tidy Wire-up Console Errors Fix by @kgar

### 1.6.2

- Brazilian Portuguese Translation by @Kharmans in https://github.com/PwQt/magic-items-2/pull/68
- 63 bug effect not applying on a token from magic item spell by @PwQt in https://github.com/PwQt/magic-items-2/pull/69

### 1.6.1.1

- Actor API hotfix
- localization fixes

### 1.6.1

- Incorrect Tidy5e actor loading fix by @voodoofrog
- Started work on Polish localization of the module

### 1.6.0

- D&D 3.0 compatibility

### 1.5.2

- Mark the module as not compatible with DND5e 3.0

### 1.5.1

- Permission fix for spells on Character/Magic Item sheet by @PwQt in https://github.com/PwQt/magic-items-2/pull/49

### 1.5.0

- Tidy Compatibility, Refactors, Bugfixes by @kgar in https://github.com/PwQt/magic-items-2/pull/46

### 1.4.7

- add some helpers by @p4535992 in https://github.com/PwQt/magic-items-2/pull/42
- #44 fix to sortByLevel helper by @PwQt in https://github.com/PwQt/magic-items-2/pull/45

### 1.4.6

- Bug fix: https://github.com/PwQt/magic-items-2/issues/40, Updates `hack` function to support varying numbers of parent Item Sheet classes by @kgar in https://github.com/PwQt/magic-items-2/pull/41

### 1.4.5

- Bug fix: https://github.com/PwQt/magic-items-2/issues/22, by using the patch suggested from @david-simoes-93 on https://github.com/PwQt/magic-items-2/issues/38

### 1.4.2-3-4

- Bug fix https://github.com/PwQt/magic-items-2/issues/33

### 1.4.0-1

### 1.3.4

- Add uuid property to the magic items flags
- Update configurations files for a better management of the code
- Some minor bug fixes
- Separated the various custom magic item implementations classes into separate javascript files to make it more readable to other developers following the standard patterns used by other developers in large projects...

### 1.3.3

- Allow all to dragdrop into the magic-item-tab #24 by @PwQt in #26

### 1.3.2

- Arbons summoning compatibility by @PwQt in #15
- Add check if chatData exists on item rolls by @PwQt in #16 (thanks tposney for creating the issue)
- revert back the mandatory use of only Foundry v11

### 1.3.1

- github worker permission fixes

### 1.3.0

- Code base modifications

### 1.2.2

- Items showing twice in chat fix
- Spells disappear from list fix

### 1.2.1

- module.json updates

### 1.2.0

- modification to soon-to-be-deprecated Item5e#roll method

### 1.1.0

- in-foundry module configuration fixes, so that they are defined for "Magic Items 2" tab instead of "undefined"
- verified compability with v11

### 1.0.0 Forking the code of original Magic Items with additional fixes:

- update module.json to not use deprecated 'entity',
- merge request 33 - minor fix to add item to hotbar
- 5eTidy sheet integration based on merge request 25
- merge request 34 - icons in compendium fix
