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
  version: "4.1.6",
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

| Data                                | Location                                                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Spell entry                         | `system.activities.<id>` of type `cast`, carrying `spell.uuid`, `spell.spellbook` and `consumption.targets[0].type = "itemUses"`. |
| Feat entry                          | The feat's own activities cloned onto the item with the same `itemUses` consumption.                                              |
| Roll table entry                    | `flags.magicitems.tables`, an array of `{uuid, name, img, usage, cost}`.                                                          |
| Charges                             | `system.uses.max`, `system.uses.spent` and `system.uses.recovery`.                                                                |
| Activation, sorting and destruction | `flags.magicitems.enabled`, `equipped`, `attuned`, `sorting`, `destroy`, `destroyCheck`, `destroyDC`, `destroyFlavorText`.        |

Entries created through the tab carry `flags.magicitems.entry` and `flags.magicitems.sourceUuid`,
which is how the tab lists them without touching activities created by hand.

```js
const item = actor.items.getName("Staff of Power");
await item.system.activities.getName("Fireball").use();
```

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

share the same pending render.
