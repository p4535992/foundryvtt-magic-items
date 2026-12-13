# Magic Items per system

The module keeps one code path for the magic item logic and describes each game system with a small profile
(`src/scripts/systems/`). These pages are the operator guides for the three supported systems: what the tab
writes into the native documents, what the module does on its own, and what to check when a control does not
behave as expected.

| Page                           | System            | Engine       | Verified with                 |
| ------------------------------ | ----------------- | ------------ | ----------------------------- |
| [dnd5e.md](dnd5e.md)           | D&D 5e 6.x        | `activities` | dnd5e 6.1.2 on Foundry 14.371 |
| [black-flag.md](black-flag.md) | Black Flag 3.x    | `activities` | Black Flag 3.0.079            |
| [pf2e.md](pf2e.md)             | Pathfinder 2e 8.x | `pf2e`       | PF2e 8.7.2                    |

## Feature matrix

| Feature                                            | dnd5e | Black Flag | PF2e |
| -------------------------------------------------- | :---: | :--------: | :--: |
| Tab on the native item sheet                       |  yes  |    yes     | yes  |
| Native `cast` activities as entries                |  yes  |    yes     |  no  |
| Spell embedded in the item (`system.spell`)        |  no   |     no     | yes  |
| Charges as the native `system.uses`                |  yes  |    yes     | yes  |
| Recovery period and type in the tab                |  yes  |    yes     |  no  |
| Roll table entries                                 |  yes  |    yes     | yes  |
| Per-entry options dialog                           |  yes  |    yes     |  no  |
| Attack/save override and consumption scaling       |  yes  |     no     |  no  |
| Visibility requirements applied to the spellbook   |  yes  |     no     |  no  |
| Destruction check at 0 charges                     |  yes  |    yes     |  no  |
| The module spends the charges of a cast entry      |  no   |    yes     |  no  |
| Embedded copies and `Magic Items: Embedded` folder |  yes  |    yes     |  no  |
| Detach and re-link of the copies                   |  yes  |    yes     |  no  |

## Screenshots

Every screenshot in these pages was captured from the smoke scenarios of the module lab, on a real Foundry
installation with the released build of the module:

| Image                                                | Scenario                              |
| ---------------------------------------------------- | ------------------------------------- |
| [dnd5e-tab.png](img/dnd5e-tab.png)                   | `magicitems/dnd5e/tab_entries`        |
| [dnd5e-options.png](img/dnd5e-options.png)           | `magicitems/dnd5e/entry_options`      |
| [black-flag-tab.png](img/black-flag-tab.png)         | `magicitems/black-flag/tab_entries`   |
| [black-flag-options.png](img/black-flag-options.png) | `magicitems/black-flag/entry_options` |
| [pf2e-entries.png](img/pf2e-entries.png)             | `magicitems/pf2e/entry_links`         |

## See also

- [API and sheet integration](../api.md)
- [Module README](../../README.md)
- [Changelog](../../CHANGELOG.md)
