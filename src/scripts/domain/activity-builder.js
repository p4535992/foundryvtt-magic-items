/**
 * Build native dnd5e activities from the documents dropped on a magic item.
 * @module
 */

import { MODULE_ID } from "../constants.js";
import { getSystemProfile } from "../systems/current.js";

/** Components copied from a spell into the cast activity. */
const SPELL_COMPONENTS = Object.freeze(["vocal", "somatic", "material"]);

/**
 * Consumption target type that spends the uses of the item itself.
 *
 * dnd5e calls it `itemUses`, Black Flag calls it `item`; an unknown type throws when the activity is
 * activated, so the value always comes from the running profile.
 * @returns {string}
 */
function consumptionType() {
  return getSystemProfile()?.consumptionType ?? "itemUses";
}

/**
 * Build the consumption block shared by every magic item entry.
 * @param {string} cost Charges consumed by a single use.
 * @returns {object}
 */
function consumption(cost) {
  return {
    spellSlot: false,
    scaling: { allowed: false, max: "" },
    targets: [
      {
        type: consumptionType(),
        target: "",
        value: String(cost ?? "1"),
        scaling: { mode: "", formula: "" },
      },
    ],
  };
}

/**
 * Build the flags identifying an activity as a magic item entry.
 * @param {string} sourceUuid UUID of the dropped document.
 * @returns {object}
 */
function entryFlags(sourceUuid) {
  return { [MODULE_ID]: { entry: true, sourceUuid } };
}

/**
 * Build a Cast activity referencing a spell.
 * @param {object} spell The spell item.
 * @param {{cost?: string}} [options]
 * @returns {object} Data accepted by `Item5e#createActivity`.
 */
export function buildCastActivity(spell, { cost = "1" } = {}) {
  const properties = Array.from(spell.system?.properties ?? []).filter((property) =>
    SPELL_COMPONENTS.includes(property),
  );
  return {
    name: spell.name,
    img: spell.img,
    type: "cast",
    activation: { type: "", value: null, condition: "", override: false },
    consumption: consumption(cost),
    duration: { units: "inst", concentration: false, override: false },
    range: { units: "self", override: false },
    target: { prompt: true, override: false },
    uses: { spent: 0, max: "", recovery: [] },
    visibility: {
      requireAttunement: false,
      requireIdentification: false,
      requireMagic: true,
      level: { min: null, max: null },
    },
    spell: {
      ability: "",
      challenge: { attack: "", save: "", override: false },
      level: Number(spell.system?.level ?? 0),
      properties: properties.length ? properties : [...SPELL_COMPONENTS],
      spellbook: true,
      uuid: spell.uuid,
    },
    flags: entryFlags(spell.uuid),
  };
}

/**
 * Build a generic Utility activity carrying the feat description.
 * @param {object} feat The feat item.
 * @param {string} cost Charges consumed by a single use.
 * @returns {object}
 */
function buildUtilityActivity(feat, cost) {
  return {
    name: feat.name,
    img: feat.img,
    type: "utility",
    activation: { type: "", value: null, condition: "", override: false },
    consumption: consumption(cost),
    description: { chatFlavor: "", value: feat.system?.description?.value ?? "" },
    duration: { units: "inst", concentration: false, override: false },
    range: { units: "self", override: false },
    target: { prompt: true, override: false },
    uses: { spent: 0, max: "", recovery: [] },
    roll: { formula: "", name: "", prompt: false, visible: false },
    flags: entryFlags(feat.uuid),
  };
}

/**
 * Build the activities representing a feat on a magic item.
 *
 * The feat's own activities are cloned so the item keeps the original mechanics; a
 * Utility activity carrying the description is used when the feat defines none.
 * @param {object} feat The feat item.
 * @param {{cost?: string}} [options]
 * @returns {object[]} Data accepted by `Item5e#createActivity`.
 */
export function buildFeatActivities(feat, { cost = "1" } = {}) {
  const activities = feat.system?.activities?.contents ?? [];
  if (!activities.length) return [buildUtilityActivity(feat, cost)];

  return activities.map((activity) => {
    const data = activity.toObject();
    delete data._id;
    delete data.sort;
    data.consumption = consumption(cost);
    data.flags = { ...(data.flags ?? {}), ...entryFlags(feat.uuid) };
    return data;
  });
}
