/**
 * Bind the Magic Items runtime to item sheets and to the Tidy 5e Sheets item tab.
 * @module
 */

import { MODULE_ID, MODULE_PATH, translationKey } from "../constants.js";
import { MagicItem } from "../domain/magic-item.js";
import { MagicItemTab } from "../features/magic-items/tab.js";
import { logger } from "../logger.js";
import { SETTING_KEYS } from "../settings.js";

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
 * Hide the spellbook spells whose activity requires the owning item to be equipped.
 *
 * dnd5e enforces `activity.visibility` natively, but has no "requires equipped" requirement; the
 * module stores it in the activity flag and filters the prepared spellbook sections here.
 * @param {Record<string, object>} spellbook The prepared spellbook sections.
 * @returns {void}
 */
function filterSpellbook(spellbook) {
  for (const [key, section] of Object.entries(spellbook)) {
    if (!Array.isArray(section.items)) continue;
    section.items = section.items.filter((spell) => {
      const activity = spell.system?.linkedActivity;
      if (!activity?.flags?.[MODULE_ID]?.requireEquipped) return true;
      // A disabled item is a plain dnd5e item, so the module stops filtering its entries.
      if (!activity.item?.flags?.[MODULE_ID]?.enabled) return true;
      return activity.item?.system?.equipped === true;
    });
    if (key === "item" && !section.items.length) delete spellbook[key];
  }
}

/**
 * Apply the module visibility requirements to the actor spellbook.
 * @returns {void}
 */
function registerSpellbookHooks() {
  Hooks.on("dnd5e.prepareSheetContext", (sheet, _partId, context) => {
    if (sheet.document?.documentName !== "Actor") return;
    if (context?.spellbook) filterSpellbook(context.spellbook);
  });
}

/**
 * Recreate the embedded references of an imported item that no longer resolve.
 * @returns {void}
 */
function registerEmbeddedHooks() {
  Hooks.on("createItem", (item) => {
    if (!game.user?.isGM) return;
    if (!item.flags?.[MODULE_ID]?.enabled) return;
    new MagicItem(item)
      .materializeEmbedded()
      .then((created) => {
        if (created) logger.info(`Materialized ${created} embedded reference(s) for ${item.name}.`);
      })
      .catch((error) => logger.warn(`Could not materialize the embedded references of ${item.name}.`, error));
  });
}

/**
 * Snapshot a deleted document into the magic items that reference it.
 *
 * Without the snapshot a spell or a table deleted from the world (or from a compendium) would leave
 * every item that uses it with a broken reference, so the item keeps a copy and stays self-contained.
 * @param {object} document The deleted item or roll table.
 * @returns {void}
 */
function snapshotDeletedReferences(document) {
  if (!game.user?.isGM) return;
  if (!game.settings.get(MODULE_ID, SETTING_KEYS.autoEmbed)) return;

  MagicItem.snapshotReferences(document)
    .then((count) => {
      if (count) logger.info(`Embedded the reference to ${document.name} in ${count} item(s).`);
    })
    .catch((error) => logger.warn(`Could not embed the references to ${document.name}.`, error));
}

/**
 * Keep the items working when a referenced document disappears.
 * @returns {void}
 */
function registerOrphanHooks() {
  Hooks.on("deleteItem", snapshotDeletedReferences);
  Hooks.on("deleteRollTable", snapshotDeletedReferences);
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
  registerSpellbookHooks();
  registerEmbeddedHooks();
  registerOrphanHooks();
}
