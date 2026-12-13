/**
 * Integrate the Magic Item tab into the ApplicationV2 item sheets shipped by dnd5e 6.
 * @module
 */

import { MODULE_ID, MODULE_PATH, translationKey } from "../../constants.js";
import { createMagicItem, MagicItem } from "../../domain/magic-item.js";
import { getSystemProfile } from "../../systems/current.js";

/** Identifier shared by the sheet part and its tab. */
const PART_ID = MODULE_ID;

/** Template rendered by the sheet part. */
const TEMPLATE = `${MODULE_PATH}/templates/magic-item-tab.hbs`;

/** Template of the per-entry options dialog. */
const OPTIONS_TEMPLATE = `${MODULE_PATH}/templates/magic-item-options.hbs`;

/** Icon and label of every entry link state. */
const LINK_STATES = Object.freeze({
  compendium: { icon: "fa-book", label: "EntryLinkCompendium" },
  world: { icon: "fa-globe", label: "EntryLinkWorld" },
  embedded: { icon: "fa-box-archive", label: "EntryLinkEmbedded" },
  detached: { icon: "fa-scissors", label: "EntryLinkDetached" },
  missing: { icon: "fa-link-slash", label: "EntryLinkMissing" },
});

/** Tidy 5e Sheets API captured when the module announces readiness. */
let tidyApi;

/**
 * Build the context shared by the tab and the entry options dialog.
 * @param {object} entry The entry returned by {@link MagicItem#entries}.
 * @returns {object}
 */
function entryOptionsContext(entry) {
  const config = getSystemProfile()?.config() ?? {};
  return {
    entry,
    recoveryPeriods: config.recoveryPeriods ?? {},
    abilities: config.abilities ?? [],
    scalingModes: config.scalingModes ?? [],
    supportsChallenge: Boolean(config.supportsChallenge),
    supportsScaling: Boolean(config.supportsScaling),
  };
}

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
    const profile = getSystemProfile();
    if (profile?.engine !== "activities") return;

    for (const SheetClass of profile.sheetClasses()) {
      if (typeof SheetClass !== "function" || !SheetClass.PARTS || !Array.isArray(SheetClass.TABS)) continue;
      SheetClass.PARTS[PART_ID] = { ...profile.sheetPart(), template: TEMPLATE, scrollable: [""] };
      if (SheetClass.TABS.some((tab) => tab.tab === PART_ID)) continue;
      SheetClass.TABS.push({
        tab: PART_ID,
        label: translationKey("TabLabel"),
        /**
         * Show the tab on the items the module supports.
         * @param {object} [document] The item being rendered.
         * @returns {boolean}
         */
        condition(document) {
          const item = document ?? this?.document ?? this?.item;
          return MagicItem.supports(item) && MagicItem.isAllowed();
        },
      });
    }

    profile.registerSheetContext((sheet, partId, context) => MagicItemTab.prepareContext(sheet, partId, context));
    profile.registerSheetRender((app, element) => {
      // Tidy item sheets receive the same template through its own API, so the native part is skipped.
      if (tidyApi?.isTidy5eItemSheet?.(app)) return;
      MagicItemTab.onRender(app, element);
    });

    if (profile.id === "dnd5e") {
      Hooks.once("tidy5e-sheet.ready", (api) => {
        tidyApi = api;
      });
    }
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
    context.tab ??= { id: PART_ID, group: "primary", cssClass: "" };
    Object.assign(context, MagicItemTab.buildContext(sheet.document));
  }

  /**
   * Build the template context of the tab.
   * @param {object} item The item document.
   * @returns {object} Context exposing the `magicItem` root.
   */
  static buildContext(item) {
    const magicItem = createMagicItem(item);
    const config = magicItem.system.config();
    const recoveryPeriods = config.recoveryPeriods ?? {};
    return {
      magicItem: {
        config: magicItem.flags,
        destroyChecks: magicItem.destroyChecks,
        entries: magicItem.entries.map((entry) => {
          const link = LINK_STATES[entry.link] ?? LINK_STATES.missing;
          return {
            ...entry,
            linkIcon: link.icon,
            linkLabel: game.i18n.localize(translationKey(link.label)),
            linkClass: `magicitems-entry-link--${entry.link}`,
          };
        }),
        recoveryPeriods,
        recoveryTypes: config.recoveryTypes,
        // Systems without recovery periods and without detached copies hide the related controls.
        hasRecovery: Object.keys(recoveryPeriods).length > 0,
        supportsDetach: config.supportsDetach !== false,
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
    const section = root?.querySelector(`[data-application-part="${PART_ID}"]`);
    if (!section) return;

    const item = app.document ?? app.item;
    if (!MagicItem.supports(item)) return;

    if (app.isEditable === false) {
      MagicItemTab.disableInputs(section);
      return;
    }

    MagicItemTab.activateListeners({ app, section, magicItem: createMagicItem(item) });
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
      if (action === "magicitems-sync") {
        const { synced, orphaned, detached } = await magicItem.syncEntries();
        ui.notifications?.info(game.i18n.format(translationKey("SheetSyncResult"), { synced, orphaned, detached }));
        render();
        return;
      }
      if (action === "magicitems-detach-all") {
        const detached = await magicItem.detachEntries();
        ui.notifications?.info(game.i18n.format(translationKey("SheetDetachResult"), { detached }));
        render();
        return;
      }
      if (action === "magicitems-remove-all") {
        if (await MagicItemTab.confirmRemoveAll(magicItem)) await magicItem.clearEntries();
        render();
        return;
      }
      if (!entry) return;
      if (action === "magicitems-remove") await magicItem.removeEntry(entry);
      else if (action === "magicitems-spellbook") await magicItem.toggleSpellbook(entry);
      else if (action === "magicitems-embed") await magicItem.embedEntry(entry);
      else if (action === "magicitems-detach") await magicItem.detachEntry(entry);
      else if (action === "magicitems-options") await MagicItemTab.openEntryOptions(magicItem, entry);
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

    section.addEventListener("dragover", (event) => {
      event.preventDefault();
      const row = event.target.closest?.("[data-entry-id]") ?? null;
      for (const entry of section.querySelectorAll(".magicitems-entry")) {
        entry.classList.toggle("magicitems-entry--drop", entry === row);
      }
    });
    section.addEventListener("dragleave", () => {
      for (const entry of section.querySelectorAll(".magicitems-entry--drop")) {
        entry.classList.remove("magicitems-entry--drop");
      }
    });
    section.addEventListener("drop", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      for (const entry of section.querySelectorAll(".magicitems-entry--drop")) {
        entry.classList.remove("magicitems-entry--drop");
      }
      if (await MagicItemTab.onDrop({ event, magicItem })) render();
    });
  }

  /**
   * Open the options dialog of an activity entry.
   * @param {MagicItem} magicItem The magic item configuration.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<void>}
   */
  static async openEntryOptions(magicItem, entry) {
    if (entry.kind !== "activity") return;

    const content = await foundry.applications.handlebars.renderTemplate(OPTIONS_TEMPLATE, entryOptionsContext(entry));
    await foundry.applications.api.DialogV2.prompt({
      window: { title: game.i18n.format(translationKey("EntryOptionsTitle"), { name: entry.name }) },
      position: { width: 560 },
      content,
      ok: {
        label: magicItem.system.config().saveLabel,
        callback: (event, button) => MagicItemTab.saveEntryOptions(magicItem, entry, button),
      },
    });
  }

  /**
   * Store the values collected by the options dialog.
   * @param {MagicItem} magicItem The magic item configuration.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {HTMLElement} button The dialog button that submitted the form.
   * @returns {Promise<void>}
   */
  static async saveEntryOptions(magicItem, entry, button) {
    const root = button?.closest?.("dialog") ?? button?.closest?.(".application") ?? null;
    if (!root) return;

    const field = (name) => root.querySelector(`[name="${name}"]`);
    const value = (name) => field(name)?.value ?? "";
    const checked = (name) => Boolean(field(name)?.checked);

    await magicItem.setEntryUses(entry, { max: value("usesMax"), period: value("usesPeriod") });
    await magicItem.setEntryVisibility(entry, {
      attunement: checked("requireAttunement"),
      identification: checked("requireIdentification"),
      magic: checked("requireMagic"),
      equipped: checked("requireEquipped"),
    });
    if (entry.isSpell) {
      await magicItem.setEntryChallenge(entry, {
        ability: value("challengeAbility"),
        attack: value("challengeAttack"),
        save: value("challengeSave"),
        override: checked("challengeOverride"),
      });
    }
    await magicItem.setEntryScaling(entry, { mode: value("scalingMode"), formula: "" });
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
   * Add a dropped spell, feat or roll table to the magic item, or re-link the entry it was dropped on.
   * @param {object} params The drop parameters.
   * @param {DragEvent} params.event The drop event.
   * @param {MagicItem} params.magicItem The magic item configuration.
   * @returns {Promise<boolean>} Whether the item changed.
   */
  static async onDrop({ event, magicItem }) {
    if (!magicItem.enabled) return false;

    let data;
    try {
      data = JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch {
      return false;
    }

    const entity = data.uuid ? await fromUuid(data.uuid) : null;
    if (!entity) return false;

    const row = event.target.closest?.("[data-entry-id]");
    if (row) {
      const entry = magicItem.entries.find((candidate) => candidate.id === row.dataset.entryId);
      if (!entry) return false;
      if (await magicItem.relinkEntry(entry, entity)) return true;
      ui.notifications?.warn(game.i18n.localize(translationKey("EntryRelinkUnsupported")));
      return false;
    }

    return magicItem.addEntity(entity);
  }

  /**
   * Ask for confirmation before removing every entry of the item.
   * @param {MagicItem} magicItem The magic item configuration.
   * @returns {Promise<boolean>} Whether the entries should be removed.
   */
  static async confirmRemoveAll(magicItem) {
    return foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize(translationKey("SheetRemoveAllTitle")) },
      content: `<p>${game.i18n.format(translationKey("SheetRemoveAllConfirm"), { name: magicItem.item.name })}</p>`,
      modal: true,
      rejectClose: false,
    });
  }
}
