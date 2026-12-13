# Magic Items on Pathfinder 2e

Operator guide for the PF2e profile of the module. PF2e has no activities: a scroll, a wand or a spell gem
already embeds its spell in the item, and the charges are the native `system.uses` of the consumable. The
module maps its entries onto that native data instead of building a parallel one.

Verified with PF2e 8.7.2 on Foundry 14.371.

## What works

- The Magic Item tab on the PF2e item sheet, as a navigation entry plus a section in the sheet body.
- The spell embedded in a scroll, a wand or a spell gem, used through the native `consume()`.
- Other spells and feats as stored references, plus roll table entries.
- The charges of the consumable, changed by the `-`/`+` buttons and by every entry that has a cost.
- The whole public API (`item()`, `actor()`, `items()` and the entry operations).

## Requirements

- Foundry VTT 14 and PF2e 8.x.
- A consumable with `system.uses` for the charges. The embedded spell needs a consumable whose category is
  `scroll`, `wand` or `spell-gem`.

## Item types and sheets

The tab is offered on `ammo`, `armor`, `backpack`, `book`, `consumable`, `equipment`, `feat`, `kit`, `melee`,
`shield`, `treasure` and `weapon` items. PF2e item sheets are ApplicationV1 sheets without parts, so the
module inserts its own navigation entry and its own section into the sheet form on every render.

![The Magic Item tab of a PF2e scroll](img/pf2e-entries.png)

## Charges

| Control               | Stored value                                |
| --------------------- | ------------------------------------------- |
| Max Number of Charges | `system.uses.max`                           |
| Remaining value       | `system.uses.value`, changed by `-` and `+` |

The recovery fieldset is hidden: PF2e has no recovery period for item uses, so the module does not offer a
control the system cannot honour. `system.uses.autoDestroy` stays a PF2e setting; the module does not change
it.

## Entries

| Entry                       | Where it lives                                                  |
| --------------------------- | --------------------------------------------------------------- |
| The spell of the consumable | `system.spell` plus `flags.magicitems.nativeSpell` (the source) |
| Any other spell             | `flags.magicitems.entries`, kind `spell`                        |
| A feat                      | `flags.magicitems.entries`, kind `feat`                         |
| A roll table                | `flags.magicitems.tables` with `uuid`, `name`, `img`, `usage`   |

- Dropping a spell on a scroll, a wand or a spell gem that has no spell yet fills `system.spell`, which is
  the native PF2e field: the item behaves like a scroll built by hand.
- Dropping a spell on any other item, or a second spell on the same item, stores a reference instead.
- Dropping a feat stores a reference; PF2e feats are used by their own sheet, so the entry posts the feat
  when it is used from the tab.
- Dropping a document on an existing row re-links that entry instead of adding a second one.

## Using an entry

| Entry kind       | What the use button does                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Native spell     | Calls the native `consume()` of the consumable, so PF2e decides whether the actor may cast it.                                              |
| Stored reference | Posts the document (its own card when an actor owns it, its description with the item actor as speaker otherwise), then spends the charges. |
| Roll table       | Draws the table, creates the drawn item on the actor, posts it and spends the charges.                                                      |

PF2e refuses to build a chat card for a document that no actor owns, which is the normal case of a
compendium reference, so a stored entry posts its enriched description instead of failing.

## What the module does not do on PF2e

- No per-entry options: the sliders button is not shown, because PF2e has no activity to configure.
- No embed, detach or materialization: the spell is already inside the item, so `embedEntries()`,
  `detachEntries()` and `materializeEmbedded()` return `0` and `snapshotReference()` returns `false`.
- No `mgc` property, no spellbook section and no destruction check: PF2e has its own consumable rules.
- No recovery fieldset (see above).

## Removing entries

The trash button removes a single entry. **Remove all** clears the stored references, the stored tables and
the native embedded spell, so the consumable goes back to a plain item. The rotate button refreshes the
stored references from their documents and reports the orphaned ones; a reference whose document is gone
keeps its stored name and reports the missing state until a replacement is dropped on the row.

## Troubleshooting

| Symptom                                      | Check                                                                                              |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| The tab is missing on an item                | The item type is one of the twelve types listed above.                                             |
| The spell is not embedded in the consumable  | The category must be `scroll`, `wand` or `spell-gem`, and the item must not already carry a spell. |
| The use button does nothing                  | PF2e refused the cast (the actor cannot cast that spell) or the entry has no charges left.         |
| The charges do not change                    | The entry cost is `0`, or the native spell was consumed by PF2e without a charge cost.             |
| A stored reference reports the missing state | The original document was deleted; drop a replacement on the row to re-link it.                    |

## See also

- [API and sheet integration](../api.md)
- [Magic Items on dnd5e](dnd5e.md)
- [Magic Items on Black Flag](black-flag.md)
