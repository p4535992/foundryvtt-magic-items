/**
 * Exercise the system profiles: profile resolution, activity building and the domain paths that
 * differ between the activity engine (dnd5e, Black Flag) and PF2e.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";
import { MODULE_ID } from "../src/scripts/constants.js";
import { buildCastActivity, buildFeatActivities } from "../src/scripts/domain/activity-builder.js";
import { MagicItem } from "../src/scripts/domain/magic-item.js";
import { Pf2eMagicItem } from "../src/scripts/domain/pf2e-magic-item.js";
import { blackFlagSystem } from "../src/scripts/systems/black-flag.js";
import {
  getSystemId,
  getSystemProfile,
  isSupportedSystem,
  SUPPORTED_SYSTEMS,
  supportsItem,
} from "../src/scripts/systems/current.js";
import { dnd5eSystem } from "../src/scripts/systems/dnd5e.js";
import { pf2eSystem } from "../src/scripts/systems/pf2e.js";

/**
 * Install the Foundry globals used by the profiles and restore them afterwards.
 * @param {import("node:test").TestContext} t
 * @param {string|null} systemId Identifier of the running system, `null` before init.
 * @param {{uuidDocuments?: Record<string, object>, dialog?: () => Promise<boolean>}} [options]
 * @returns {{messages: object[]}}
 */
function installWorld(t, systemId, { uuidDocuments = {}, dialog = null } = {}) {
  const previous = {
    game: globalThis.game,
    foundry: globalThis.foundry,
    fromUuid: globalThis.fromUuid,
    fromUuidSync: globalThis.fromUuidSync,
    ChatMessage: globalThis.ChatMessage,
    Roll: globalThis.Roll,
    clamp: Math.clamp,
  };
  const messages = [];
  globalThis.game = {
    i18n: { lang: "en", localize: (key) => key },
    folders: [],
    ...(systemId ? { system: { id: systemId } } : {}),
  };
  globalThis.foundry = {
    utils: {
      mergeObject: (target, source, { inplace = true } = {}) => {
        const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
        const merged = inplace ? target : structuredClone(target);
        for (const [key, value] of Object.entries(source)) {
          merged[key] =
            isPlainObject(value) && isPlainObject(merged[key])
              ? globalThis.foundry.utils.mergeObject(merged[key], value, { inplace })
              : structuredClone(value);
        }
        return merged;
      },
      deepClone: (value) => structuredClone(value),
      randomID: () => "generated",
      getProperty: (object, path) =>
        path.split(".").reduce((current, key) => (current === undefined ? undefined : current[key]), object),
      setProperty: (object, path, value) => {
        const keys = path.split(".");
        const last = keys.pop();
        const target = keys.reduce((current, key) => (current[key] ??= {}), object);
        target[last] = value;
        return true;
      },
    },
    applications: {
      api: { DialogV2: { confirm: dialog ?? (async () => true) } },
      ux: { TextEditor: { implementation: { enrichHTML: async (html) => html } } },
    },
  };
  globalThis.fromUuid = async (uuid) => uuidDocuments[uuid] ?? null;
  globalThis.fromUuidSync = (uuid) => uuidDocuments[uuid] ?? null;
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ actor: actor?.id ?? null }),
    async create(data) {
      messages.push(data);
      return data;
    },
  };
  globalThis.Roll = class {
    constructor(formula) {
      this.formula = formula;
      this.total = 1;
    }

    async evaluate() {
      return this;
    }

    async toMessage(data) {
      messages.push(data);
      return data;
    }
  };
  Math.clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (key === "clamp") {
        if (value === undefined) delete Math.clamp;
        else Math.clamp = value;
        continue;
      }
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  return { messages };
}

/**
 * Build item uses with the derived `value` the systems expose.
 * @param {{max?: string, spent?: number, recovery?: object[]}} [options]
 * @returns {object}
 */
function createUses({ max = "3", spent = 0, recovery = [] } = {}) {
  return {
    max,
    spent,
    recovery,
    get value() {
      return Math.max((Number(this.max) || 0) - Number(this.spent ?? 0), 0);
    },
  };
}

/**
 * Build a Foundry-like activity collection: lookups by id and iteration over the values.
 * @param {object[]} activities
 * @returns {object}
 */
function createActivityCollection(activities) {
  const entries = new Map(activities.map((activity) => [activity.id, activity]));
  return {
    get: (id) => entries.get(id),
    get size() {
      return entries.size;
    },
    [Symbol.iterator]: () => entries.values(),
  };
}

/**
 * Build an activity stand-in with the shape of the running system.
 * @param {object} [options]
 * @returns {object}
 */
function createActivity({
  id = "cast",
  name = "Blast",
  type = "cast",
  cost = "1",
  level = 1,
  spellbook = false,
  uuid = "Item.spell",
  systemSpell = false,
  calls = [],
} = {}) {
  const spell = { ability: "", challenge: { attack: "", save: "", override: false }, level, spellbook, uuid };
  return {
    id,
    name,
    img: "icons/svg/fire.svg",
    type,
    flags: { [MODULE_ID]: { entry: true, sourceUuid: uuid } },
    ...(systemSpell ? { system: { spell } } : { spell }),
    consumption: { targets: [{ type: "item", target: "", value: cost }] },
    uses: { max: "", value: 0, recovery: [] },
    visibility: { requireAttunement: false, requireIdentification: false, requireMagic: false },
    toObject() {
      return { consumption: structuredClone(this.consumption) };
    },
    async activate() {
      calls.push("activate");
    },
    async use() {
      calls.push("use");
    },
  };
}

/**
 * Build an item stand-in recording the writes performed by the domain.
 * @param {object} [options]
 * @returns {object}
 */
function createItem({
  id = "item",
  name = "Wand",
  type = "consumable",
  flags = {},
  uses = createUses(),
  activities = [],
  quantity = 1,
  actor = null,
  native = true,
} = {}) {
  const item = {
    id,
    name,
    type,
    uuid: `Item.${id}`,
    flags: { [MODULE_ID]: flags },
    actor,
    parent: actor,
    updates: [],
    activityUpdates: [],
    deletedActivities: [],
    createdActivities: [],
    system: { uses, quantity, activities: createActivityCollection(activities) },
    async update(data) {
      this.updates.push(data);
      if ("system.uses.spent" in data) this.system.uses.spent = data["system.uses.spent"];
      return this;
    },
  };
  if (!native) return item;

  item.updateActivity = async (activityId, data) => {
    item.activityUpdates.push({ activityId, data });
  };
  item.deleteActivity = async (activityId) => {
    item.deletedActivities.push(activityId);
  };
  item.createActivity = async (activityType, data, { renderSheet = true } = {}) => {
    item.createdActivities.push({ type: activityType, data, renderSheet });
    return data;
  };
  return item;
}

/**
 * Build a spell stand-in as returned by the drop handler.
 * @param {object} [options]
 * @returns {object}
 */
function createSpell({ name = "Fireball", level = 3, properties = ["vocal", "concentration", "material"] } = {}) {
  return {
    type: "spell",
    name,
    img: "icons/svg/fire.svg",
    uuid: "Item.spell",
    system: { level, properties: new Set(properties) },
    toObject: () => ({ _id: "spell", name, img: "icons/svg/fire.svg", type: "spell", system: { level } }),
  };
}

/**
 * Build a PF2e item stand-in recording the writes performed by the domain.
 * @param {object} [options]
 * @returns {object}
 */
function createPf2eItem({
  id = "item",
  name = "Scroll of Fireball",
  type = "treasure",
  flags = {},
  uses = { value: 2, max: 3 },
  spell = null,
  consume = null,
} = {}) {
  const item = {
    id,
    name,
    type,
    img: "icons/svg/scroll.svg",
    uuid: `Item.${id}`,
    actor: { id: "actor-1", name: "Hero" },
    flags: { [MODULE_ID]: flags },
    updates: [],
    system: { uses, spell },
    async update(data) {
      this.updates.push(data);
      if ("system.uses.value" in data) this.system.uses.value = data["system.uses.value"];
      return this;
    },
  };
  if (consume) item.consume = consume;
  return item;
}

test("the profile follows the running system and falls back to dnd5e before init", (t) => {
  installWorld(t, null);
  assert.equal(getSystemId(), "dnd5e");
  assert.equal(getSystemProfile(), dnd5eSystem);
  assert.deepEqual(SUPPORTED_SYSTEMS, ["dnd5e", "black-flag", "pf2e"]);
  assert.equal(supportsItem({ type: "weapon" }), true);

  globalThis.game.system = { id: "black-flag" };
  assert.equal(getSystemProfile(), blackFlagSystem);
  assert.equal(supportsItem({ type: "sundry" }), true);

  globalThis.game.system = { id: "pf2e" };
  assert.equal(getSystemProfile(), pf2eSystem);
  assert.equal(supportsItem({ type: "consumable" }), true);

  globalThis.game.system = { id: "wfrp4e" };
  assert.equal(getSystemProfile(), null);
  assert.equal(isSupportedSystem(), false);
  assert.equal(supportsItem({ type: "weapon" }), false);
});

test("the profiles declare the activity differences of their system", () => {
  assert.equal(blackFlagSystem.engine, "activities");
  assert.equal(blackFlagSystem.consumptionType, "item");
  assert.equal(blackFlagSystem.consumesCast, false);
  assert.deepEqual(blackFlagSystem.hooks.afterUse, ["blackFlag.postActivateActivity", "blackFlag.postUseLinkedSpell"]);

  assert.equal(dnd5eSystem.engine, "activities");
  assert.equal(dnd5eSystem.consumptionType, "itemUses");
  assert.equal(dnd5eSystem.consumesCast, true);
  assert.deepEqual(dnd5eSystem.hooks.afterUse, ["dnd5e.postUseActivity"]);

  assert.equal(pf2eSystem.engine, "pf2e");
  assert.equal(pf2eSystem.consumptionType, null);
  assert.deepEqual(pf2eSystem.hooks.afterUse, []);
});

test("the Black Flag profile moves the cast data model into system.spell", () => {
  const data = {
    name: "Blast",
    type: "cast",
    consumption: { targets: [{ type: "item", value: "1" }] },
    spell: {
      ability: "wis",
      challenge: { attack: "", save: "", override: false },
      level: 3,
      properties: ["vocal"],
      spellbook: true,
      uuid: "Item.spell",
    },
  };

  const prepared = blackFlagSystem.prepareActivity(data);

  assert.equal(prepared.spell, undefined);
  assert.equal(prepared.name, "Blast");
  assert.equal(prepared.type, "cast");
  assert.deepEqual(prepared.consumption, data.consumption);
  assert.deepEqual(prepared.system.spell, {
    ability: "wis",
    challenge: { attack: null, save: null, override: false },
    circle: 3,
    properties: ["verbal", "somatic", "material"],
    spellbook: true,
    uuid: "Item.spell",
  });

  // A non-cast activity and the other systems keep the data untouched.
  const utility = { type: "utility", name: "Boon" };
  assert.equal(blackFlagSystem.prepareActivity(utility), utility);
  assert.equal(dnd5eSystem.prepareActivity(data), data);
  assert.equal(pf2eSystem.prepareActivity(data), data);
});

test("the activity builder spends the consumption type of the running system", (t) => {
  installWorld(t, "black-flag");
  const spell = createSpell();

  const cast = buildCastActivity(spell, { cost: "2" });
  assert.equal(cast.consumption.targets[0].type, "item");
  assert.equal(cast.consumption.targets[0].value, "2");
  assert.equal(cast.spell.level, 3);
  assert.deepEqual(cast.spell.properties, ["vocal", "material"]);
  assert.equal(cast.flags[MODULE_ID].entry, true);

  globalThis.game.system = { id: "dnd5e" };
  assert.equal(buildCastActivity(spell).consumption.targets[0].type, "itemUses");
});

test("the feat activities cloned by the builder spend the consumption type of the running system", (t) => {
  installWorld(t, "black-flag");
  const feat = {
    type: "feat",
    name: "Boon",
    img: "icons/svg/upgrade.svg",
    uuid: "Item.feat",
    system: {
      activities: {
        contents: [
          {
            toObject: () => ({
              _id: "native",
              sort: 100000,
              type: "utility",
              consumption: { targets: [{ type: "itemUses", target: "", value: "1" }] },
            }),
          },
        ],
      },
    },
  };

  const [cloned] = buildFeatActivities(feat, { cost: "3" });

  assert.equal(cloned._id, undefined);
  assert.equal(cloned.sort, undefined);
  assert.equal(cloned.consumption.targets[0].type, "item");
  assert.equal(cloned.consumption.targets[0].value, "3");
  assert.equal(cloned.flags[MODULE_ID].entry, true);
  assert.equal(cloned.flags[MODULE_ID].sourceUuid, "Item.feat");

  const [fallback] = buildFeatActivities({ ...feat, system: { activities: { contents: [] } } });
  assert.equal(fallback.type, "utility");
  assert.equal(fallback.consumption.targets[0].type, "item");
});

test("a Black Flag item creates its Cast activity through an item update", async (t) => {
  installWorld(t, "black-flag");
  const item = createItem({ native: false });
  const magicItem = new MagicItem(item);

  assert.equal(await magicItem.addSpell(createSpell()), true);

  assert.deepEqual(item.createdActivities, []);
  assert.equal(item.updates.length, 1);
  const [path] = Object.keys(item.updates[0]);
  assert.equal(path, "system.activities.generated");
  const data = item.updates[0][path];
  assert.equal(data._id, "generated");
  assert.equal(data.type, "cast");
  assert.equal(data.name, "Fireball");
  assert.equal(data.spell, undefined);
  assert.equal(data.system.spell.circle, 3);
  assert.equal(data.system.spell.uuid, "Item.spell");
  assert.deepEqual(data.system.spell.properties, ["verbal", "somatic", "material"]);
  assert.equal(data.consumption.targets[0].type, "item");
  assert.equal(data.flags[MODULE_ID].entry, true);
});

test("a dnd5e item creates its Cast activity with the native API", async (t) => {
  installWorld(t, "dnd5e");
  const item = createItem();
  const magicItem = new MagicItem(item);

  assert.equal(await magicItem.addSpell(createSpell()), true);

  assert.deepEqual(item.updates, []);
  assert.equal(item.createdActivities.length, 1);
  const [created] = item.createdActivities;
  assert.equal(created.type, "cast");
  assert.equal(created.renderSheet, false);
  assert.equal(created.data.spell.level, 3);
  assert.equal(created.data.consumption.targets[0].type, "itemUses");
});

test("a Black Flag entry cost and spellbook toggle are written through the activity update path", async (t) => {
  installWorld(t, "black-flag");
  const activity = createActivity({ id: "cast", systemSpell: true, spellbook: false });
  const item = createItem({ native: false, activities: [activity] });
  const magicItem = new MagicItem(item);
  const entry = { id: "cast", kind: "activity", isSpell: true };

  await magicItem.setEntryCost(entry, 3);
  await magicItem.toggleSpellbook(entry);

  assert.deepEqual(item.updates, [
    {
      "system.activities.cast": {
        consumption: { targets: [{ type: "item", target: "", value: "3" }] },
      },
    },
    { "system.activities.cast": { system: { spell: { spellbook: true } } } },
  ]);
});

test("the entries read the spell of a Black Flag activity", (t) => {
  installWorld(t, "black-flag", { uuidDocuments: { "Item.spell": { pack: "black-flag.spells" } } });
  const activity = createActivity({ id: "cast", level: 2, spellbook: true, systemSpell: true, cost: "2" });
  const item = createItem({ native: false, activities: [activity] });
  const magicItem = new MagicItem(item);

  const [entry] = magicItem.entries;

  assert.equal(entry.id, "cast");
  assert.equal(entry.isSpell, true);
  assert.equal(entry.level, 2);
  assert.equal(entry.cost, "2");
  assert.equal(entry.spellbook, true);
  assert.equal(entry.link, "compendium");
  assert.equal(entry.canEmbed, true);
  assert.equal(entry.canDetach, true);
  assert.equal(magicItem.hasSource("Item.spell"), true);
});

test("using a Black Flag cast entry activates the activity, spends the charges and destroys the item", async (t) => {
  const { messages } = installWorld(t, "black-flag");
  const calls = [];
  const activity = createActivity({ id: "cast", cost: "2", calls });
  const actor = {
    id: "actor",
    items: new Map(),
    deleted: [],
    async deleteEmbeddedDocuments(type, ids) {
      this.deleted.push({ type, ids });
    },
  };
  const item = createItem({
    actor,
    native: false,
    uses: createUses({ max: "2" }),
    flags: { enabled: true, destroy: true, destroyCheck: "d1" },
    activities: [activity],
  });
  actor.items.set(item.id, item);

  await new MagicItem(item).use({ id: "cast", kind: "activity", cost: "2" });

  assert.deepEqual(calls, ["activate"]);
  assert.deepEqual(item.updates, [{ "system.uses.spent": 2 }]);
  assert.deepEqual(actor.deleted, [{ type: "Item", ids: ["item"] }]);
  assert.equal(messages.length, 1);
  assert.match(messages[0].content, /^<b>Wand<\/b> /);
});

test("using a dnd5e cast entry delegates the charges to the system", async (t) => {
  installWorld(t, "dnd5e");
  const calls = [];
  const activity = createActivity({ id: "cast", cost: "1", calls });
  const actor = { id: "actor", items: new Map(), deleted: [] };
  const item = createItem({
    actor,
    uses: createUses({ max: "2" }),
    flags: { enabled: true, destroy: true },
    activities: [activity],
  });
  actor.items.set(item.id, item);

  await new MagicItem(item).use({ id: "cast", kind: "activity", cost: "1" });

  assert.deepEqual(calls, ["use"]);
  assert.deepEqual(item.updates, []);
  assert.deepEqual(actor.deleted, []);
});

test("only the PF2e consumables that embed a spell natively can hold one", () => {
  assert.equal(pf2eSystem.canEmbedSpell({ type: "consumable", system: { category: "scroll" } }), true);
  assert.equal(pf2eSystem.canEmbedSpell({ type: "consumable", system: { category: "wand" } }), true);
  assert.equal(pf2eSystem.canEmbedSpell({ type: "consumable", system: { category: "potion" } }), false);
  assert.equal(pf2eSystem.canEmbedSpell({ type: "weapon", system: { category: "scroll" } }), false);
});

test("a PF2e stored entry that no actor owns posts its description instead of a chat card", async (t) => {
  const uuid = "Compendium.pf2e.spells-srd.Item.Fireball";
  const { messages } = installWorld(t, "pf2e", {
    uuidDocuments: { [uuid]: { name: "Fireball", system: { description: { value: "<p>Boom</p>" } } } },
  });
  const item = createPf2eItem({
    flags: { enabled: true, entries: [{ uuid, name: "Fireball", kind: "spell", cost: "1" }] },
  });
  const magicItem = new Pf2eMagicItem(item);
  const entry = magicItem.entries.find((candidate) => candidate.id === uuid);

  await magicItem.use(entry);

  assert.equal(messages.length, 1);
  assert.equal(messages[0].content, "<h3>Fireball</h3><p>Boom</p>");
  assert.deepEqual(messages[0].speaker, { actor: "actor-1" });
  assert.deepEqual(item.updates, [{ "system.uses.value": 1 }]);
});

test("a PF2e entry owned by an actor uses the native chat card", async (t) => {
  const uuid = "Actor.hero.Item.bless";
  const calls = [];
  const { messages } = installWorld(t, "pf2e", {
    uuidDocuments: {
      [uuid]: {
        name: "Bless",
        actor: { id: "actor-2" },
        async toMessage() {
          calls.push("toMessage");
        },
      },
    },
  });
  const item = createPf2eItem({ flags: { enabled: true, entries: [{ uuid, name: "Bless" }] } });
  const magicItem = new Pf2eMagicItem(item);
  const entry = magicItem.entries.find((candidate) => candidate.id === uuid);

  await magicItem.use(entry);

  assert.deepEqual(calls, ["toMessage"]);
  assert.deepEqual(messages, []);
  assert.deepEqual(item.updates, [{ "system.uses.value": 1 }]);
});

test("the PF2e native entry consumes the consumable and leaves the charges alone", async (t) => {
  const calls = [];
  installWorld(t, "pf2e");
  const item = createPf2eItem({
    type: "consumable",
    uses: { value: 1, max: 1 },
    spell: { name: "Fireball", img: "icons/svg/fire.svg", system: { level: { value: 3 } } },
    consume: async () => calls.push("consume"),
  });
  const magicItem = new Pf2eMagicItem(item);
  const [entry] = magicItem.entries;

  assert.equal(entry.native, true);
  assert.equal(entry.level, 3);

  await magicItem.use(entry);

  assert.deepEqual(calls, ["consume"]);
  assert.deepEqual(item.updates, []);
});
