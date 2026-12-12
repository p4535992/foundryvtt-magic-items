/**
 * Bind the Magic Items runtime to item sheets and to the Tidy 5e Sheets item tab.
 * @module
 */

import { MODULE_ID, MODULE_PATH, translationKey } from "../constants.js";
import { MagicItem } from "../domain/magic-item.js";
import { MagicItemTab } from "../features/magic-items/tab.js";

/** Tidy 5e Sheets API captured when the module announces readiness. */
let tidyApi;

/**
 * Register the Magic Item tab on Tidy 5e Sheets item sheets.
 *
 * The sheet part registered by `MagicItemTab` only reaches the dnd5e item sheets, so Tidy item
 * sheets receive the same template through the Tidy API.
 * @returns {void}
 */
function registerTidyHooks() {
  Hooks.once("tidy5e-sheet.ready", (api) => {
    tidyApi = api;
    api.registerItemTab(
      new api.models.HandlebarsTab({
        title: game.i18n.localize(translationKey("TabLabel")),
        tabId: MODULE_ID,
        path: `${MODULE_PATH}/templates/magic-item-tab.hbs`,
        enabled: (context) => MagicItem.supports(context?.item ?? context?.document) && MagicItem.isAllowed(),
        getData: (context) => MagicItemTab.buildContext(context?.item ?? context?.document),
        onRender(params) {
          const section = (params.tabContentsElement ?? params.element)?.querySelector(".magicitems-content");
          if (!section) return;

          const item = params.app?.document ?? params.data?.item;
          if (!MagicItem.supports(item)) return;
          if (params.app?.isEditable === false) {
            MagicItemTab.disableInputs(section);
            return;
          }

          MagicItemTab.activateListeners({
            section,
            magicItem: new MagicItem(item),
            refresh: () => params.app?.render?.(),
          });
        },
      }),
    );
  });
}

/**
 * Wire the Magic Item tab of the native dnd5e item sheets.
 * @returns {void}
 */
function registerSheetHooks() {
  Hooks.on("renderItemSheet5e", (app, element) => {
    if (tidyApi?.isTidy5eItemSheet(app)) return;
    MagicItemTab.onRender(app, element);
  });
}

/**
 * Keep the `mgc` property aligned with the magic item flag.
 * @returns {void}
 */
function registerMagicPropertyHooks() {
  Hooks.on("preCreateItem", (item) => MagicItem.ensureMagical(item));
  Hooks.on("preUpdateItem", (item, changes) => MagicItem.ensureMagical(item, changes));
}

/**
 * Run the destruction check when a magic item activity spends its last charge.
 * @returns {void}
 */
function registerDestructionHooks() {
  Hooks.on("dnd5e.postUseActivity", (activity) => {
    const item = activity?.item;
    if (!item?.actor) return;

    // Cast activities run through the cached spell, which links back to the owning item.
    const cached = Boolean(item.getFlag("dnd5e", "cachedFor"));
    const owner = cached ? item.system?.linkedActivity?.item : item;
    if (!owner) return;

    const magicItem = new MagicItem(owner);
    if (!magicItem.enabled) return;

    const source = cached ? item.system.linkedActivity : activity;
    const targets = source?.consumption?.targets ?? [];
    if (!Array.from(targets).some((target) => target.type === "itemUses")) return;

    void magicItem.checkDestruction();
  });
}

/**
 * Register every Magic Items feature hook once.
 * @returns {void}
 */
export function registerFeatureHooks() {
  registerTidyHooks();
  registerSheetHooks();
  registerMagicPropertyHooks();
  registerDestructionHooks();
}
