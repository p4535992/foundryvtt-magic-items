/**
 * Describe the dnd5e system: native activities, native item uses and the `mgc` property.
 * @module
 */

import { MODULE_ID, translationKey } from "../constants.js";

/** Item types that can carry the magic item configuration. */
const ITEM_TYPES = Object.freeze(["weapon", "equipment", "consumable", "tool", "backpack", "feat"]);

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
 * System profile consumed by the domain, the item tab and the runtime hooks.
 *
 * A profile only describes the primitives of a game system: which items can carry the
 * configuration, where the charges live, which sheet classes receive the tab and which hooks fire
 * when an activity is used. The magic item logic itself stays system independent.
 */
export const dnd5eSystem = Object.freeze({
  id: "dnd5e",
  title: "D&D 5e",
  engine: "activities",
  itemTypes: ITEM_TYPES,
  tableIcon: "systems/dnd5e/icons/svg/dice/d20.svg",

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
    const abilities = globalThis.CONFIG?.DND5E?.abilities ?? {};
    return {
      recoveryPeriods: globalThis.CONFIG?.DND5E?.limitedUsePeriods?.recoveryOptions ?? {},
      recoveryTypes: [
        { value: "recoverAll", label: localize("DND5E.USES.Recovery.Type.RecoverAll") },
        { value: "loseAll", label: localize("DND5E.USES.Recovery.Type.LoseAll") },
        { value: "formula", label: localize("DND5E.USES.Recovery.Type.Formula") },
      ],
      abilities: [
        { value: "", label: localize(translationKey("EntryOptionsFlat")) },
        ...Object.entries(abilities).map(([value, { label }]) => ({ value, label })),
      ],
      scalingModes: [
        { value: "", label: localize("DND5E.CONSUMPTION.Scaling.None") },
        { value: "level", label: localize("DND5E.CONSUMPTION.Scaling.SlotLevel") },
      ],
      saveLabel: localize("DND5E.Save"),
      supportsDetach: true,
      supportsChallenge: true,
      supportsScaling: true,
    };
  },

  /**
   * Item sheet classes that receive the tab.
   * @returns {Function[]}
   */
  sheetClasses() {
    return [globalThis.dnd5e?.applications?.item?.ItemSheet5e, globalThis.dnd5e?.applications?.item?.ContainerSheet];
  },

  /**
   * Extra fields of the injected sheet part.
   * @returns {object}
   */
  sheetPart() {
    return {};
  },

  /** Hooks fired by the system; every hook receives the activity that was used. */
  hooks: Object.freeze({ afterUse: ["dnd5e.postUseActivity"], spellbook: "dnd5e.prepareSheetContext" }),

  /** Consumption target type that spends the uses of the item itself. */
  consumptionType: "itemUses",

  /**
   * Adapt entry data to the activity schema of the system before it is created.
   * @param {object} data Activity data built by the module.
   * @returns {object}
   */
  prepareActivity(data) {
    return data;
  },

  /**
   * Use an activity with the API of the running system.
   * @param {object} activity The activity to use.
   * @returns {Promise<void>}
   */
  async useActivity(activity) {
    await activity?.use();
  },

  /** Whether the system spends the charges of a Cast activity itself. */
  consumesCast: true,

  /**
   * Inject the tab context into the dnd5e item sheets.
   * @param {(sheet: object, partId: string, context: object) => void} handler
   * @returns {void}
   */
  registerSheetContext(handler) {
    Hooks.on("dnd5e.prepareSheetContext", handler);
  },

  /**
   * Run a callback whenever an item sheet renders.
   * @param {(app: object, element: HTMLElement) => void} handler
   * @returns {void}
   */
  registerSheetRender(handler) {
    Hooks.on("renderItemSheet5e", handler);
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
   * Ensure a physical magic item carries the `mgc` property.
   *
   * dnd5e only lists the cast activities of an item in the actor spellbook, and only keeps them
   * usable, while `system.magicAvailable` is true, which for physical items requires `mgc`.
   * @param {object} item The item document being created or updated.
   * @param {object} [changes] The update data, mutated in place; omitted while creating.
   * @returns {void}
   */
  ensureMagical(item, changes) {
    const enabled = changes
      ? (foundry.utils.getProperty(changes, `flags.${MODULE_ID}.enabled`) ?? item.flags?.[MODULE_ID]?.enabled)
      : item.flags?.[MODULE_ID]?.enabled;
    if (!enabled) return;

    const properties = item.system?.properties;
    if (!(properties instanceof Set) || !item.system.validProperties?.has?.("mgc")) return;

    const incoming = changes ? foundry.utils.getProperty(changes, "system.properties") : null;
    const next = new Set(incoming instanceof Set ? incoming : (incoming ?? properties));
    if (next.has("mgc")) return;

    next.add("mgc");
    const value = Array.from(next);
    if (changes) foundry.utils.setProperty(changes, "system.properties", value);
    else item.updateSource({ "system.properties": value });
  },

  /**
   * Read the activity a cached spell was created for.
   * @param {object} item The cached spell item.
   * @returns {object|null}
   */
  cachedActivity(item) {
    return item?.system?.linkedActivity ?? null;
  },
});
