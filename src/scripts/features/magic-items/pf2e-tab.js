/**
 * Integrate the Magic Item section into the PF2e item sheets.
 *
 * PF2e item sheets are ApplicationV1 sheets without parts, so the tab cannot be registered as a
 * sheet part: the section is rendered from the shared template and appended to the sheet form on
 * every render, then wired with the same listeners used by the activity sheets.
 * @module
 */

import { MODULE_PATH } from "../../constants.js";
import { createMagicItem, MagicItem } from "../../domain/magic-item.js";
import { getSystemProfile } from "../../systems/current.js";
import { MagicItemTab } from "./tab.js";

/** Template rendered by the section. */
const TEMPLATE = `${MODULE_PATH}/templates/magic-item-tab.hbs`;

/** Class of the wrapper appended to the sheet form. */
const SECTION_CLASS = "magicitems-pf2e";

/**
 * Register and manage the Magic Item section of the PF2e item sheets.
 */
export class Pf2eMagicItemTab {
  /**
   * Render the section on every PF2e item sheet.
   * @returns {void}
   */
  static register() {
    if (getSystemProfile()?.engine !== "pf2e") return;

    Hooks.on("renderItemSheet", (app, element) => {
      void Pf2eMagicItemTab.onRender(app, element);
    });
  }

  /**
   * Append the section to a rendered item sheet and wire its controls.
   * @param {object} app The ApplicationV1 item sheet instance.
   * @param {HTMLElement|jQuery} element The rendered sheet element.
   * @returns {Promise<void>}
   */
  static async onRender(app, element) {
    const item = app.document ?? app.item;
    if (!MagicItem.supports(item) || !MagicItem.isAllowed()) return;

    const root = element instanceof HTMLElement ? element : element?.[0];
    const form = root?.querySelector?.("form") ?? root;
    if (!form) return;

    // The sheet re-renders after every change, so the section is rebuilt instead of being kept.
    for (const previous of form.querySelectorAll(`.${SECTION_CLASS}`)) previous.remove();

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE, MagicItemTab.buildContext(item));
    // A newer render may have replaced the form while the template was loading.
    if (!root.isConnected) return;

    const holder = root.ownerDocument.createElement("div");
    holder.innerHTML = content;
    const section = holder.querySelector(".magicitems-content");
    if (!section) return;

    const wrapper = root.ownerDocument.createElement("div");
    wrapper.className = SECTION_CLASS;
    wrapper.append(section);
    form.append(wrapper);

    if (app.isEditable === false) {
      MagicItemTab.disableInputs(section);
      return;
    }

    // PF2e sheets do not submit the whole form, so the module flags are written directly.
    section.addEventListener("change", (event) => {
      const field = event.target.closest?.("[name^='flags.magicitems.']");
      if (!field?.name) return;
      const value = field.type === "checkbox" ? field.checked : field.value;
      void item.update(foundry.utils.expandObject({ [field.name]: value }));
    });

    MagicItemTab.activateListeners({
      section,
      magicItem: createMagicItem(item),
      refresh: () => app.render(false),
    });
  }
}
