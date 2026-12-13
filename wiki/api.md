# Magic Items API

The module exposes one API object and one native query service. Both become available when the
module announces readiness:

```js
Hooks.once("magicitems.ready", (api) => {
    console.log(api.getStatus());
});
```

## Access

| Entry point                             | Description                                                               |
| --------------------------------------- | ------------------------------------------------------------------------- |
| `game.modules.get("magicitems").api`    | Public API of the module.                                                 |
| `game.modules.get("magicitems").socket` | Native query service, replaced with the runtime service after `ready`.    |
| `MagicItems` / `window.MagicItems`      | Alias of the same API object, kept for macros written for older releases. |

## ModuleApi

### `whenReady`

Promise resolved with the API instance once initialization completed, rejected with the startup
error when a lifecycle stage failed.

### `ready`, `status`, `error`

`ready` is `true` only after the `ready` stage completed, `status` is one of `initializing`,
`ready` or `failed`, and `error` holds the startup failure, if any.

### `getStatus()`

Returns the serializable diagnostics of the current client:

```js
{
  id: "magicitems",
  title: "Magic Items",
  version: "14.0.0",
  ready: true,
  status: "ready",
  socketActive: true,
  socketProvider: "foundry"
}
```

### `open()` / `openSettings()`

Render the module settings window and resolve with the rendered application. Concurrent calls

## Query service

`game.modules.get("magicitems").socket` sends native Foundry queries to the selected clients:

| Method                                               | Recipients                           |
| ---------------------------------------------------- | ------------------------------------ |
| `executeAsGM(action, payload, options)`              | The primary active GM.               |
| `executeAsUser(action, userId, payload, options)`    | One user.                            |
| `executeForUsers(action, userIds, payload, options)` | The listed users.                    |
| `executeForEveryone(action, payload, options)`       | Every connected user.                |
| `executeForOthers(action, payload, options)`         | Every connected user but the caller. |

The built-in `getStatus` action returns the `getStatus()` payload of the receiving client:

```js
const status = await game.modules.get("magicitems").socket.executeAsGM("getStatus");
```

## Item data model

Magic item entries are native dnd5e activities, so macros read and use them through the item
document instead of a module-specific cache:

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
| Activation, sorting and destruction | `flags.magicitems.enabled`, `sorting`, `destroy`, `destroyCheck`, `destroyDC`, `destroyFlavorText`.                                    |

Entries created through the tab carry `flags.magicitems.entry` and `flags.magicitems.sourceUuid`,
which is how the tab lists them without touching activities created by hand.

`visibility.requireAttunement`, `requireIdentification` and `requireMagic` are enforced by dnd5e itself
(`Activity#isHidden` and `CastActivity#displayInSpellbook`). The module applies `requireEquipped` to the
actor spellbook in its `dnd5e.prepareSheetContext` hook, because dnd5e has no such requirement.

An embedded copy is a snapshot of the source document without `_id`, `_key`, `_stats`, `folder`,
`ownership` and `sort`. On `createItem` the module recreates the snapshot in the `Magic Items: Embedded`
world folder when the referenced document no longer resolves, then repoints `spell.uuid` or the table row.

The snapshot is also written when the referenced document is deleted: the `deleteItem` and
`deleteRollTable` hooks call `MagicItem.snapshotReferences()`, which scans the world and actor items and
stores a copy in every item that still points at the deleted document. The world setting `autoEmbed`
(`Keep a copy of deleted references`, enabled by default) controls this behaviour.

```js
const item = actor.items.getName("Staff of Power");
await item.system.activities.getName("Fireball").use();
```

## Entry operations

`MagicItem` exposes the same operations used by the tab, so a macro can repair or detach an entry:

```js
import { MagicItem } from "/modules/magicitems/scripts/domain/magic-item.js";

const magicItem = new MagicItem(actor.items.getName("Wand of Sparks"));
const [entry] = magicItem.entries;

await magicItem.relinkEntry(entry, game.items.getName("Fireball")); // re-link a broken entry
await magicItem.detachEntries(); // embed a copy of every resolvable entry
await magicItem.clearEntries(); // remove every entry from the item
```

| Method                                   | Effect                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `relinkEntry(entry, document)`           | Points a cast entry at another spell, or a table entry at another table, and clears the snapshot. |
| `detachEntries()`                        | Embeds a copy of every entry that still resolves, skipping the embedded and the missing ones.     |
| `clearEntries()`                         | Deletes the flagged activities and empties `flags.magicitems.tables`.                             |
| `snapshotReference(uuid, document)`      | Stores the copy of a single deleted document in the matching entries of this item.                |
| `MagicItem.snapshotReferences(document)` | Scans the world and actor items and snapshots a deleted document into every item that uses it.    |

## Sheet integration

| Sheet                     | Integration                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native dnd5e 6 item sheet | `MagicItemTab.register()` adds the `magicitems` part and tab to `ItemSheet5e` and `ContainerSheet`; `renderItemSheet5e` wires the controls.                                     |
| Tidy 5e Sheets            | `tidy5e-sheet.ready` registers the same template with `api.registerItemTab(new api.models.HandlebarsTab({...}))`; `isTidy5eItemSheet` keeps the native part out of Tidy sheets. |

Both paths share `MagicItemTab.buildContext()`, so the template, the controls and the `enabled` condition behave
identically. Tidy renders a sheet through `ApplicationV2`, which also emits `renderItemSheet5e` for its subclasses,
hence the explicit Tidy check before injecting the native part.

## Removed in the dnd5e 6 rebuild

The previous macro helpers (`actor`, `roll`, `magicItemAttack`, `magicItemAttackFast`,
`magicItemMultipleSpellsTrinket`, `magicItemMultipleSpellsWeapon`, `execActorShortRest`,
`execActorLongRest`) and the `migration` namespace were removed together with the legacy runtime.
Entries are native activities, so they are used from the item sheet, from the Activities tab or
from the actor spellbook, and the charges are the native item uses recharged by dnd5e.
