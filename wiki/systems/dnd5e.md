# Magic Items on dnd5e

Operator guide for the dnd5e 6 profile of the module. It describes what the tab writes into the native
documents, how to build an item, and what to check when a control does not behave as expected.

Verified with dnd5e 6.1.2 on Foundry 14.371, with and without Tidy 5e Sheets 15.2.0.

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

## What the module adds

dnd5e 6 can already cast a spell from an item: a `cast` activity with an `itemUses` consumption target is
enough. The module adds the authoring layer around that native setup and stores every value in the native
documents, so the item keeps working when the module is disabled:

| Base dnd5e 6                                                  | With Magic Items                                                               |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| A hand-made `cast` activity with `spell.uuid` and `spellbook` | Dropping a spell creates the activity, its consumption and the `mgc` property  |
| Feats reused by cloning their activities by hand              | A dropped feat is cloned with its activities and its charge cost               |
| Charges edited in the Details tab                             | Max charges, recovery and the remaining value sit next to the entry list       |
| Charge cost read by opening each activity sheet               | The cost is shown and edited inline in the entry row                           |
| `uses.autoDestroy` destroys the item on the last use          | Three destruction modes, a custom flavor and a chat announcement               |
| Roll tables are standalone documents                          | Table entries draw the table, use the drawn items and spend the charges        |
| `activity.visibility` has no "requires equipped"              | Per-entry visibility: equipped, identified, attuned and magical                |
| Attack and save overrides are raw formulas in the sheet       | The entry options dialog sets ability, attack bonus, save DC and the override  |
| A `spell.uuid` breaks when the compendium is missing          | Every entry stores a copy, materialized in `Magic Items: Embedded` when needed |

## Requirements

- Foundry VTT 14 and dnd5e 6.x.
- The module enabled in the world; the tab is available to a user that can edit the item.
- Tidy 5e Sheets is optional: when it is active the same template is registered as a Tidy item tab.

## Item types and sheets

The tab is offered on `weapon`, `equipment`, `consumable`, `tool`, `backpack` and `feat` items, as a native
sheet part of `ItemSheet5e` and `ContainerSheet`, and as an item tab on Tidy 5e Sheets.

![The Magic Item tab of a dnd5e weapon](img/dnd5e-tab.png)

## Charges

The **Charges** fieldset writes the native `system.uses` block:

| Control               | Stored value                                                         |
| --------------------- | -------------------------------------------------------------------- |
| Max Number of Charges | `system.uses.max`                                                    |
| Remaining value       | `system.uses.value`, shown next to the `-` (spend) and `+` (restore) |
| Recharge period       | `system.uses.recovery[0].period` (`dawn`, `sr`, `lr`, …)             |
| Recharge type         | `system.uses.recovery[0].type` (`recoverAll`, `loseAll`, `formula`)  |
| Recharge formula      | `system.uses.recovery[0].formula`, only when the type is `formula`   |

dnd5e recharges the item at the matching rest, so the module never restores the charges itself. An item
without a `uses` block keeps the fieldset hidden.

## Destruction

**Destroy (target) at 0 charges** uses the native charges and adds the check dnd5e does not have:

| Mode         | Behaviour                                                                         |
| ------------ | --------------------------------------------------------------------------------- |
| Always       | The item is destroyed when the last charge is spent.                              |
| `1` on a d20 | A d20 is rolled in chat; the item is destroyed only on a 1.                       |
| Custom DC    | A d20 is rolled in chat; the item is destroyed when the result is at most the DC. |

The check runs on `dnd5e.postUseActivity`, so it fires for a cast from the tab, from the Activities tab,
from the spellbook or from a macro. **Chat Message Flavor** replaces the default announcement. When the
item has `system.quantity` above 1 a copy is consumed instead of the item, and the charges are reset.

## Entries

Every row is a native activity of the item (`cast` for a spell, the cloned activities of a feat) or a roll
table reference stored in `flags.magicitems.tables`:

- Drop a spell from a compendium, a world item or the actor: the module creates the `cast` activity, sets
  `spell.uuid`, `spell.spellbook` and the `itemUses` consumption target, and adds `mgc` to the item.
- Drop a feat: its activities are cloned onto the item with the charge cost, and the original feat is left
  untouched. The clone is the entry, so it has no external reference to follow.
- Drop a roll table: the entry stores `uuid`, `name`, `img`, `usage` and `cost`. The usage select decides
  whether the drawn items are used as spells, as feats or at use.
- Dropping a document **on an existing row** re-links that entry instead of adding a second one, which
  repairs a missing reference without rebuilding the item.

The inline cost field is the value of the first consumption target, so the charge spent by the entry stays
visible without opening the activity sheet.

## Entry controls

| Control           | Effect                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| Link LED          | Book: compendium document. Globe: world document. Box: feat clone. Scissors: detached. Slash: missing. |
| Archive badge     | The row stores its own copy of the referenced document.                                                |
| `dice-d20` (use)  | Uses the entry: casts the spell, uses the feat activity or draws the table.                            |
| Sliders (options) | Opens the per-entry options dialog.                                                                    |
| Book (spellbook)  | Toggles `spell.spellbook`, which lists the spell in the actor "Additional Spells" section.             |
| Download (embed)  | Stores the copy of the referenced spell or table inside the item.                                      |
| Scissors (detach) | Writes the copy to `Magic Items: Embedded` and repoints the entry to it.                               |
| Rotate (sync)     | Refreshes every copy from its original document and reports the run in a notification.                 |
| Trash (remove)    | Removes the single entry, or every entry after a confirmation.                                         |

The **Is a Magic Item?** checkbox switches the module off for that item: the tab hides its charges and
entries and the item goes back to the plain dnd5e behaviour (native activities, native uses, no destruction
check, no spellbook filtering, no reference snapshots). The `mgc` property is left untouched, so the item
stays magical for dnd5e.

## Entry options

The sliders button opens a dialog that writes only the activity of that entry:

![The entry options dialog on dnd5e](img/dnd5e-options.png)

| Fieldset              | Stored value                                                                        |
| --------------------- | ----------------------------------------------------------------------------------- |
| Limited uses          | `activity.uses.max` and `activity.uses.recovery[0].period`                          |
| Visibility            | `activity.visibility.requireAttunement`, `requireIdentification`, `requireMagic`    |
| Requires equipped     | `activity.flags.magicitems.requireEquipped`, applied by the module                  |
| Attack & saving throw | `spell.ability`, `spell.challenge.attack`, `spell.challenge.save`, `override`       |
| Resource scaling      | `consumption.targets[0].scaling.mode` (`level` scales the cost with the cast level) |

Attunement, identification and magic are enforced by dnd5e on the activity itself. The equipped requirement
is not a dnd5e concept, so the module filters the prepared spellbook in `dnd5e.prepareSheetContext`: the
spell disappears from the actor "Additional Spells" section while the item is not equipped, and comes back
when it is equipped again.

## Spellbook

A cast entry with `spellbook: true` is listed in the actor "Additional Spells" section, grouped by item and
with the remaining charges. This is native dnd5e behaviour; the module only keeps the `mgc` property aligned
so `system.magicAvailable` stays true and dnd5e keeps the spell usable and listed.

## Embedded copies

Every entry stores a snapshot of its document when it is created and when it is re-linked. When the item is
imported into a world without the compendium it was built from, `createItem` recreates the snapshot in the
`Magic Items: Embedded` world folder and repoints the entry, so the item travels on its own. Deleting a spell
or a table used by a magic item also stores a copy in the item; the world setting **Keep a copy of deleted
references** turns that off.

## Settings

| Setting                           | Scope  | Purpose                                                               |
| --------------------------------- | ------ | --------------------------------------------------------------------- |
| Keep a copy of deleted references | World  | Embed a copy of a spell or table deleted while an item still uses it. |
| Hide Settings Tab From Players    | World  | Hide the Magic Item tab from players.                                 |
| Debug                             | Client | Write module diagnostics to the browser console.                      |

## Troubleshooting

| Symptom                                        | Check                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The tab is missing on an item                  | The item type is one of `weapon`, `equipment`, `consumable`, `tool`, `backpack`, `feat`.   |
| The spell is not listed in the actor spellbook | The entry has the book icon on, the item is equipped and the item still has charges.       |
| The item is not destroyed at 0 charges         | **Destroy (target) at 0 charges** is on and the entry spends `itemUses` of the item.       |
| A row reports the missing state                | The original document was deleted; drop a replacement on the row or use the rotate button. |
| The controls of the tab do nothing             | The sheet is not editable by the current user, or the item is not a magic item any more.   |

## See also

- [API and sheet integration](../api.md)
- [Magic Items on Black Flag](black-flag.md)
- [Magic Items on Pathfinder 2e](pf2e.md)
