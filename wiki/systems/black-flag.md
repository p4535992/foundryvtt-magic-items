# Magic Items on Black Flag

Operator guide for the Black Flag profile of the module. Black Flag runs on the same activity engine as
dnd5e 6, so the workflow is the same; this page lists what the system stores differently and what the tab
therefore does on its own.

Verified with Black Flag 3.0.079 on Foundry 14.371.

## What works

- The same Magic Item tab, injected as an ApplicationV2 part of the Black Flag item sheets.
- Native `cast` activities flagged as entries, with the charge cost and the destruction check.
- Native item uses (`system.uses`) as charges, recharged by the Black Flag recovery cycle.
- Roll table entries, the entry options dialog, the embedded copies and the whole public API.

## Requirements

- Foundry VTT 14 and Black Flag 3.x.
- The sheet must be **unlocked** to configure entries: Black Flag disables every control that is not a
  play-mode action until the padlock in the title bar is toggled. The `-`/`+` charge buttons and the
  `dice-d20` use button stay active in play mode, because they are the actions a player performs.

## Item types and sheets

The tab is offered on `ammunition`, `armor`, `consumable`, `container`, `feature`, `gear`, `sundry`,
`talent`, `tool` and `weapon` items. The part is registered on `EquipmentSheet`, `ContainerSheet`,
`FeatureSheet`, `SpellSheet`, `ConceptSheet` and `CurrencySheet`, and the tab itself is shown only on the
items whose type can carry the configuration, so a spell item keeps its plain sheet.

![The Magic Item tab of a Black Flag consumable](img/black-flag-tab.png)

## Charges

Charges are the native `system.uses` block, exactly as on dnd5e: `max`, `spent` and the `recovery` array.
The recovery period select lists the Black Flag periods (`CONFIG.BlackFlag.recoveryPeriods`) and the type
select lists `recoverAll`, `loseAll` and `formula`.

## Entries

A dropped spell becomes a native `cast` activity, but the Cast data model of Black Flag differs from the
dnd5e one, so the module adapts it before the activity is created:

| dnd5e 6                         | Black Flag 3                                        |
| ------------------------------- | --------------------------------------------------- |
| `activity.spell.uuid`           | `activity.system.spell.uuid`                        |
| `activity.spell.level`          | `activity.system.spell.circle` (number)             |
| `activity.spell.challenge` text | `activity.system.spell.challenge` numeric modifiers |
| `spell.properties: vocal, …`    | `spell.properties: verbal, somatic, material`       |
| Consumption target `itemUses`   | Consumption target `item`                           |
| `Item#createActivity()`         | An item update on `system.activities.<id>`          |
| `Activity#use()`                | `Activity#activate()`                               |

Consequences for the operator:

- The **use** button activates the activity through the system, so the Black Flag activation dialog and the
  chat card are the native ones.
- Black Flag never spends the uses of the item a Cast activity belongs to, so the module spends the charges
  of a cast entry itself and then runs the destruction check. The entry cost is therefore honoured exactly
  like a dnd5e cast.
- The **sliders** dialog hides the attack and save override and the consumption scaling: Black Flag stores
  numeric modifiers and scales consumption by amount, so those fields would not survive a round trip.

## Destruction

The check listens to `blackFlag.postActivateActivity` and `blackFlag.postUseLinkedSpell`: a Cast activity
delegates to the cached spell and fires only the second hook, while every other activity fires the first.
The three modes (always, `1` on a d20, custom DC), the custom flavor and the quantity handling are the same
as on dnd5e.

## What the module does not do on Black Flag

- No `mgc` property: Black Flag has no magical property to align, so the item is not modified.
- No spellbook section: Black Flag has no actor spellbook context hook, so the visibility requirements and
  the book button only change the stored activity data and nothing is filtered in the actor sheet.
- No attack/save override and no consumption scaling in the options dialog (see above).

## Entry options

![The entry options dialog on Black Flag](img/black-flag-options.png)

The dialog writes `activity.uses` (limited uses and recovery period), `activity.visibility`
(`requireAttunement`, `requireIdentification`, `requireMagic`) and
`activity.flags.magicitems.requireEquipped`. On Black Flag the last one is stored but not applied, because
there is no spellbook to filter.

## Embedded copies

The mechanism is the same as on dnd5e: every entry stores a snapshot of its document, `createItem` recreates
it in the `Magic Items: Embedded` folder when the original is missing, and the entry is repointed through
`system.spell.uuid`. Deleting a spell or a table used by a magic item stores a copy in the item, unless
**Keep a copy of deleted references** is off.

## Troubleshooting

| Symptom                                        | Check                                                                                                                                   |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| The configuration buttons are greyed out       | The sheet is in play mode: unlock it with the padlock in the title bar.                                                                 |
| The tab is missing on an item                  | The item type is one of the ten types listed above.                                                                                     |
| The charges do not change when a spell is cast | The entry must be used from the tab or the API, which spend the charges; a cast started from the Activities tab is native and does not. |
| The spell card is empty                        | The linked spell was deleted: the row reports the missing state, drop a replacement on it.                                              |
| The item is not destroyed at 0 charges         | **Destroy (target) at 0 charges** is on and the entry was used through the module.                                                      |

## See also

- [API and sheet integration](../api.md)
- [Magic Items on dnd5e](dnd5e.md)
- [Magic Items on Pathfinder 2e](pf2e.md)
