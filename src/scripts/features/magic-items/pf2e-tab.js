/**
 * Integrate the Magic Item tab into the PF2e item sheets.
 *
 * PF2e item sheets are ApplicationV1 sheets without parts, so the tab cannot be registered as a
 * sheet part: the section and its navigation entry are inserted into the sheet form on every
 * render and wired with the listeners shared with the activity sheets. The sheet submits its whole
 * form on change, so the module flags are stored by the sheet itself.
 * @module
 */

import { MODULE_ID, MODULE_PATH, translationKey } from "../../constants.js";
import { createMagicItem, MagicItem } from "../../domain/magic-item.js";
import { getSystemProfile } from "../../systems/current.js";
import { MagicItemTab } from "./tab.js";

/** Identifier shared by the inserted tab and its navigation entry. */
const TAB_ID = MODULE_ID;

/** Template rendered by the tab. */
const TEMPLATE = `${MODULE_PATH}/templates/magic-item-tab.hbs`;

/** Tab last activated through the navigation of each open sheet. */
const activeTabs = new WeakMap();

/**
 * Register and manage the Magic Item tab of the PF2e item sheets.
 */
export class Pf2eMagicItemTab {
  /**
   * Render the tab on every PF2e item sheet.
   * @returns {void}
   */
  static register() {
    if (getSystemProfile()?.engine !== "pf2e") return;

    Hooks.on("renderItemSheet", (app, element) => {
      void Pf2eMagicItemTab.onRender(app, element);
    });
  }

  /**
   * Insert the tab into a rendered item sheet and wire its controls.
   * @param {object} app The ApplicationV1 item sheet instance.
   * @param {HTMLElement|jQuery} element The rendered sheet element.
   * @returns {Promise<void>}
   */
  static async onRender(app, element) {
    const item = app.document ?? app.item;
    if (!MagicItem.supports(item) || !MagicItem.isAllowed()) return;

    const root = element instanceof HTMLElement ? element : element?.[0];
    const form = root?.querySelector?.("form") ?? root;
    const body = form?.querySelector?.(".sheet-body");
    const nav = form?.querySelector?.(".sheet-tabs .tabs") ?? form?.querySelector?.(".tabs");
    if (!body || !nav) return;

    // The sheet re-renders after every change, so the tab is rebuilt instead of being kept.
    for (const previous of form.querySelectorAll(`[data-tab="${TAB_ID}"]`)) previous.remove();

    const context = {
      ...MagicItemTab.buildContext(item),
      // PF2e reads the tabs of the sheet from the navigation container, which has no group.
      tab: { id: TAB_ID, group: "", cssClass: "" },
    };
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE, context);
    // A newer render may have replaced the form while the template was loading.
    if (!root.isConnected) return;

    const holder = root.ownerDocument.createElement("div");
    holder.innerHTML = content;
    const section = holder.querySelector(`section[data-tab="${TAB_ID}"]`);
    if (!section) return;

    nav.append(Pf2eMagicItemTab.#navLink(root.ownerDocument));
    body.append(section);
    Pf2eMagicItemTab.#trackActiveTab(app, nav);

    // Restore the tab the user was reading before the sheet re-rendered.
    if (activeTabs.get(app) === TAB_ID) app._tabs?.[0]?.activate(TAB_ID);

    if (app.isEditable === false) {
      MagicItemTab.disableInputs(section);
      return;
    }

    MagicItemTab.activateListeners({
      section,
      magicItem: createMagicItem(item),
      refresh: () => app.render(false),
    });
  }

  /**
   * Build the navigation entry of the tab.
   * @param {Document} document The document creating the element.
   * @returns {HTMLAnchorElement}
   */
  static #navLink(document) {
    const link = document.createElement("a");
    link.className = "list-row";
    link.dataset.tab = TAB_ID;
    link.textContent = game.i18n.localize(translationKey("TabLabel"));
    return link;
  }

  /**
   * Remember which tab the navigation activates, so a re-render can restore it.
   * @param {object} app The item sheet instance.
   * @param {HTMLElement} nav The navigation container of the sheet.
   * @returns {void}
   */
  static #trackActiveTab(app, nav) {
    if (nav.dataset.magicitemsTracked === "true") return;
    nav.dataset.magicitemsTracked = "true";
    nav.addEventListener("click", (event) => {
      const link = event.target.closest?.("[data-tab]");
      if (link) activeTabs.set(app, link.dataset.tab);
    });
  }
}
