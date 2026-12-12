/**
 * Integrate the Magic Item tab into the ApplicationV2 item sheets shipped by dnd5e 6.
 * @module
 */

import { MODULE_ID, MODULE_PATH, translationKey } from "../../constants.js";
import { MagicItem } from "../../domain/magic-item.js";

/** Identifier shared by the sheet part and its tab. */
const PART_ID = MODULE_ID;

/** Template rendered by the sheet part. */
const TEMPLATE = `${MODULE_PATH}/templates/magic-item-tab.hbs`;

/**
 * Register and manage the Magic Item tab of the dnd5e item sheets.
 */
export class MagicItemTab {
  /**
   * Identifier of the injected sheet part.
   * @returns {string}
   */
  static get PART_ID() {
    return PART_ID;
  }

  /**
   * Register the sheet part, its tab entry and the part context hook.
   * @returns {void}
   */
  static register() {
    const sheets = [
      globalThis.dnd5e?.applications?.item?.ItemSheet5e,
      globalThis.dnd5e?.applications?.item?.ContainerSheet,
    ].filter((SheetClass) => typeof SheetClass === "function" && SheetClass.PARTS && Array.isArray(SheetClass.TABS));

    for (const SheetClass of sheets) {
      SheetClass.PARTS[PART_ID] = { template: TEMPLATE, scrollable: [""] };
      if (SheetClass.TABS.some((tab) => tab.tab === PART_ID)) continue;
      SheetClass.TABS.push({
        tab: PART_ID,
        label: translationKey("TabLabel"),
        condition: (document) => MagicItem.supports(document) && MagicItem.isAllowed(),
      });
    }

    Hooks.on("dnd5e.prepareSheetContext", MagicItemTab.prepareContext);
  }

  /**
   * Add the magic item configuration to the context of the injected part.
   * @param {object} sheet The primary sheet being rendered.
   * @param {string} partId The identifier of the part being prepared.
   * @param {object} context The part context, mutated in place.
   * @returns {void}
   */
  static prepareContext(sheet, partId, context) {
    if (partId !== PART_ID) return;
    Object.assign(context, MagicItemTab.buildContext(sheet.document));
  }

  /**
   * Build the template context of the tab.
   * @param {object} item The item document.
   * @returns {object} Context exposing the `magicItem` root.
   */
  static buildContext(item) {
    const magicItem = new MagicItem(item);
    return {
      magicItem: {
        config: magicItem.flags,
        destroyChecks: magicItem.destroyChecks,
        entries: magicItem.entries,
        recoveryPeriods: CONFIG.DND5E.limitedUsePeriods.recoveryOptions,
        recoveryTypes: [
          { value: "recoverAll", label: game.i18n.localize("DND5E.USES.Recovery.Type.RecoverAll") },
          { value: "loseAll", label: game.i18n.localize("DND5E.USES.Recovery.Type.LoseAll") },
          { value: "formula", label: game.i18n.localize("DND5E.USES.Recovery.Type.Formula") },
        ],
        sortingOptions: magicItem.sortingOptions,
        tableUsages: magicItem.tableUsages,
        uses: magicItem.uses,
      },
    };
  }

  /**
   * Wire the tab controls of a rendered item sheet.
   * @param {object} app The ApplicationV2 item sheet instance.
   * @param {HTMLElement|jQuery} element The rendered sheet element.
   * @returns {void}
   */
  static onRender(app, element) {
    const root = element instanceof HTMLElement ? element : element?.[0];
    const section = root?.querySelector(`section[data-application-part="${PART_ID}"]`);
    if (!section) return;

    const item = app.document ?? app.item;
    if (!MagicItem.supports(item)) return;

    if (app.isEditable === false) {
      MagicItemTab.disableInputs(section);
      return;
    }

    MagicItemTab.activateListeners({ app, section, magicItem: new MagicItem(item) });
  }

  /**
   * Wire the tab controls to the item activities and flags.
   * @param {object} params The listener parameters.
   * @param {object} [params.app] The item sheet instance, re-rendered after each change.
   * @param {HTMLElement} params.section The tab section element.
   * @param {MagicItem} params.magicItem The magic item configuration.
   * @param {Function} [params.refresh] Render callback replacing the default `app.render()`.
   * @returns {void}
   */
  static activateListeners({ app, section, magicItem, refresh }) {
    /**
     * Resolve the entry owning an element.
     * @param {HTMLElement} element
     * @returns {object|undefined}
     */
    const entryOf = (element) => {
      const id = element.closest("[data-entry-id]")?.dataset.entryId;
      return magicItem.entries.find((entry) => entry.id === id);
    };

    const render = refresh ?? (() => app?.render?.());

    section.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      event.preventDefault();

      const action = button.dataset.action;
      const entry = entryOf(button);

      if (action === "magicitems-use") {
        if (entry) await magicItem.use(entry);
        return;
      }
      if (action === "magicitems-charges") {
        await magicItem.changeCharges(Number(button.dataset.amount ?? 1));
        render();
        return;
      }
      if (!entry) return;
      if (action === "magicitems-remove") await magicItem.removeEntry(entry);
      else if (action === "magicitems-spellbook") await magicItem.toggleSpellbook(entry);
      else return;

      render();
    });

    section.addEventListener("change", async (event) => {
      const usesMax = event.target.closest("[data-uses-max]");
      if (usesMax) {
        await magicItem.setUsesMax(usesMax.value);
        render();
        return;
      }

      const period = event.target.closest("[data-uses-period]");
      if (period) {
        await magicItem.setRecovery({ period: period.value });
        render();
        return;
      }

      const type = event.target.closest("[data-uses-type]");
      if (type) {
        await magicItem.setRecovery({ type: type.value });
        render();
        return;
      }

      const formula = event.target.closest("[data-uses-formula]");
      if (formula) {
        await magicItem.setRecovery({ formula: formula.value });
        render();
        return;
      }

      const cost = event.target.closest("[data-entry-cost]");
      if (cost) {
        const entry = entryOf(cost);
        if (entry) await magicItem.setEntryCost(entry, cost.value);
        render();
        return;
      }

      const usage = event.target.closest("[data-entry-usage]");
      if (usage) {
        const entry = entryOf(usage);
        if (entry) await magicItem.setTableUsage(entry, usage.value);
        render();
      }
    });

    section.addEventListener("dragover", (event) => event.preventDefault());
    section.addEventListener("drop", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (await MagicItemTab.onDrop({ event, magicItem })) render();
    });
  }

  /**
   * Disable every control of a read-only tab.
   * @param {HTMLElement} section The tab section element.
   * @returns {void}
   */
  static disableInputs(section) {
    for (const control of section.querySelectorAll("input, select, textarea, button")) {
      control.disabled = true;
    }
  }

  /**
   * Add a dropped spell, feat or roll table to the magic item.
   * @param {object} params The drop parameters.
   * @param {DragEvent} params.event The drop event.
   * @param {MagicItem} params.magicItem The magic item configuration.
   * @returns {Promise<boolean>} Whether an entry was added.
   */
  static async onDrop({ event, magicItem }) {
    let data;
    try {
      data = JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch {
      return false;
    }

    const entity = data.uuid ? await fromUuid(data.uuid) : null;
    return magicItem.addEntity(entity);
  }
}
