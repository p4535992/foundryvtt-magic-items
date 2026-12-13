/**
 * Exercise the native activity model of the magic item domain.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";
import { MODULE_ID } from "../src/scripts/constants.js";
import { MagicItem } from "../src/scripts/domain/magic-item.js";

/**
 * Build an activity stand-in with the fields read by the domain.
 * @param {object} [options]
 * @returns {object}
 */
function createActivity({
  id = "activity",
  name = "Activity",
  type = "cast",
  img = "icons/svg/fire.svg",
  level = 1,
  cost = "1",
  spellbook = false,
  entry = true,
  sourceUuid = null,
  uuid = null,
  uses = null,
  visibility = null,
  challenge = null,
  scaling = null,
  extraFlags = {},
} = {}) {
  return {
    id,
    name,
    img,
    type,
    flags: { [MODULE_ID]: { entry, sourceUuid, ...extraFlags } },
    spell:
      type === "cast"
        ? { level, spellbook, uuid, ability: "", challenge: challenge ?? { attack: "", save: "", override: false } }
        : undefined,
    uses: uses ?? { max: "", value: 0, spent: 0, recovery: [{ period: "lr", type: "recoverAll", formula: "" }] },
    visibility: visibility ?? { requireAttunement: false, requireIdentification: false, requireMagic: false },
    consumption: {
      targets: [{ type: "itemUses", target: "", value: cost, ...(scaling ? { scaling } : {}) }],
    },
    toObject() {
      return { consumption: structuredClone(this.consumption) };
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
 * Build an item stand-in recording the writes performed by the domain.
 * @param {object} [options]
 * @returns {object}
 */
function createItem({
  id = "item",
  name = "Wand",
  flags = {},
  uses = { value: 2, max: "3", spent: 1, recovery: [{ period: "dawn", type: "recoverAll", formula: "" }] },
  activities = [],
  quantity = 1,
  actor = null,
  properties = null,
} = {}) {
  return {
    id,
    name,
    flags: { [MODULE_ID]: flags },
    actor,
    parent: actor,
    updates: [],
    activityUpdates: [],
    deletedActivities: [],
    createdActivities: [],
    sourceUpdates: [],
    system: {
      uses,
      quantity,
      activities: createActivityCollection(activities),
      properties,
      validProperties: new Set(["mgc"]),
    },
    async update(data) {
      this.updates.push(data);
      return this;
    },
    async updateActivity(activityId, data) {
      this.activityUpdates.push({ activityId, data });
      return this;
    },
    async deleteActivity(activityId) {
      this.deletedActivities.push(activityId);
      return this;
    },
    async createActivity(type, data, { renderSheet = true } = {}) {
      this.createdActivities.push({ type, data, renderSheet });
      return data;
    },
    updateSource(data) {
      this.sourceUpdates.push(data);
    },
  };
}

/**
 * Install the Foundry globals used by the domain and restore them afterwards.
 * @param {import("node:test").TestContext} t
 * @param {{uuidDocuments?: Record<string, object>, dialog?: () => Promise<boolean>}} [options]
 * @returns {{messages: object[]}}
 */
function installFoundry(t, { uuidDocuments = {}, dialog = null } = {}) {
  const previous = {
    game: globalThis.game,
    foundry: globalThis.foundry,
    fromUuid: globalThis.fromUuid,
    fromUuidSync: globalThis.fromUuidSync,
    ChatMessage: globalThis.ChatMessage,
    Roll: globalThis.Roll,
    Folder: globalThis.Folder,
    Item: globalThis.Item,
    RollTable: globalThis.RollTable,
    clamp: Math.clamp,
  };
  const messages = [];
  const created = [];
  globalThis.game = { i18n: { lang: "en", localize: (key) => key }, folders: [] };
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
    applications: { api: { DialogV2: { confirm: dialog ?? (async () => true) } } },
  };
  globalThis.fromUuid = async (uuid) => uuidDocuments[uuid] ?? null;
  globalThis.fromUuidSync = (uuid) => uuidDocuments[uuid] ?? null;
  globalThis.Folder = { create: async (data) => ({ id: `folder-${data.type}`, ...data }) };
  globalThis.Item = {
    async create(data) {
      created.push({ type: "Item", data });
      return { uuid: `Item.embedded-${created.length}` };
    },
  };
  globalThis.RollTable = {
    async create(data) {
      created.push({ type: "RollTable", data });
      return { uuid: `RollTable.embedded-${created.length}` };
    },
  };
  globalThis.ChatMessage = {
    getSpeaker: () => ({ alias: "Wand" }),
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
  return { messages, created };
}

test("the stored configuration is merged over the flag defaults", (t) => {
  installFoundry(t);
  const item = createItem({ flags: { enabled: true, tables: [{ uuid: "RollTable.a", name: "Table" }] } });
  const magicItem = new MagicItem(item);

  assert.equal(magicItem.enabled, true);
  assert.equal(magicItem.flags.sorting, "l");
  assert.equal(magicItem.flags.destroy, false);
  assert.equal(magicItem.flags.destroyCheck, "d1");
  assert.deepEqual(magicItem.tables, [{ uuid: "RollTable.a", name: "Table" }]);
});

test("a legacy object-shaped table flag is ignored instead of breaking the entries", (t) => {
  installFoundry(t);
  const activity = createActivity({ id: "cast", name: "Blast", level: 1 });
  const item = createItem({
    flags: { enabled: true, tables: { "RollTable.a": { name: "Table" } } },
    activities: [activity],
  });
  const magicItem = new MagicItem(item);

  assert.deepEqual(magicItem.tables, []);
  assert.deepEqual(
    magicItem.entries.map((entry) => entry.id),
    ["cast"],
  );
  assert.equal(magicItem.hasSource("RollTable.a"), false);
});

test("entries list the flagged activities by level and name before the roll tables", (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [
      createActivity({ id: "zap", name: "Zap", level: 3, cost: "2", spellbook: true }),
      createActivity({ id: "blast", name: "Blast", level: 1 }),
      createActivity({ id: "unflagged", name: "Unflagged", entry: false }),
      createActivity({ id: "feat", name: "Feat", type: "utility" }),
    ],
    flags: { tables: [{ uuid: "RollTable.a", name: "Table", usage: "u1", cost: "4" }] },
  });

  assert.deepEqual(
    new MagicItem(item).entries.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      level: entry.level,
      cost: entry.cost,
      isSpell: entry.isSpell,
      spellbook: entry.spellbook,
      usage: entry.usage,
    })),
    [
      { id: "feat", kind: "activity", level: null, cost: "1", isSpell: false, spellbook: false, usage: undefined },
      { id: "blast", kind: "activity", level: 1, cost: "1", isSpell: true, spellbook: false, usage: undefined },
      { id: "zap", kind: "activity", level: 3, cost: "2", isSpell: true, spellbook: true, usage: undefined },
      { id: "RollTable.a", kind: "table", level: null, cost: "4", isSpell: false, spellbook: false, usage: "u1" },
    ],
  );
});

test("hasSource detects both activity sources and roll table entries", (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [createActivity({ id: "cast", sourceUuid: "Item.spell" })],
    flags: { tables: [{ uuid: "RollTable.a" }] },
  });
  const magicItem = new MagicItem(item);

  assert.equal(magicItem.hasSource("Item.spell"), true);
  assert.equal(magicItem.hasSource("RollTable.a"), true);
  assert.equal(magicItem.hasSource("Item.other"), false);
});

test("setEntryCost updates only the addressed table row", async (t) => {
  installFoundry(t);
  const item = createItem({
    flags: {
      tables: [
        { uuid: "RollTable.a", name: "A", cost: "1" },
        { uuid: "RollTable.b", name: "B", cost: "1" },
      ],
    },
  });

  await new MagicItem(item).setEntryCost({ id: "RollTable.b", kind: "table" }, 3);

  assert.deepEqual(item.updates, [
    {
      [`flags.${MODULE_ID}.tables`]: [
        { uuid: "RollTable.a", name: "A", cost: "1" },
        { uuid: "RollTable.b", name: "B", cost: "3" },
      ],
    },
  ]);
});

test("setEntryCost rewrites the activity consumption and creates a missing item-uses target", async (t) => {
  installFoundry(t);
  const activity = createActivity({ id: "cast", cost: "1" });
  const bare = createActivity({ id: "bare" });
  bare.consumption = { targets: [] };
  const item = createItem({ activities: [activity, bare] });
  const magicItem = new MagicItem(item);

  await magicItem.setEntryCost({ id: "cast", kind: "activity" }, 2);
  await magicItem.setEntryCost({ id: "bare", kind: "activity" }, 5);

  assert.deepEqual(item.activityUpdates, [
    { activityId: "cast", data: { consumption: { targets: [{ type: "itemUses", target: "", value: "2" }] } } },
    {
      activityId: "bare",
      data: {
        consumption: {
          targets: [{ type: "itemUses", target: "", value: "5", scaling: { mode: "", formula: "" } }],
        },
      },
    },
  ]);
});

test("changeCharges clamps the spent value between zero and the maximum", async (t) => {
  installFoundry(t);
  const item = createItem();
  const magicItem = new MagicItem(item);

  await magicItem.changeCharges(5);
  await magicItem.changeCharges(-5);

  assert.deepEqual(item.updates, [{ "system.uses.spent": 0 }, { "system.uses.spent": 3 }]);
});

test("checkDestruction ignores items without the destruction flag or with charges left", async (t) => {
  installFoundry(t);
  const actor = { items: new Map(), deleted: [] };
  const withCharges = createItem({ actor, uses: { value: 1, max: "3", spent: 2, recovery: [] } });
  actor.items.set(withCharges.id, withCharges);
  const disabled = createItem({ id: "other", actor, flags: { destroy: false }, uses: { value: 0, max: "3" } });
  actor.items.set(disabled.id, disabled);

  assert.equal(await new MagicItem(withCharges).checkDestruction(), false);
  assert.equal(await new MagicItem(disabled).checkDestruction(), false);
  assert.deepEqual(actor.deleted, []);
});

test("checkDestruction destroys a single copy and announces it in chat", async (t) => {
  const { messages } = installFoundry(t);
  const actor = {
    items: new Map(),
    deleted: [],
    async deleteEmbeddedDocuments(type, ids) {
      this.deleted.push({ type, ids });
    },
  };
  const item = createItem({
    actor,
    flags: { enabled: true, destroy: true, destroyCheck: "d1", destroyFlavorText: "It shatters." },
    uses: { value: 0, max: "3", spent: 3, recovery: [] },
  });
  actor.items.set(item.id, item);

  assert.equal(await new MagicItem(item).checkDestruction(), true);
  assert.deepEqual(actor.deleted, [{ type: "Item", ids: [item.id] }]);
  assert.equal(messages.at(-1).content, "<b>Wand</b> It shatters.");
});

test("checkDestruction consumes one copy of a stacked item and restores its charges", async (t) => {
  installFoundry(t);
  const actor = {
    items: new Map(),
    updated: [],
    async updateEmbeddedDocuments(type, updates) {
      this.updated.push({ type, updates });
    },
  };
  const item = createItem({
    actor,
    quantity: 2,
    flags: { enabled: true, destroy: true, destroyCheck: "d1" },
    uses: { value: 0, max: "3", spent: 3, recovery: [] },
  });
  actor.items.set(item.id, item);

  await new MagicItem(item).checkDestruction();

  assert.deepEqual(actor.updated, [
    { type: "Item", updates: [{ _id: item.id, "system.quantity": 1, "system.uses.spent": 0 }] },
  ]);
});

test("useTable draws the table, uses the drawn item and spends the entry cost", async (t) => {
  installFoundry(t, {
    uuidDocuments: {
      "RollTable.a": {
        async draw() {
          return { results: [{ type: "document", documentUuid: "Item.drawn" }] };
        },
      },
      "Item.drawn": { documentName: "Item", toObject: () => ({ name: "Drawn", _id: "drawn" }) },
    },
  });
  const used = [];
  const actor = {
    async createEmbeddedDocuments(type, data) {
      used.push({ type, data });
      return [{ async use() {} }];
    },
  };
  const item = createItem({ actor, uses: { value: 2, max: "3", spent: 1, recovery: [] } });

  await new MagicItem(item).useTable({ id: "RollTable.a", kind: "table", name: "Table", cost: "1" });

  assert.deepEqual(used, [{ type: "Item", data: [{ name: "Drawn" }] }]);
  assert.deepEqual(item.updates, [{ "system.uses.spent": 2 }]);
});

test("setRecovery keeps the stored profile and defaults the recharge formula", async (t) => {
  installFoundry(t);
  const item = createItem();
  const magicItem = new MagicItem(item);

  await magicItem.setRecovery({ period: "recharge" });
  await magicItem.setRecovery({ type: "loseAll" });

  assert.deepEqual(item.updates, [
    { "system.uses.recovery": [{ period: "recharge", type: "recoverAll", formula: "6" }] },
    { "system.uses.recovery": [{ period: "dawn", type: "loseAll", formula: "" }] },
  ]);
});
test("entries report where the referenced document lives and the missing state wins over a copy", (t) => {
  installFoundry(t, {
    uuidDocuments: {
      "Compendium.dnd5e.spells.Item.fire": { pack: "dnd5e.spells" },
      "Item.world": { pack: null },
    },
  });
  const item = createItem({
    activities: [
      createActivity({ id: "compendium", name: "A", uuid: "Compendium.dnd5e.spells.Item.fire" }),
      createActivity({ id: "world", name: "B", uuid: "Item.world" }),
      createActivity({ id: "missing", name: "C", uuid: "Item.gone" }),
      createActivity({ id: "feat", name: "D", type: "utility", sourceUuid: "Item.feat" }),
      createActivity({
        id: "embedded",
        name: "E",
        uuid: "Item.gone",
        extraFlags: { embedded: { type: "spell", source: {} } },
      }),
    ],
    flags: { tables: [{ uuid: "RollTable.a", name: "Table" }] },
  });

  const entries = new Map(new MagicItem(item).entries.map((entry) => [entry.id, entry]));

  assert.deepEqual(
    Array.from(entries, ([id, entry]) => [id, entry.link]),
    [
      ["feat", "missing"],
      ["compendium", "compendium"],
      ["world", "world"],
      ["missing", "missing"],
      // The entry keeps its copy, but the LED must still report that the original is gone.
      ["embedded", "missing"],
      ["RollTable.a", "missing"],
    ],
  );
  assert.equal(entries.get("compendium").canEmbed, true);
  assert.equal(entries.get("missing").canEmbed, false);
  assert.equal(entries.get("embedded").canEmbed, false);
});

test("the sorting flag switches between level and alphabetical order", (t) => {
  installFoundry(t);
  const activities = [
    createActivity({ id: "zap", name: "Zap", level: 1 }),
    createActivity({ id: "blast", name: "Blast", level: 3 }),
  ];

  assert.deepEqual(
    new MagicItem(createItem({ activities })).entries.map((entry) => entry.id),
    ["zap", "blast"],
  );
  assert.deepEqual(
    new MagicItem(createItem({ activities, flags: { sorting: "a" } })).entries.map((entry) => entry.id),
    ["blast", "zap"],
  );
});

test("setEntryUses writes the activity uses and resets the spent value when the maximum shrinks", async (t) => {
  installFoundry(t);
  const activity = createActivity({
    id: "cast",
    uses: { max: "3", spent: 2, value: 1, recovery: [{ period: "dawn", type: "recoverAll", formula: "" }] },
  });
  const item = createItem({ activities: [activity] });
  const magicItem = new MagicItem(item);
  const entry = { id: "cast", kind: "activity" };

  await magicItem.setEntryUses(entry, { max: "1" });
  await magicItem.setEntryUses(entry, { max: "5", period: "recharge" });

  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: { uses: { max: "1", recovery: [{ period: "dawn", type: "recoverAll", formula: "" }], spent: 0 } },
    },
    {
      activityId: "cast",
      data: { uses: { max: "5", recovery: [{ period: "recharge", type: "recoverAll", formula: "6" }] } },
    },
  ]);
});

test("setEntryVisibility writes the native requirements and the equipped flag", async (t) => {
  installFoundry(t);
  const activity = createActivity({
    id: "cast",
    visibility: { requireAttunement: true, requireIdentification: false, requireMagic: false },
  });
  const item = createItem({ activities: [activity] });

  await new MagicItem(item).setEntryVisibility(
    { id: "cast", kind: "activity" },
    { identification: true, equipped: true },
  );

  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: {
        visibility: { requireAttunement: true, requireIdentification: true, requireMagic: false },
        flags: { [MODULE_ID]: { requireEquipped: true } },
      },
    },
  ]);
});

test("setEntryChallenge stores the flat save override of a cast entry", async (t) => {
  installFoundry(t);
  const item = createItem({ activities: [createActivity({ id: "cast" })] });

  await new MagicItem(item).setEntryChallenge(
    { id: "cast", kind: "activity", isSpell: true },
    { save: "15", override: true },
  );

  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: { spell: { ability: "", challenge: { attack: "", save: "15", override: true } } },
    },
  ]);
});

test("setEntryScaling marks the consumption as scaling with the cast level", async (t) => {
  installFoundry(t);
  const item = createItem({ activities: [createActivity({ id: "cast", cost: "1" })] });

  await new MagicItem(item).setEntryScaling({ id: "cast", kind: "activity", cost: "1" }, { mode: "level" });

  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: {
        consumption: {
          targets: [{ type: "itemUses", target: "", value: "1", scaling: { mode: "level", formula: "" } }],
        },
      },
    },
  ]);
});

test("ensureMagical adds the mgc property when the item is created or updated", (t) => {
  installFoundry(t);
  const created = createItem({ flags: { enabled: true }, properties: new Set() });
  MagicItem.ensureMagical(created);
  assert.deepEqual(created.sourceUpdates, [{ "system.properties": ["mgc"] }]);

  const updated = createItem({ flags: { enabled: true }, properties: new Set() });
  const changes = { system: { properties: new Set() } };
  MagicItem.ensureMagical(updated, changes);
  assert.deepEqual(changes.system.properties, ["mgc"]);

  const disabled = createItem({ flags: { enabled: false }, properties: new Set() });
  MagicItem.ensureMagical(disabled);
  assert.deepEqual(disabled.sourceUpdates, []);
});

test("embedEntry stores the spell source without its document identity", async (t) => {
  installFoundry(t, {
    uuidDocuments: {
      "Compendium.dnd5e.spells.Item.web": {
        toObject: () => ({
          _id: "abc",
          _key: "!items!abc",
          _stats: {},
          folder: "folder",
          ownership: {},
          sort: 1,
          name: "Web",
          system: { level: 2 },
        }),
      },
    },
  });
  const item = createItem({
    activities: [createActivity({ id: "cast", uuid: "Compendium.dnd5e.spells.Item.web" })],
  });

  assert.equal(await new MagicItem(item).embedEntry({ id: "cast", kind: "activity", isSpell: true }), true);
  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: {
        flags: {
          [MODULE_ID]: {
            embedded: {
              type: "spell",
              uuid: "Compendium.dnd5e.spells.Item.web",
              source: { name: "Web", system: { level: 2 } },
            },
          },
        },
      },
    },
  ]);
});

test("embedEntry stores the roll table source in the flag row", async (t) => {
  installFoundry(t, {
    uuidDocuments: { "RollTable.a": { toObject: () => ({ _id: "a", name: "Table", results: [] }) } },
  });
  const item = createItem({ flags: { tables: [{ uuid: "RollTable.a", name: "Table", cost: "1" }] } });

  assert.equal(await new MagicItem(item).embedEntry({ id: "RollTable.a", kind: "table" }), true);
  assert.deepEqual(item.updates, [
    {
      [`flags.${MODULE_ID}.tables`]: [
        {
          uuid: "RollTable.a",
          name: "Table",
          cost: "1",
          embedded: { type: "table", uuid: "RollTable.a", source: { name: "Table", results: [] } },
        },
      ],
    },
  ]);
});

test("materializeEmbedded recreates the missing documents and repoints the references", async (t) => {
  const { created } = installFoundry(t);
  const item = createItem({
    activities: [
      createActivity({
        id: "cast",
        uuid: "Compendium.gone.Item.web",
        extraFlags: { embedded: { type: "spell", source: { name: "Web" } } },
      }),
    ],
    flags: {
      enabled: true,
      tables: [{ uuid: "RollTable.gone", name: "Table", embedded: { type: "table", source: { name: "Table" } } }],
    },
  });

  assert.equal(await new MagicItem(item).materializeEmbedded(), 2);
  assert.deepEqual(
    created.map((entry) => [entry.type, entry.data.folder]),
    [
      ["Item", "folder-Item"],
      ["RollTable", "folder-RollTable"],
    ],
  );
  assert.deepEqual(item.activityUpdates, [{ activityId: "cast", data: { spell: { uuid: "Item.embedded-1" } } }]);
  assert.deepEqual(item.updates, [
    {
      [`flags.${MODULE_ID}.tables`]: [
        { uuid: "RollTable.embedded-2", name: "Table", embedded: { type: "table", source: { name: "Table" } } },
      ],
    },
  ]);
});

test("materializeEmbedded leaves the references that still resolve untouched", async (t) => {
  const { created } = installFoundry(t, {
    uuidDocuments: { "Compendium.dnd5e.spells.Item.web": { pack: "dnd5e.spells" } },
  });
  const item = createItem({
    activities: [
      createActivity({
        id: "cast",
        uuid: "Compendium.dnd5e.spells.Item.web",
        extraFlags: { embedded: { type: "spell", source: { name: "Web" } } },
      }),
    ],
    flags: { enabled: true },
  });

  assert.equal(await new MagicItem(item).materializeEmbedded(), 0);
  assert.deepEqual(created, []);
  assert.deepEqual(item.activityUpdates, []);
  assert.deepEqual(item.updates, []);
});

test("relinkEntry points a cast activity at another spell and stores its copy", async (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [
      createActivity({
        id: "cast",
        uuid: "Item.gone",
        extraFlags: { embedded: { type: "spell", uuid: "Item.gone", source: { name: "Gone" } } },
      }),
    ],
  });

  const relinked = await new MagicItem(item).relinkEntry(
    { id: "cast", kind: "activity", isSpell: true },
    {
      type: "spell",
      name: "Fireball",
      img: "icons/fire.webp",
      uuid: "Item.fire",
      system: { level: 3 },
      toObject: () => ({ name: "Fireball", system: { level: 3 } }),
    },
  );

  assert.equal(relinked, true);
  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: {
        name: "Fireball",
        img: "icons/fire.webp",
        spell: { uuid: "Item.fire", level: 3 },
        flags: {
          [MODULE_ID]: {
            embedded: { type: "spell", uuid: "Item.fire", source: { name: "Fireball", system: { level: 3 } } },
            detached: false,
            sourceUuid: "Item.fire",
          },
        },
      },
    },
  ]);
});

test("relinkEntry refuses a document that cannot replace the entry", async (t) => {
  installFoundry(t);
  const item = createItem({ activities: [createActivity({ id: "cast", uuid: "Item.gone" })] });
  const magicItem = new MagicItem(item);

  assert.equal(await magicItem.relinkEntry({ id: "cast", kind: "activity", isSpell: true }, { type: "feat" }), false);
  assert.equal(await magicItem.relinkEntry({ id: "cast", kind: "activity", isSpell: false }, { type: "spell" }), false);
  assert.equal(await magicItem.relinkEntry({ id: "cast", kind: "activity", isSpell: true }, null), false);
  assert.deepEqual(item.activityUpdates, []);
});

test("embedEntries stores the copy of every entry that still resolves", async (t) => {
  installFoundry(t, {
    uuidDocuments: {
      "Compendium.dnd5e.spells.Item.web": { toObject: () => ({ name: "Web" }) },
      "RollTable.a": { toObject: () => ({ name: "Table" }) },
    },
  });
  const item = createItem({
    activities: [
      createActivity({ id: "cast", uuid: "Compendium.dnd5e.spells.Item.web" }),
      createActivity({ id: "done", uuid: "Item.done", extraFlags: { embedded: { type: "spell" } } }),
      createActivity({ id: "lost", uuid: "Item.lost" }),
    ],
    flags: { tables: [{ uuid: "RollTable.a", name: "Table", cost: "1" }] },
  });

  assert.equal(await new MagicItem(item).embedEntries(), 2);
  assert.deepEqual(
    item.activityUpdates.map((entry) => entry.activityId),
    ["cast"],
  );
  assert.equal(item.updates.length, 1);
  assert.equal(item.updates[0][`flags.${MODULE_ID}.tables`][0].embedded.type, "table");
});

test("clearEntries removes the flagged activities and the stored tables", async (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [
      createActivity({ id: "cast" }),
      createActivity({ id: "other", entry: false }),
      createActivity({ id: "second" }),
    ],
    flags: { tables: [{ uuid: "RollTable.a", name: "Table", cost: "1" }] },
  });

  assert.equal(await new MagicItem(item).clearEntries(), 3);
  assert.deepEqual(item.deletedActivities, ["cast", "second"]);
  assert.deepEqual(item.updates, [{ [`flags.${MODULE_ID}.tables`]: [] }]);
});

test("syncEntries refreshes the copies and keeps the orphaned entries", async (t) => {
  installFoundry(t, {
    uuidDocuments: {
      "Compendium.dnd5e.spells.Item.web": {
        name: "Web 2",
        img: "icons/web.webp",
        system: { level: 3 },
        toObject: () => ({ name: "Web 2", system: { level: 3 } }),
      },
      "RollTable.a": { name: "Table 2", img: "icons/table.webp", toObject: () => ({ name: "Table 2" }) },
    },
  });
  const item = createItem({
    activities: [
      createActivity({ id: "cast", uuid: "Compendium.dnd5e.spells.Item.web" }),
      createActivity({ id: "lost", uuid: "Item.lost" }),
    ],
    flags: {
      tables: [
        { uuid: "RollTable.a", name: "Table", cost: "2" },
        { uuid: "RollTable.gone", name: "Gone", cost: "1" },
      ],
    },
  });

  assert.deepEqual(await new MagicItem(item).syncEntries(), { synced: 2, orphaned: 2, detached: 0 });
  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: {
        name: "Web 2",
        img: "icons/web.webp",
        spell: { level: 3 },
        flags: {
          [MODULE_ID]: {
            embedded: {
              type: "spell",
              uuid: "Compendium.dnd5e.spells.Item.web",
              source: { name: "Web 2", system: { level: 3 } },
            },
          },
        },
      },
    },
  ]);
  assert.deepEqual(item.updates, [
    {
      [`flags.${MODULE_ID}.tables`]: [
        {
          uuid: "RollTable.a",
          name: "Table 2",
          img: "icons/table.webp",
          cost: "2",
          embedded: { type: "table", uuid: "RollTable.a", source: { name: "Table 2" } },
        },
        { uuid: "RollTable.gone", name: "Gone", cost: "1" },
      ],
    },
  ]);
});

test("syncEntries rebuilds the activities cloned from a feat", async (t) => {
  installFoundry(t, {
    uuidDocuments: {
      "Item.feat": {
        uuid: "Item.feat",
        name: "Shield Master",
        img: "icons/feat.webp",
        system: { description: { value: "Bash" } },
      },
    },
  });
  const item = createItem({
    activities: [
      createActivity({
        id: "bash",
        type: "utility",
        name: "Bash",
        cost: "2",
        sourceUuid: "Item.feat",
        visibility: { requireAttunement: true },
      }),
    ],
  });

  assert.deepEqual(await new MagicItem(item).syncEntries(), { synced: 1, orphaned: 0, detached: 0 });
  assert.deepEqual(item.deletedActivities, ["bash"]);
  assert.equal(item.createdActivities.length, 1);
  assert.equal(item.createdActivities[0].type, "utility");
  assert.equal(item.createdActivities[0].renderSheet, false);
  assert.equal(item.createdActivities[0].data.name, "Shield Master");
  assert.equal(item.createdActivities[0].data.img, "icons/feat.webp");
  assert.equal(item.createdActivities[0].data.consumption.targets[0].value, "2");
  assert.deepEqual(item.createdActivities[0].data.visibility, { requireAttunement: true });
  assert.deepEqual(item.createdActivities[0].data.flags[MODULE_ID].sourceUuid, "Item.feat");
});

test("syncEntries keeps the feat copy when the feat cannot be found", async (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [createActivity({ id: "bash", type: "utility", sourceUuid: "Item.gone" })],
  });

  assert.deepEqual(await new MagicItem(item).syncEntries(), { synced: 0, orphaned: 1, detached: 0 });
  assert.deepEqual(item.deletedActivities, []);
  assert.deepEqual(item.createdActivities, []);
});

test("an entry whose original is gone reports the missing state even with a copy", (t) => {
  installFoundry(t, {
    uuidDocuments: { "Compendium.dnd5e.spells.Item.web": { pack: "dnd5e.spells" } },
  });
  const item = createItem({
    activities: [
      createActivity({
        id: "gone",
        uuid: "Item.gone",
        extraFlags: { embedded: { type: "spell", source: { name: "Gone" } } },
      }),
      createActivity({
        id: "kept",
        uuid: "Compendium.dnd5e.spells.Item.web",
        extraFlags: { embedded: { type: "spell", source: { name: "Web" } } },
      }),
      createActivity({ id: "feat", type: "utility", sourceUuid: "Item.feat" }),
    ],
  });
  const entries = new Map(new MagicItem(item).entries.map((entry) => [entry.id, entry]));

  assert.equal(entries.get("gone").link, "missing");
  assert.equal(entries.get("kept").link, "compendium");
  assert.equal(entries.get("feat").link, "missing");
  assert.equal(entries.get("kept").hasCopy, true);
  assert.equal(entries.get("feat").hasCopy, true);
  assert.equal(entries.get("gone").hasCopy, true);
});

test("relinkEntry rewrites the stored table row without its snapshot", async (t) => {
  installFoundry(t);
  const item = createItem({
    flags: {
      tables: [
        {
          uuid: "RollTable.gone",
          name: "Old",
          usage: "u3",
          cost: "2",
          embedded: { type: "table", uuid: "RollTable.gone", source: { name: "Old" } },
        },
      ],
    },
  });

  const relinked = await new MagicItem(item).relinkEntry(
    { id: "RollTable.gone", kind: "table" },
    {
      documentName: "RollTable",
      uuid: "RollTable.new",
      name: "New",
      img: "icons/table.webp",
      toObject: () => ({ name: "New", results: [] }),
    },
  );

  assert.equal(relinked, true);
  assert.deepEqual(item.updates, [
    {
      [`flags.${MODULE_ID}.tables`]: [
        {
          uuid: "RollTable.new",
          name: "New",
          img: "icons/table.webp",
          usage: "u3",
          cost: "2",
          embedded: { type: "table", uuid: "RollTable.new", source: { name: "New", results: [] } },
        },
      ],
    },
  ]);
});

test("addSpell stores the copy of the spell in the new cast activity", async (t) => {
  installFoundry(t);
  const item = createItem({});
  const spell = {
    uuid: "Compendium.dnd5e.spells.Item.fire",
    name: "Fireball",
    img: "icons/fire.webp",
    system: { level: 3, properties: ["mgc", "vocal"] },
    toObject: () => ({ _id: "fire", _stats: {}, name: "Fireball", system: { level: 3 } }),
  };

  assert.equal(await new MagicItem(item).addSpell(spell), true);
  assert.equal(item.createdActivities.length, 1);
  const [created] = item.createdActivities;
  assert.equal(created.type, "cast");
  assert.equal(created.renderSheet, false);
  assert.deepEqual(created.data.flags[MODULE_ID].embedded, {
    type: "spell",
    uuid: "Compendium.dnd5e.spells.Item.fire",
    source: { name: "Fireball", system: { level: 3 } },
  });
});

test("addTable stores the copy of the table in the new row", async (t) => {
  installFoundry(t);
  const item = createItem({});
  const table = {
    uuid: "RollTable.loot",
    name: "Loot",
    img: "icons/loot.webp",
    toObject: () => ({ _id: "loot", name: "Loot", results: [] }),
  };

  assert.equal(await new MagicItem(item).addTable(table), true);
  assert.deepEqual(item.updates, [
    {
      [`flags.${MODULE_ID}.tables`]: [
        {
          uuid: "RollTable.loot",
          name: "Loot",
          img: "icons/loot.webp",
          usage: "u3",
          cost: "1",
          embedded: { type: "table", uuid: "RollTable.loot", source: { name: "Loot", results: [] } },
        },
      ],
    },
  ]);
});

test("snapshotReference stores a copy of a deleted document in the matching entries", async (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [createActivity({ id: "cast", uuid: "Item.gone" }), createActivity({ id: "other", uuid: "Item.kept" })],
    flags: { tables: [{ uuid: "RollTable.gone", name: "Table", cost: "1" }] },
  });

  const deleted = { uuid: "Item.gone", toObject: () => ({ _id: "gone", name: "Gone" }) };
  assert.equal(await new MagicItem(item).snapshotReference("Item.gone", deleted), true);
  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: {
        flags: {
          [MODULE_ID]: { embedded: { type: "spell", uuid: "Item.gone", source: { name: "Gone" } } },
        },
      },
    },
  ]);

  const table = { uuid: "RollTable.gone", toObject: () => ({ name: "Table" }) };
  assert.equal(await new MagicItem(item).snapshotReference("RollTable.gone", table), true);
  assert.equal(item.updates[0][`flags.${MODULE_ID}.tables`][0].embedded.type, "table");
  assert.equal(await new MagicItem(item).snapshotReference("Item.unknown", deleted), false);
});

test("snapshotReference refreshes the copy of an entry that already carries one", async (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [
      createActivity({
        id: "cast",
        uuid: "Item.gone",
        extraFlags: { embedded: { type: "spell", uuid: "Item.gone", source: { name: "Old" } } },
      }),
    ],
    flags: {
      tables: [
        {
          uuid: "RollTable.gone",
          name: "Table",
          cost: "1",
          embedded: { type: "table", uuid: "RollTable.gone", source: { name: "Old" } },
        },
      ],
    },
  });

  const deleted = { uuid: "Item.gone", toObject: () => ({ name: "Final" }) };
  assert.equal(await new MagicItem(item).snapshotReference("Item.gone", deleted), true);
  assert.equal(item.activityUpdates[0].data.flags[MODULE_ID].embedded.source.name, "Final");

  const table = { uuid: "RollTable.gone", toObject: () => ({ name: "Final Table" }) };
  assert.equal(await new MagicItem(item).snapshotReference("RollTable.gone", table), true);
  assert.equal(item.updates[0][`flags.${MODULE_ID}.tables`][0].embedded.source.name, "Final Table");
});

test("snapshotReferences scans the world and actor items and skips the deleted document", async (t) => {
  installFoundry(t);
  const deleted = { uuid: "Item.gone", toObject: () => ({ name: "Gone" }) };
  const worldItem = createItem({
    id: "world",
    flags: { enabled: true },
    activities: [createActivity({ id: "cast", uuid: "Item.gone" })],
  });
  const actorItem = createItem({
    id: "held",
    flags: { enabled: true },
    activities: [createActivity({ id: "cast", uuid: "Item.gone" })],
  });
  const disabled = createItem({ id: "off", activities: [createActivity({ id: "cast", uuid: "Item.gone" })] });
  const unrelated = createItem({ id: "other", flags: { enabled: true } });

  globalThis.game.items = { contents: [worldItem, disabled, unrelated] };
  globalThis.game.actors = { contents: [{ items: { contents: [actorItem, deleted] } }] };

  assert.equal(await MagicItem.snapshotReferences(deleted), 2);
  assert.equal(worldItem.activityUpdates.length, 1);
  assert.equal(actorItem.activityUpdates.length, 1);
  assert.deepEqual(disabled.activityUpdates, []);
  assert.deepEqual(unrelated.activityUpdates, []);
});

test("detachEntry materializes the copy and repoints the cast activity", async (t) => {
  const { created } = installFoundry(t);
  const source = { name: "Web", system: { level: 2 } };
  const item = createItem({
    activities: [
      createActivity({
        id: "cast",
        uuid: "Compendium.dnd5e.spells.Item.web",
        extraFlags: {
          embedded: { type: "spell", uuid: "Compendium.dnd5e.spells.Item.web", source },
        },
      }),
    ],
  });

  assert.equal(await new MagicItem(item).detachEntry({ id: "cast", kind: "activity", isSpell: true }), true);
  assert.deepEqual(created, [{ type: "Item", data: { ...source, folder: "folder-Item" } }]);
  assert.deepEqual(item.activityUpdates, [
    {
      activityId: "cast",
      data: {
        spell: { uuid: "Item.embedded-1" },
        flags: {
          [MODULE_ID]: {
            detached: true,
            embedded: { type: "spell", uuid: "Compendium.dnd5e.spells.Item.web", source },
          },
        },
      },
    },
  ]);
});

test("detachEntry materializes the table copy and records the original uuid", async (t) => {
  const { created } = installFoundry(t);
  const source = { name: "Table", results: [] };
  const item = createItem({
    flags: {
      tables: [
        {
          uuid: "RollTable.a",
          name: "Table",
          cost: "2",
          embedded: { type: "table", uuid: "RollTable.a", source },
        },
      ],
    },
  });

  assert.equal(await new MagicItem(item).detachEntry({ id: "RollTable.a", kind: "table" }), true);
  assert.deepEqual(created, [{ type: "RollTable", data: { ...source, folder: "folder-RollTable" } }]);
  assert.deepEqual(item.updates, [
    {
      [`flags.${MODULE_ID}.tables`]: [
        {
          uuid: "RollTable.embedded-1",
          name: "Table",
          cost: "2",
          sourceUuid: "RollTable.a",
          embedded: { type: "table", uuid: "RollTable.a", source },
          detached: true,
        },
      ],
    },
  ]);
});

test("detachEntry refuses an entry without a copy or a reachable document", async (t) => {
  const { created } = installFoundry(t);
  const item = createItem({
    activities: [
      createActivity({ id: "lost", uuid: "Item.gone" }),
      createActivity({ id: "done", uuid: "Item.copy", extraFlags: { detached: true } }),
    ],
  });
  const magicItem = new MagicItem(item);

  assert.equal(await magicItem.detachEntry({ id: "lost", kind: "activity", isSpell: true }), false);
  assert.equal(await magicItem.detachEntry({ id: "done", kind: "activity", isSpell: true }), false);
  assert.deepEqual(created, []);
  assert.deepEqual(item.activityUpdates, []);
});

test("detachEntries detaches every entry that still points at a document", async (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [
      createActivity({
        id: "cast",
        uuid: "Item.web",
        extraFlags: { embedded: { type: "spell", source: { name: "Web" } } },
      }),
      createActivity({ id: "lost", uuid: "Item.gone" }),
    ],
  });

  assert.equal(await new MagicItem(item).detachEntries(), 1);
  assert.deepEqual(
    item.activityUpdates.map((entry) => entry.activityId),
    ["cast"],
  );
});

test("syncEntries leaves the detached entries alone", async (t) => {
  installFoundry(t, {
    uuidDocuments: { "Item.copy": { name: "Copy", toObject: () => ({ name: "Copy" }) } },
  });
  const item = createItem({
    activities: [
      createActivity({
        id: "cast",
        uuid: "Item.copy",
        extraFlags: { detached: true, embedded: { type: "spell", source: { name: "Copy" } } },
      }),
    ],
    flags: { tables: [{ uuid: "RollTable.copy", name: "Table", detached: true }] },
  });

  assert.deepEqual(await new MagicItem(item).syncEntries(), { synced: 0, orphaned: 0, detached: 2 });
  assert.deepEqual(item.activityUpdates, []);
  assert.deepEqual(item.updates, []);
});

test("a detached entry reports its own copy instead of the link state", (t) => {
  installFoundry(t);
  const item = createItem({
    activities: [
      createActivity({
        id: "cast",
        uuid: "Item.copy",
        extraFlags: { detached: true, embedded: { type: "spell" } },
      }),
    ],
    flags: { tables: [{ uuid: "RollTable.copy", name: "Table", detached: true, embedded: { type: "table" } }] },
  });
  const entries = new Map(new MagicItem(item).entries.map((entry) => [entry.id, entry]));

  assert.equal(entries.get("cast").link, "detached");
  assert.equal(entries.get("cast").detached, true);
  assert.equal(entries.get("cast").canDetach, false);
  assert.equal(entries.get("RollTable.copy").link, "detached");
  assert.equal(entries.get("RollTable.copy").canDetach, false);
});

test("entry resolves an entry by identifier, name or object", (t) => {
  installFoundry(t);
  const item = createItem({ activities: [createActivity({ id: "cast", name: "Fireball" })] });
  const magicItem = new MagicItem(item);
  const [entry] = magicItem.entries;

  assert.equal(magicItem.entry("cast").id, "cast");
  assert.equal(magicItem.entry("Fireball").id, "cast");
  assert.equal(magicItem.entry(entry), entry);
  assert.equal(magicItem.entry("missing"), undefined);
  assert.equal(magicItem.entry(null), undefined);
});

test("setEnabled stores the flag that decides whether the module manages the item", async (t) => {
  installFoundry(t);
  const item = createItem({});

  await new MagicItem(item).setEnabled(false);
  assert.deepEqual(item.updates, [{ [`flags.${MODULE_ID}.enabled`]: false }]);
});
