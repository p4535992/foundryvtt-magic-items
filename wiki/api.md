# Magic Items API

The module exposes one API object and one native query service. Both become available when the
module announces readiness:

```js
Hooks.once("magicitems.ready", (api) => {
    console.log(api.getStatus());
});
```

## Access

| Entry point                             | Description                                                            |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `game.modules.get("magicitems").api`    | Public API of the module.                                              |
| `game.modules.get("magicitems").socket` | Native query service, replaced with the runtime service after `ready`. |

The API is reachable only through the module registry: no `MagicItems` global, no `window` alias and no
`game.magicitems` shim is published.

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

Render the module settings window and resolve with the rendered application. Concurrent calls share the same
render.

### `item(target)`

Resolve a magic item and return the `MagicItem` wrapper that owns every entry operation. The target can be an
item document, an item UUID, or an actor reference (`{actor, id}` / `{actor, name}`):

```js
const api = game.modules.get("magicitems").api;

const fromDocument = await api.item(actor.items.getName("Staff of Power"));
const fromUuid = await api.item("Actor.abc.Item.def");
const fromActor = await api.item({ actor, name: "Staff of Power" });
```

### `actor(target)`

Resolve the magic items of an actor, so a macro can start from the actor instead of the item. The target is an
actor document or an actor UUID:

```js
const magicItems = await api.actor(game.user.character);
console.log(magicItems.items.map((item) => item.name));
```

### `items(target?)`

List the magic items of the world, or of an actor when one is given:

```js
const worldItems = await api.items();
const heroItems = await api.items(actor);
```

## ActorMagicItems

| Member                | Effect                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `items`               | Enabled magic items of the actor, as `MagicItem` wrappers.                                   |
| `all`                 | Every item of the actor that can carry the configuration, enabled or not.                    |
| `find(name)`          | Resolve an item by identifier or name.                                                       |
| `use(item, entry)`    | Use an entry of one of the actor's items, both resolved by id or name; `false` when missing. |
| `add(item, document)` | Add a spell, feat or table to one of the actor's items; `false` when the item is missing.    |

```js
const hero = await api.actor(actor);
await hero.use("Staff of Power", "Fireball");
await hero.add("Staff of Power", game.items.getName("Fireball"));
```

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

On dnd5e and Black Flag, magic item entries are native activities, so macros read and use them through the item
document instead of a module-specific cache:

| Data                                | Location                                                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Spell entry                         | `system.activities.<id>` of type `cast`, carrying `spell.uuid`, `spell.spellbook` and `consumption.targets[0].type = "itemUses"`.      |
| Feat entry                          | The feat's own activities cloned onto the item with the same `itemUses` consumption.                                                   |
| Roll table entry                    | `flags.magicitems.tables`, an array of `{uuid, name, img, usage, cost, embedded}`.                                                     |
| Charges                             | `system.uses.max`, `system.uses.spent` and `system.uses.recovery`.                                                                     |
| Per-entry limits                    | `system.activities.<id>.uses` (native activity uses, independent from the item charges).                                               |
| Visibility                          | `system.activities.<id>.visibility.requireAttunement`, `requireIdentification`, `requireMagic` and `flags.magicitems.requireEquipped`. |
| Attack and save override            | `system.activities.<id>.spell.ability` and `spell.challenge.{attack, save, override}`.                                                 |
| Consumption scaling                 | `system.activities.<id>.consumption.targets[0].scaling.{mode, formula}` (`mode: "level"` scales with the cast level).                  |
| Embedded copy                       | `flags.magicitems.embedded.{type, uuid, source}` on the activity, or an `embedded` object on the table row.                            |
| Detached entry                      | `flags.magicitems.detached` on the activity, or `detached` on the table row, plus `sourceUuid` on the row for the original UUID.       |
| Activation, sorting and destruction | `flags.magicitems.enabled`, `sorting`, `destroy`, `destroyCheck`, `destroyDC`, `destroyFlavorText`.                                    |

Entries created through the tab carry `flags.magicitems.entry` and `flags.magicitems.sourceUuid`,
which is how the tab lists them without touching activities created by hand.

Pathfinder 2e has no activities, so `Pf2eMagicItem` writes the native consumable data instead:

| Data             | Location                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Embedded spell   | `system.spell` of a `consumable` with `category` `scroll`, `wand` or `spell-gem`, plus `flags.magicitems.nativeSpell` (source UUID). |
| Other entries    | `flags.magicitems.entries`, an array of `{uuid, name, img, kind, level, cost}`.                                                      |
| Roll table entry | `flags.magicitems.tables`, an array of `{uuid, name, img, usage, cost}`.                                                             |
| Charges          | `system.uses.max` and `system.uses.value`.                                                                                           |

`createMagicItem(item)` returns the configuration object of the running system (`MagicItem` on dnd5e and Black Flag,
`Pf2eMagicItem` on PF2e) and both classes expose the same surface, so a macro written against one works on the other.

`flags.magicitems.enabled` switches the module off for a single item: the tab keeps only the checkbox, and the
item falls back to the plain dnd5e behaviour (native activities and uses, no destruction check, no spellbook
filtering, no reference snapshots). `MagicItem#setEnabled()` writes the same flag.

`visibility.requireAttunement`, `requireIdentification` and `requireMagic` are enforced by dnd5e itself
(`Activity#isHidden` and `CastActivity#displayInSpellbook`). The module applies `requireEquipped` to the
actor spellbook in its `dnd5e.prepareSheetContext` hook, because dnd5e has no such requirement.

An embedded copy is a snapshot of the source document without `_id`, `_key`, `_stats`, `folder`,
`ownership` and `sort`. It is written when the entry is created (`addSpell`, `addTable`) and when it is
re-linked, so a row that points at a resolvable document always carries its own copy. On `createItem` the
module recreates the snapshot in the `Magic Items: Embedded` world folder when the referenced document no
longer resolves, then repoints `spell.uuid` or the table row.

The linked document remains the one used at runtime: `CastActivity#use` resolves `spell.uuid` through
`fromUuid`, and `useTable` resolves the stored `uuid` the same way. The copy is a fallback, not a second
source: it keeps the item working when the original is gone and it travels with the item, but it never
overrides a document that still resolves. The only exception is a detached entry, whose `spell.uuid` (or
table `uuid`) points at the copy materialized in the `Magic Items: Embedded` folder.

The snapshot is also written when the referenced document is deleted: the `deleteItem` and
`deleteRollTable` hooks call `MagicItem.snapshotReferences()`, which scans the world and actor items and
stores a copy in every item that still points at the deleted document, refreshing the copy of the entries
that already carry one. The world setting `autoEmbed` (`Keep a copy of deleted references`, enabled by
default) controls this behaviour.

A copy is never refreshed automatically: a compendium document can change without any notification
reaching the item, and a mass update is too dangerous to run unprompted. `MagicItem#syncEntries()` does it
on request, and the sheet exposes it through the rotate button of the entry legend. The link state follows
the original document, so an entry whose copy is present but whose original is gone reports `missing`,
while a feat entry, which is a clone, reports `embedded` unless the feat it was cloned from is gone. A
detached entry reports `detached` and is skipped by the synchronisation, because its copy is the document
it uses.

```js
const item = actor.items.getName("Staff of Power");
await item.system.activities.getName("Fireball").use();
```

## Entry operations

`api.item()` returns a `MagicItem` wrapper exposing the same operations used by the tab. Entries are resolved
with `entry(reference)`, which accepts an entry object, an activity id, a table UUID or the entry name:

```js
const api = game.modules.get("magicitems").api;
const magicItem = await api.item(actor.items.getName("Wand of Sparks"));

const fireball = magicItem.entry("Fireball"); // by name
const first = magicItem.entry(magicItem.entries[0].id); // by identifier

await magicItem.use(fireball);
```

| Method                                   | Effect                                                                                                                                                                                                          |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entries`                                | Entries shown by the tab: flagged activities sorted by level/name, then the roll tables.                                                                                                                        |
| `entry(reference)`                       | Resolve an entry by object, activity id, table UUID or name.                                                                                                                                                    |
| `addSpell(spell)` / `addFeat(feat)`      | Add a spell as a cast activity, or clone the activities of a feat, storing the copy of the document.                                                                                                            |
| `addTable(table)`                        | Add a roll table entry to `flags.magicitems.tables`, storing its copy.                                                                                                                                          |
| `addEntity(document)`                    | Dispatch a dropped document to `addSpell`, `addFeat` or `addTable`.                                                                                                                                             |
| `removeEntry(entry)`                     | Delete the activity or the table row of an entry.                                                                                                                                                               |
| `relinkEntry(entry, document)`           | Point a cast entry at another spell (or a table entry at another table), store its copy and clear the detached state.                                                                                           |
| `detachEntry(entry)`                     | Cut the link: materialize the copy in `Magic Items: Embedded`, repoint the entry and mark it as detached.                                                                                                       |
| `detachEntries()`                        | Detach every entry that still points at a document; returns how many were detached.                                                                                                                             |
| `embedEntry(entry)`                      | Store the copy of a single entry without cutting the link.                                                                                                                                                      |
| `embedEntries()`                         | Store the copy of every entry that still resolves.                                                                                                                                                              |
| `syncEntries()`                          | Rewrite the copy of every entry from its document; returns `{synced, orphaned, detached}`.                                                                                                                      |
| `clearEntries()`                         | Delete the flagged activities and empty `flags.magicitems.tables`.                                                                                                                                              |
| `use(entry)`                             | Run the activity of the entry, or draw from its roll table and spend the charges. On PF2e a stored entry that no actor owns posts its description; on Black Flag the module spends the charges of a cast entry. |
| `setEnabled(enabled)`                    | Switch the module on or off for the item; a disabled item follows the dnd5e system behaviour.                                                                                                                   |
| `changeCharges(amount)`                  | Add or remove charges, clamped to `0..max`, and refresh the native uses.                                                                                                                                        |
| `setUsesMax(max)` / `setRecovery(data)`  | Store the maximum charges and the recovery profile (`period`, `type`, `formula`).                                                                                                                               |
| `setEntryCost(entry, cost)`              | Store the charges consumed by a single use of the entry.                                                                                                                                                        |
| `setTableUsage(entry, usage)`            | Store the usage mode of a table entry (`u1` as spell, `u2` as feat, `u3` at use).                                                                                                                               |
| `toggleSpellbook(entry)`                 | Toggle whether a cast entry is listed in the actor spellbook.                                                                                                                                                   |
| `setEntryUses(entry, uses)`              | Store the per-entry limited uses (`max`, `period`, `type`, `formula`).                                                                                                                                          |
| `setEntryVisibility(entry, patch)`       | Store the visibility requirements (`attunement`, `identification`, `magic`, `equipped`).                                                                                                                        |
| `setEntryChallenge(entry, patch)`        | Store the attack and save override of a cast entry (`ability`, `attack`, `save`, `override`).                                                                                                                   |
| `setEntryScaling(entry, scaling)`        | Store the consumption scaling (`mode: "level"` scales the cost with the cast level).                                                                                                                            |
| `snapshotReference(uuid, document)`      | Store the copy of a single deleted document in the matching entries of this item.                                                                                                                               |
| `MagicItem.snapshotReferences(document)` | Scan the world and actor items and snapshot a deleted document into every item that uses it.                                                                                                                    |

```js
const api = game.modules.get("magicitems").api;
const magicItem = await api.item(actor.items.getName("Wand of Sparks"));

await magicItem.relinkEntry(magicItem.entry("Fireball"), game.items.getName("Fire Bolt"));
await magicItem.detachEntry(magicItem.entry("Fire Bolt")); // the copy now wins
await magicItem.syncEntries(); // refreshes the linked copies, skips the detached ones
await magicItem.clearEntries(); // removes every entry from the item
```

## Link states and copies

The LED of a row reports where the document used by the entry lives:

| State        | Meaning                                                                             |
| ------------ | ----------------------------------------------------------------------------------- |
| `compendium` | The entry points at a compendium document.                                          |
| `world`      | The entry points at a world document.                                               |
| `embedded`   | The entry is a feat clone: its copy is the entry itself.                            |
| `detached`   | The entry was detached on purpose and uses the copy materialized in the item.       |
| `missing`    | The original document cannot be found; the entry keeps the copy stored in the item. |

The linked document is the one dnd5e uses at runtime, so the copy only wins when the entry stops pointing at the
original. `detachEntry()` does exactly that: it writes the copy to the `Magic Items: Embedded` folder, repoints
`spell.uuid` (or the table row) to it and sets `flags.magicitems.detached`. `relinkEntry()` clears the flag and
attaches the entry to the document that was dropped on it, so a detached entry can be re-attached at any time.
`syncEntries()` skips the detached entries, because refreshing them from the old original would undo the detach.

The archive badge on a row is independent from the LED: it reports that the entry stores its own copy, which is
true for every entry created by the tab and for the feat clones.

## Macro example

```js
const api = game.modules.get("magicitems").api;
const hero = await api.actor(game.user.character);

// Cast an entry by name; the activity spends the charges of the item.
await hero.use("Wand of Sparks", "Fire Bolt");

// Make the copy win over the compendium document, then attach the entry to a world document again.
const wand = hero.find("Wand of Sparks");
await wand.detachEntry(wand.entry("Fire Bolt"));
await wand.relinkEntry(wand.entry("Fire Bolt"), game.items.getName("Fire Bolt"));

// Refresh every linked copy and report the detached entries.
const summary = await wand.syncEntries();
ui.notifications.info(`synced ${summary.synced}, orphaned ${summary.orphaned}, detached ${summary.detached}`);
```

## Sheet integration

| Sheet                     | Integration                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native dnd5e 6 item sheet | `MagicItemTab.register()` adds the `magicitems` part and tab to `ItemSheet5e` and `ContainerSheet`; `renderItemSheet5e` wires the controls.                                     |
| Tidy 5e Sheets            | `tidy5e-sheet.ready` registers the same template with `api.registerItemTab(new api.models.HandlebarsTab({...}))`; `isTidy5eItemSheet` keeps the native part out of Tidy sheets. |
| Black Flag item sheets    | The same part and tab are added to the Black Flag item sheet classes; the part context comes from a wrapper on `BaseItemSheet.prototype._preparePartContext`.                   |
| PF2e item sheet           | `Pf2eMagicItemTab` inserts a navigation entry and the template section into the ApplicationV1 sheet form on every `renderItemSheet`, since PF2e sheets have no parts.           |

The dnd5e and Tidy paths share `MagicItemTab.buildContext()`, so the template, the controls and the `enabled` condition
behave identically. Tidy renders a sheet through `ApplicationV2`, which also emits `renderItemSheet5e` for its
subclasses, hence the explicit Tidy check before injecting the native part. `buildContext()` also sets `hasRecovery` and
`supportsDetach`, which hide the recovery and detach controls on the systems that cannot honour them.

The operator guides of the three systems describe the stored fields and the differences in detail:
[dnd5e](systems/dnd5e.md), [Black Flag](systems/black-flag.md) and [Pathfinder 2e](systems/pf2e.md).

## Removed in the dnd5e 6 rebuild

The previous macro helpers (`actor`, `roll`, `magicItemAttack`, `magicItemAttackFast`,
`magicItemMultipleSpellsTrinket`, `magicItemMultipleSpellsWeapon`, `execActorShortRest`,
`execActorLongRest`) and the `migration` namespace were removed together with the legacy runtime.
Entries are native activities, so they are used from the item sheet, from the Activities tab or
from the actor spellbook, and the charges are the native item uses recharged by dnd5e.

The `MagicItems` global alias and the `window.MagicItems` shim are gone as well: a macro reads the API
from `game.modules.get("magicitems").api`, which is the only supported entry point.
