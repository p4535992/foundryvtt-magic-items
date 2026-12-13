/**
 * Describe the Pathfinder 2e system.
 *
 * PF2e has no activities: an item grants a spell by embedding it (`system.spell` on scrolls,
 * wands and spell gems) and spends `system.uses`. The module maps its entries on those native
 * primitives, so a PF2e magic item behaves like a PF2e consumable.
 * @module
 */

import { translationKey } from "../constants.js";

/** Item types that can carry the magic item configuration. */
const ITEM_TYPES = Object.freeze([
  "ammo",
  "armor",
  "backpack",
  "book",
  "consumable",
  "equipment",
  "feat",
  "kit",
  "melee",
  "shield",
  "treasure",
  "weapon",
]);

/** Consumable categories that natively embed a spell. */
const NATIVE_SPELL_CATEGORIES = Object.freeze(["scroll", "wand", "spell-gem"]);

/**
 * System profile consumed by the domain, the item tab and the runtime hooks.
 */
export const pf2eSystem = Object.freeze({
  id: "pf2e",
  title: "Pathfinder 2e",
  engine: "pf2e",
  itemTypes: ITEM_TYPES,
  tableIcon: "icons/svg/d20-grey.svg",
  nativeSpellCategories: NATIVE_SPELL_CATEGORIES,

  /**
   * Test whether an item type can carry the magic item configuration.
   * @param {object} document The candidate document.
   * @returns {boolean}
   */
  supports(document) {
    return ITEM_TYPES.includes(document?.type);
  },

  /**
   * Options offered by the tab and by the entry dialog.
   *
   * PF2e has no recovery periods, no consumption scaling and no detached copies, so the tab hides
   * those controls.
   * @returns {{recoveryPeriods: Record<string, string>, recoveryTypes: object[], abilities: object[], scalingModes: object[], saveLabel: string, supportsDetach: boolean}}
   */
  config() {
    return {
      recoveryPeriods: {},
      recoveryTypes: [],
      abilities: [{ value: "", label: game.i18n.localize(translationKey("EntryOptionsFlat")) }],
      scalingModes: [],
      saveLabel: game.i18n.localize(translationKey("SheetSave")),
      supportsDetach: false,
      supportsChallenge: false,
      supportsScaling: false,
    };
  },

  /**
   * PF2e item sheets are ApplicationV1 sheets without parts, so the tab inserts its own section.
   * @returns {Function[]}
   */
  sheetClasses() {
    return [];
  },

  /** PF2e has no activities, so it fires no activity hook. */
  hooks: Object.freeze({ afterUse: [], spellbook: null }),

  /** PF2e has no activities, so it has no consumption target type. */
  consumptionType: null,

  /**
   * PF2e has no activities, so entry data is never adapted.
   * @param {object} data Activity data built by the module.
   * @returns {object}
   */
  prepareActivity(data) {
    return data;
  },

  /**
   * PF2e has no activities; the PF2e domain class runs the native consumable instead.
   * @returns {Promise<void>}
   */
  async useActivity() {},

  /** PF2e has no activities, so it never spends charges on a Cast activity. */
  consumesCast: false,

  /**
   * PF2e has no part-context hook; the tab builds its own context.
   * @returns {void}
   */
  registerSheetContext() {},

  /**
   * Run a callback whenever an item sheet renders.
   * @param {(app: object, element: HTMLElement) => void} handler
   * @returns {void}
   */
  registerSheetRender(handler) {
    Hooks.on("renderItemSheet", handler);
  },

  /**
   * Read the rank of a spell.
   * @param {object} spell The spell item.
   * @returns {number}
   */
  spellLevel(spell) {
    return Number(spell?.system?.level?.value ?? spell?.rank ?? 0);
  },

  /**
   * PF2e has no `mgc` property, so nothing has to be aligned.
   * @returns {void}
   */
  ensureMagical() {},

  /**
   * PF2e spells are not cached on the actor, so there is no linked activity.
   * @returns {null}
   */
  cachedActivity() {
    return null;
  },

  /**
   * Whether a consumable can embed its spell natively.
   * @param {object} item The item document.
   * @returns {boolean}
   */
  canEmbedSpell(item) {
    return item?.type === "consumable" && NATIVE_SPELL_CATEGORIES.includes(item.system?.category);
  },
});
