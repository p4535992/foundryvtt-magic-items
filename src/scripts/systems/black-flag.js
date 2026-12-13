/**
 * Describe the Black Flag system: activities and item uses with the same shape as dnd5e.
 *
 * Black Flag is built on the same activity model as dnd5e 6, so the domain, the tab and the
 * runtime hooks are shared; only the configuration, the sheet classes and the hook names differ.
 * @module
 */

import { MODULE_ID, translationKey } from "../constants.js";

/** Item types that can carry the magic item configuration. */
const ITEM_TYPES = Object.freeze([
  "ammunition",
  "armor",
  "consumable",
  "container",
  "feature",
  "gear",
  "sundry",
  "talent",
  "tool",
  "weapon",
]);

/**
 * Localize a system key, falling back to its last segment when the system does not provide it.
 * @param {string} key
 * @returns {string}
 */
function localize(key) {
  const label = game.i18n.localize(key);
  return label === key ? key.split(".").at(-1) : label;
}

/**
 * Read the ability options of the system, tolerating the shapes used by the installed version.
 * @returns {object[]}
 */
function abilityOptions() {
  const abilities = globalThis.CONFIG?.BlackFlag?.abilities ?? {};
  return Object.entries(abilities).map(([value, ability]) => ({
    value,
    label: ability?.label ?? ability?.abbreviation ?? value,
  }));
}

/**
 * System profile consumed by the domain, the item tab and the runtime hooks.
 */
export const blackFlagSystem = Object.freeze({
  id: "black-flag",
  title: "Black Flag",
  engine: "activities",
  itemTypes: ITEM_TYPES,
  tableIcon: "icons/svg/d20-grey.svg",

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
   * @returns {{recoveryPeriods: Record<string, string>, recoveryTypes: object[], abilities: object[], scalingModes: object[], saveLabel: string, supportsDetach: boolean}}
   */
  config() {
    return {
      recoveryPeriods: globalThis.CONFIG?.BlackFlag?.recoveryPeriods?.localized ?? {},
      recoveryTypes: [
        { value: "recoverAll", label: localize("BF.Recovery.Type.RecoverAll") },
        { value: "loseAll", label: localize("BF.Recovery.Type.LoseAll") },
        { value: "formula", label: localize("BF.Recovery.Type.Formula") },
      ],
      abilities: [{ value: "", label: localize(translationKey("EntryOptionsFlat")) }, ...abilityOptions()],
      scalingModes: [],
      saveLabel: localize("BF.Save"),
      supportsDetach: true,
      // Black Flag stores numeric attack and save modifiers and scales consumption by amount.
      supportsChallenge: false,
      supportsScaling: false,
    };
  },

  /**
   * Item sheet classes that receive the tab.
   * @returns {Function[]}
   */
  sheetClasses() {
    const sheets = globalThis.BlackFlag?.applications?.item ?? {};
    return [
      sheets.EquipmentSheet,
      sheets.ContainerSheet,
      sheets.FeatureSheet,
      sheets.SpellSheet,
      sheets.ConceptSheet,
      sheets.CurrencySheet,
    ];
  },

  /**
   * Extra fields of the injected sheet part.
   *
   * Black Flag renders every tab part inside the shared sheet body container.
   * @returns {object}
   */
  sheetPart() {
    return { container: { id: "sheet-body" } };
  },

  /**
   * Hooks fired by the system; every hook receives the activity that was used.
   *
   * A Cast activity delegates to the cached spell and only fires `postUseLinkedSpell`, while every
   * other activity fires `postActivateActivity`, so the destruction check listens to both.
   */
  hooks: Object.freeze({
    afterUse: ["blackFlag.postActivateActivity", "blackFlag.postUseLinkedSpell"],
    spellbook: null,
  }),

  /**
   * Consumption target type that spends the uses of the item itself.
   *
   * Black Flag names the dnd5e `itemUses` target `item`, and an unknown target type throws when the
   * activity is activated, so the builder and the destruction hook read it from this profile.
   */
  consumptionType: "item",

  /**
   * Adapt entry data to the activity schema of the system before it is created.
   *
   * Black Flag stores the linked spell as `spell.circle` with numeric `challenge` values, and names
   * the spell components `verbal`, `somatic` and `material`; the dnd5e shape is rejected and the
   * `spell` block is dropped, which leaves a Cast activity without a spell.
   * @param {object} data Activity data built by the module.
   * @returns {object}
   */
  prepareActivity(data) {
    if (!data?.spell) return data;
    const { spell, ...rest } = data;
    return {
      ...rest,
      system: {
        spell: {
          ability: spell.ability ?? "",
          challenge: { attack: null, save: null, override: false },
          circle: Number(spell.level ?? 0),
          properties: ["verbal", "somatic", "material"],
          spellbook: spell.spellbook ?? true,
          uuid: spell.uuid,
        },
      },
    };
  },

  /**
   * Use an activity with the API of the running system.
   *
   * Black Flag has no `Activity#use`: an activity is activated, and a Cast activity delegates to the
   * cached spell without spending the charges of the item it belongs to.
   * @param {object} activity The activity to use.
   * @returns {Promise<void>}
   */
  async useActivity(activity) {
    await activity?.activate();
  },

  /** Black Flag never spends the charges of a Cast activity, so the module does it. */
  consumesCast: false,

  /**
   * Inject the tab context into the system sheets.
   *
   * Black Flag has no part-context hook, so the shared item sheet class is wrapped once: the
   * wrapper adds the magic item context to the part it renders and leaves every other part alone.
   * @param {(sheet: object, partId: string, context: object) => void} handler
   * @returns {void}
   */
  registerSheetContext(handler) {
    const Sheet = globalThis.BlackFlag?.applications?.item?.BaseItemSheet;
    const prepare = Sheet?.prototype?._preparePartContext;
    if (typeof prepare !== "function" || prepare[`${MODULE_ID}Wrapped`]) return;

    /**
     * Add the magic item context to the part being prepared.
     * @param {string} partId
     * @param {object} context
     * @param {object} options
     * @returns {Promise<object>}
     */
    async function preparePartContext(partId, context, options) {
      const prepared = await prepare.call(this, partId, context, options);
      handler(this, partId, prepared ?? context);
      return prepared;
    }
    preparePartContext[`${MODULE_ID}Wrapped`] = true;
    Sheet.prototype._preparePartContext = preparePartContext;
  },

  /**
   * Run a callback whenever an item sheet renders.
   *
   * Black Flag item sheets are ApplicationV2: Foundry fires one `render<Class>` hook per class of the
   * inheritance chain (`renderBaseItemSheet` for the shared item sheet) and never the
   * ApplicationV1 `renderItemSheet`, which would leave the tab without its listeners.
   * @param {(app: object, element: HTMLElement) => void} handler
   * @returns {void}
   */
  registerSheetRender(handler) {
    Hooks.on("renderBaseItemSheet", handler);
  },

  /**
   * Read the level of a spell.
   * @param {object} spell The spell item.
   * @returns {number}
   */
  spellLevel(spell) {
    return Number(spell?.system?.level ?? 0);
  },

  /**
   * Black Flag has no `mgc` property, so nothing has to be aligned.
   * @returns {void}
   */
  ensureMagical() {},

  /**
   * Read the activity a cached spell was created for.
   * @param {object} item The cached spell item.
   * @returns {object|null}
   */
  cachedActivity(item) {
    return item?.system?.linkedActivity ?? null;
  },
});
