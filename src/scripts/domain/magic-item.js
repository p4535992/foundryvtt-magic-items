/**
 * Model the magic item configuration of an item.
 *
 * Entries are native activities flagged as magic item entries, charges live in
 * `system.uses` and only the settings without a native equivalent are stored in
 * `flags.magicitems`. The system-specific primitives come from the system profile, so the same
 * class drives dnd5e and Black Flag.
 * @module
 */

import { MODULE_ID, translationKey } from "../constants.js";
import { logger } from "../logger.js";
import { getSystemProfile } from "../systems/current.js";
import { dnd5eSystem } from "../systems/dnd5e.js";
import { buildCastActivity, buildFeatActivities } from "./activity-builder.js";
import { Pf2eMagicItem } from "./pf2e-magic-item.js";

/** Item types that can carry magic item configuration on dnd5e. */
export const ACCEPTED_ITEM_TYPES = Object.freeze(["weapon", "equipment", "consumable", "tool", "backpack", "feat"]);

/** Defaults of the module flag, merged over the stored value. */
const DEFAULT_FLAGS = Object.freeze({
  enabled: false,
  sorting: "l",
  destroy: false,
  destroyCheck: "d1",
  destroyDC: 0,
  destroyFlavorText: "",
  tables: [],
});

/** Folder that receives the documents materialized from embedded references. */
const EMBEDDED_FOLDER = "Magic Items: Embedded";

/**
 * Resolve a document reference without a database lookup.
 * @param {string} [uuid] The document UUID.
 * @returns {object|null} The resolved document, or `null`.
 */
function resolveSync(uuid) {
  if (!uuid || typeof globalThis.fromUuidSync !== "function") return null;
  try {
    return globalThis.fromUuidSync(uuid, { strict: false }) ?? null;
  } catch {
    return null;
  }
}

/**
 * Read the linked spell of a Cast activity.
 *
 * dnd5e keeps it in `activity.spell`; Black Flag keeps the Cast data model in `activity.system`.
 * @param {object} activity The activity document.
 * @returns {object|undefined} The spell block of the activity.
 */
function castSpell(activity) {
  return activity?.spell ?? activity?.system?.spell;
}

/**
 * Resolve a document reference, treating a malformed UUID as a missing document.
 * @param {string} [uuid] The document UUID.
 * @returns {Promise<object|null>} The resolved document, or `null`.
 */
async function resolveDocument(uuid) {
  if (!uuid) return null;
  try {
    return (await fromUuid(uuid)) ?? null;
  } catch {
    return null;
  }
}

/**
 * Describe where the document referenced by an entry lives.
 * @param {string} [uuid] The document UUID.
 * @returns {"compendium"|"world"|"missing"} The link state shown by the entry LED.
 */
function linkState(uuid) {
  const document = resolveSync(uuid);
  if (!document) return "missing";
  return document.pack ? "compendium" : "world";
}

/**
 * Describe the link state of a feat entry.
 *
 * A feat is stored as a clone, so the entry always carries its own copy and only the reachability of
 * the feat it was cloned from can change.
 * @param {string} [sourceUuid] UUID of the feat the entry was cloned from.
 * @returns {"embedded"|"missing"} The link state shown by the entry LED.
 */
function featLinkState(sourceUuid) {
  if (!sourceUuid) return "embedded";
  return resolveSync(sourceUuid) ? "embedded" : "missing";
}

/**
 * Build the copy stored inside an item for a document reference.
 * @param {"spell"|"table"} type The kind of document.
 * @param {object} document The source document.
 * @returns {{type: string, uuid: string, source: object}} The copy stored in the module flag.
 */
function snapshot(type, document) {
  return { type, uuid: document.uuid, source: embeddableSource(document) };
}

/**
 * Strip the fields that must not travel with an embedded document copy.
 * @param {object} document The source document.
 * @returns {object} The copy stored in the item.
 */
function embeddableSource(document) {
  const source = document.toObject();
  for (const key of ["_id", "_key", "_stats", "folder", "ownership", "sort"]) delete source[key];
  return source;
}

/**
 * Find or create the world folder used by materialized documents.
 * @param {"Item"|"RollTable"} type The folder document type.
 * @returns {Promise<string|null>} The folder id, or `null` when it cannot be created.
 */
async function embeddedFolder(type) {
  const folders = game.folders ?? [];
  const existing = folders.find?.((folder) => folder.type === type && folder.name === EMBEDDED_FOLDER);
  if (existing) return existing.id;
  const created = await globalThis.Folder?.create?.({ name: EMBEDDED_FOLDER, type, color: "#8900bf" });
  return created?.id ?? null;
}

/** Localization keys of the available entry sortings. */
const SORTING_KEYS = Object.freeze({
  l: "SheetSortByLevel",
  a: "SheetSortAlphabetically",
});

/** Localization keys of the available destruction checks. */
const DESTROY_CHECK_KEYS = Object.freeze({
  d1: "DestroyCheckAlways",
  d2: "DestroyCheck1D20",
  d3: "DestroyCheckCustomDC",
});

/** Localization keys of the available roll table usages. */
const TABLE_USAGE_KEYS = Object.freeze({
  u1: "TableUsageAsSpell",
  u2: "TableUsageAsFeat",
  u3: "TableUsageTriggerOnUsage",
});

/**
 * Localize a key map.
 * @param {Record<string, string>} keys
 * @returns {Record<string, string>}
 */
function localize(keys) {
  return Object.fromEntries(
    Object.entries(keys).map(([key, value]) => [key, game.i18n.localize(translationKey(value))]),
  );
}

/**
 * Read the magic item configuration of an item document.
 */
export class MagicItem {
  /**
   * @param {object} item The item document owning the configuration.
   */
  constructor(item) {
    this.item = item;
    this.system = getSystemProfile() ?? dnd5eSystem;
  }

  /**
   * Test whether an item type can carry magic item configuration.
   * @param {object} document The candidate document.
   * @returns {boolean}
   */
  static supports(document) {
    return (getSystemProfile() ?? dnd5eSystem).supports(document);
  }

  /**
   * Test whether the current user may see the tab.
   * @returns {boolean}
   */
  static isAllowed() {
    return game.user.isGM || !game.settings.get(MODULE_ID, "hideFromPlayers");
  }

  /**
   * Ensure a physical magic item carries the property the system needs.
   *
   * The system profile owns this step: dnd5e adds `mgc`, Black Flag and PF2e need nothing.
   * @param {object} item The item document being created or updated.
   * @param {object} [changes] The update data, mutated in place; omitted while creating.
   * @returns {void}
   */
  static ensureMagical(item, changes) {
    (getSystemProfile() ?? dnd5eSystem).ensureMagical(item, changes);
  }

  /**
   * Stored configuration merged over the defaults.
   * @returns {object}
   */
  get flags() {
    return foundry.utils.mergeObject({ ...DEFAULT_FLAGS }, this.item.flags?.[MODULE_ID] ?? {}, { inplace: false });
  }

  /**
   * Whether the item behaves as a magic item.
   * @returns {boolean}
   */
  get enabled() {
    return Boolean(this.flags.enabled);
  }

  /**
   * Identifier of the wrapped item.
   * @returns {string}
   */
  get id() {
    return this.item.id;
  }

  /**
   * Name of the wrapped item.
   * @returns {string}
   */
  get name() {
    return this.item.name;
  }

  /**
   * UUID of the wrapped item.
   * @returns {string}
   */
  get uuid() {
    return this.item.uuid;
  }

  /**
   * Enable or disable the magic item mechanism of the item.
   *
   * A disabled item is a plain dnd5e item: the module stops applying its charges, destruction,
   * spellbook filtering and reference snapshots to it, while the activities it already carries stay
   * native dnd5e activities.
   * @param {boolean} [enabled] Whether the module manages the item.
   * @returns {Promise<void>}
   */
  async setEnabled(enabled = true) {
    await this.item.update({ [`flags.${MODULE_ID}.enabled`]: Boolean(enabled) });
  }

  /**
   * Current charges and recovery profile, read from the native item uses.
   * @returns {object}
   */
  get uses() {
    const uses = this.item.system?.uses ?? {};
    const recovery = uses.recovery?.[0] ?? { period: "lr", type: "recoverAll", formula: "" };
    return {
      value: Number(uses.value ?? 0),
      max: uses.max ?? "",
      period: recovery.period,
      type: recovery.type,
      formula: recovery.formula ?? "",
    };
  }

  /**
   * Localized entry sorting options.
   * @returns {Record<string, string>}
   */
  get sortingOptions() {
    return localize(SORTING_KEYS);
  }

  /**
   * Localized destruction check options.
   * @returns {Record<string, string>}
   */
  get destroyChecks() {
    return localize(DESTROY_CHECK_KEYS);
  }

  /**
   * Localized roll table usage options.
   * @returns {Record<string, string>}
   */
  get tableUsages() {
    return localize(TABLE_USAGE_KEYS);
  }

  /**
   * Roll table entries stored in the module flag.
   * @returns {object[]}
   */
  get tables() {
    const tables = this.flags.tables;
    return Array.isArray(tables) ? tables : [];
  }

  /**
   * Activities flagged as magic item entries.
   * @returns {object[]}
   */
  get activities() {
    return Array.from(this.item.system?.activities ?? []).filter(
      (activity) => activity.flags?.[MODULE_ID]?.entry === true,
    );
  }

  /**
   * Entries displayed in the tab: flagged activities followed by the roll tables.
   * @returns {object[]}
   */
  get entries() {
    const activities = this.activities.map((activity) => this.#activityEntry(activity));
    const collator = new Intl.Collator(game.i18n.lang);
    activities.sort((a, b) =>
      this.flags.sorting === "a"
        ? collator.compare(a.name, b.name)
        : (a.level ?? 0) - (b.level ?? 0) || collator.compare(a.name, b.name),
    );

    return [...activities, ...this.tables.map((table) => this.#tableEntry(table))];
  }

  /**
   * Create an activity on the wrapped item with the API of the running system.
   *
   * dnd5e exposes `createActivity` on the item; Black Flag keeps the activities in
   * `system.activities` and creates them through an item update.
   * @param {string} type Activity type.
   * @param {object} data Activity data.
   * @returns {Promise<object|null>} The created activity, when the system returns it.
   */
  async #createActivity(type, data) {
    const prepared = this.system.prepareActivity?.(data) ?? data;
    if (typeof this.item.createActivity === "function") {
      return this.item.createActivity(type, prepared, { renderSheet: false });
    }

    const id = foundry.utils.randomID();
    await this.item.update({ [`system.activities.${id}`]: { _id: id, type, ...prepared } });
    return this.item.system?.activities?.get(id) ?? null;
  }

  /**
   * Update an activity of the wrapped item with the API of the running system.
   * @param {string} id Activity id.
   * @param {object} data Activity changes.
   * @returns {Promise<void>}
   */
  async #updateActivity(id, data) {
    if (typeof this.item.updateActivity === "function") {
      await this.item.updateActivity(id, data);
      return;
    }

    // Black Flag keeps the Cast data model in `system`, so the spell block moves with it.
    const { spell, ...rest } = data;
    const changes = spell ? { ...rest, system: { spell } } : rest;
    await this.item.update({ [`system.activities.${id}`]: changes });
  }

  /**
   * Delete an activity of the wrapped item with the API of the running system.
   * @param {string} id Activity id.
   * @returns {Promise<void>}
   */
  async #deleteActivity(id) {
    if (typeof this.item.deleteActivity === "function") {
      await this.item.deleteActivity(id);
      return;
    }

    await this.item.update({ [`system.activities.-=${id}`]: null });
  }

  /**
   * Find an entry by identifier, by name, or the entry object itself.
   * @param {object|string} reference Entry object, activity id, table uuid or entry name.
   * @returns {object|undefined} The entry returned by {@link MagicItem#entries}.
   */
  entry(reference) {
    if (!reference) return undefined;
    if (typeof reference === "object") return reference;
    return (
      this.entries.find((entry) => entry.id === reference) ?? this.entries.find((entry) => entry.name === reference)
    );
  }

  /**
   * Build the tab entry of a flagged activity.
   * @param {object} activity The activity document.
   * @returns {object}
   */
  #activityEntry(activity) {
    const flags = activity.flags?.[MODULE_ID] ?? {};
    const isSpell = activity.type === "cast";
    const detached = Boolean(flags.detached);
    const link = detached
      ? "detached"
      : isSpell
        ? linkState(castSpell(activity)?.uuid)
        : featLinkState(flags.sourceUuid);
    // A feat is a clone, so its copy is the entry itself; every other entry stores a copy on creation.
    const hasCopy = Boolean(flags.embedded) || !isSpell;
    const target = activity.consumption?.targets?.[0] ?? {};

    return {
      id: activity.id,
      kind: "activity",
      name: activity.name,
      img: activity.img,
      level: isSpell ? Number(castSpell(activity)?.level ?? castSpell(activity)?.circle ?? 0) : null,
      cost: String(target.value ?? "1"),
      isSpell,
      spellbook: Boolean(castSpell(activity)?.spellbook),
      usage: undefined,
      link,
      detached,
      hasCopy,
      canEmbed: isSpell && !hasCopy && link !== "missing",
      canDetach: isSpell && !detached && link !== "missing",
      embedded: Boolean(flags.embedded),
      uses: {
        max: String(activity.uses?.max ?? ""),
        value: Number(activity.uses?.value ?? 0),
        period: activity.uses?.recovery?.[0]?.period ?? "lr",
        type: activity.uses?.recovery?.[0]?.type ?? "recoverAll",
      },
      visibility: {
        attunement: Boolean(activity.visibility?.requireAttunement),
        identification: Boolean(activity.visibility?.requireIdentification),
        magic: Boolean(activity.visibility?.requireMagic),
        equipped: Boolean(flags.requireEquipped),
      },
      challenge: isSpell
        ? {
            ability: castSpell(activity)?.ability ?? "",
            attack: castSpell(activity)?.challenge?.attack ?? "",
            save: castSpell(activity)?.challenge?.save ?? "",
            override: Boolean(castSpell(activity)?.challenge?.override),
          }
        : null,
      scaling: {
        mode: target.scaling?.mode ?? "",
        formula: target.scaling?.formula ?? "",
      },
    };
  }

  /**
   * Build the tab entry of a stored roll table.
   * @param {object} table The stored table row.
   * @returns {object}
   */
  #tableEntry(table) {
    const detached = Boolean(table.detached);
    const link = detached ? "detached" : linkState(table.uuid);

    return {
      id: table.uuid,
      kind: "table",
      name: table.name ?? table.uuid,
      img: table.img ?? this.system.tableIcon,
      level: null,
      cost: String(table.cost ?? "1"),
      isSpell: false,
      spellbook: false,
      usage: table.usage ?? "u3",
      link,
      detached,
      hasCopy: Boolean(table.embedded),
      canEmbed: !table.embedded && link !== "missing",
      canDetach: !detached && link !== "missing",
      embedded: Boolean(table.embedded),
      uses: null,
      visibility: null,
      challenge: null,
      scaling: null,
    };
  }

  /**
   * Test whether a document is already an entry of this item.
   * @param {string} uuid
   * @returns {boolean}
   */
  hasSource(uuid) {
    if (this.tables.some((table) => table.uuid === uuid || table.sourceUuid === uuid)) return true;
    return this.activities.some(
      (activity) => activity.flags?.[MODULE_ID]?.sourceUuid === uuid || castSpell(activity)?.uuid === uuid,
    );
  }

  /**
   * Add a dropped document as an entry.
   * @param {object} document The spell, feat or roll table to add.
   * @returns {Promise<boolean>} Whether the document was added.
   */
  async addEntity(document) {
    if (!document) return false;
    if (document.type === "spell") return this.addSpell(document);
    if (document.type === "feat") return this.addFeat(document);
    if (document.documentName === "RollTable") return this.addTable(document);
    return false;
  }

  /**
   * Add a spell as a Cast activity.
   * @param {object} spell The spell item.
   * @returns {Promise<boolean>}
   */
  async addSpell(spell) {
    if (this.hasSource(spell.uuid)) return false;
    const data = buildCastActivity(spell);
    data.flags[MODULE_ID].embedded = snapshot("spell", spell);
    await this.#createActivity("cast", data);
    return true;
  }

  /**
   * Add a feat by cloning its activities.
   * @param {object} feat The feat item.
   * @returns {Promise<boolean>}
   */
  async addFeat(feat) {
    if (this.hasSource(feat.uuid)) return false;
    for (const data of buildFeatActivities(feat)) {
      await this.#createActivity(data.type, data);
    }
    return true;
  }

  /**
   * Add a roll table entry, stored in the module flag.
   * @param {object} table The roll table document.
   * @returns {Promise<boolean>}
   */
  async addTable(table) {
    if (this.hasSource(table.uuid)) return false;
    const tables = [...this.tables];
    tables.push({
      uuid: table.uuid,
      name: table.name,
      img: table.img,
      usage: "u3",
      cost: "1",
      embedded: snapshot("table", table),
    });
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
    return true;
  }

  /**
   * Remove an entry from the item.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<void>}
   */
  async removeEntry(entry) {
    if (entry.kind === "activity") {
      await this.#deleteActivity(entry.id);
      return;
    }
    const tables = this.tables.filter((table) => table.uuid !== entry.id);
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
  }

  /**
   * Re-link an entry to another document, replacing a broken or outdated reference.
   *
   * Dropping a spell or a roll table on an entry row rewires the entry instead of adding a second
   * one, which is how a red (missing) reference is repaired without rebuilding the item.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {object} document The new spell or roll table.
   * @returns {Promise<boolean>} Whether the entry was re-linked.
   */
  async relinkEntry(entry, document) {
    if (!document) return false;
    if (entry.kind === "table") return this.#relinkTable(entry, document);
    return this.#relinkActivity(entry, document);
  }

  /**
   * Point a Cast activity at another spell.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {object} document The new spell.
   * @returns {Promise<boolean>}
   */
  async #relinkActivity(entry, document) {
    if (entry.kind !== "activity" || !entry.isSpell || document.type !== "spell") return false;
    const activity = this.item.system.activities.get(entry.id);
    if (!activity) return false;

    await this.#updateActivity(entry.id, {
      name: document.name,
      img: document.img,
      spell: { uuid: document.uuid, level: this.system.spellLevel(document) },
      flags: { [MODULE_ID]: { embedded: snapshot("spell", document), detached: false, sourceUuid: document.uuid } },
    });
    return true;
  }

  /**
   * Point a stored table entry at another roll table.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {object} document The new roll table.
   * @returns {Promise<boolean>}
   */
  async #relinkTable(entry, document) {
    if (entry.kind !== "table" || document.documentName !== "RollTable") return false;
    const index = this.tables.findIndex((table) => table.uuid === entry.id);
    if (index < 0) return false;

    const tables = this.tables.map((row, position) =>
      position === index
        ? {
            uuid: document.uuid,
            name: document.name,
            img: document.img,
            usage: row.usage ?? "u3",
            cost: row.cost ?? "1",
            embedded: snapshot("table", document),
          }
        : row,
    );
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
    return true;
  }

  /**
   * Store a copy of every resolvable entry.
   * @returns {Promise<number>} How many entries now carry an embedded copy.
   */
  async embedEntries() {
    let embedded = 0;
    for (const entry of this.entries) {
      if (entry.embedded || entry.link === "missing") continue;
      if (await this.embedEntry(entry)) embedded += 1;
    }
    return embedded;
  }

  /**
   * Cut the link of every entry, so the copy stored in the item becomes the document it uses.
   * @returns {Promise<number>} How many entries were detached.
   */
  async detachEntries() {
    let detached = 0;
    for (const entry of this.entries) {
      if (await this.detachEntry(entry)) detached += 1;
    }
    return detached;
  }

  /**
   * Cut the link of an entry, forcing the stored copy to win.
   *
   * The linked document is the one dnd5e uses at runtime, so the only way to make the copy win is to
   * stop pointing at the original: the copy is materialized in the `Magic Items: Embedded` world
   * folder, the entry is repointed to it and marked as detached. `relinkEntry` attaches the entry to
   * a document again.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<boolean>} Whether the entry was detached.
   */
  async detachEntry(entry) {
    if (entry.kind === "table") return this.#detachTable(entry);
    return this.#detachActivity(entry);
  }

  /**
   * Detach a Cast activity by materializing its copy.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<boolean>}
   */
  async #detachActivity(entry) {
    if (entry.kind !== "activity" || !entry.isSpell || entry.detached) return false;
    const activity = this.item.system.activities.get(entry.id);
    if (!activity) return false;

    const uuid = castSpell(activity)?.uuid;
    const source = activity.flags?.[MODULE_ID]?.embedded?.source ?? null;
    const data = source ?? (await this.#readSource(uuid));
    const item = await this.#createEmbedded("Item", data);
    if (!item) return false;

    await this.#updateActivity(entry.id, {
      spell: { uuid: item.uuid },
      flags: { [MODULE_ID]: { detached: true, embedded: { type: "spell", uuid, source: data } } },
    });
    return true;
  }

  /**
   * Detach a stored table entry by materializing its copy.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<boolean>}
   */
  async #detachTable(entry) {
    if (entry.kind !== "table") return false;
    const index = this.tables.findIndex((table) => table.uuid === entry.id);
    if (index < 0) return false;

    const row = this.tables[index];
    if (row.detached) return false;

    const data = row.embedded?.source ?? (await this.#readSource(row.uuid));
    const table = await this.#createEmbedded("RollTable", data);
    if (!table) return false;

    const tables = this.tables.map((candidate, position) =>
      position === index
        ? {
            ...candidate,
            uuid: table.uuid,
            sourceUuid: row.sourceUuid ?? row.uuid,
            embedded: { type: "table", uuid: row.uuid, source: data },
            detached: true,
          }
        : candidate,
    );
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
    return true;
  }

  /**
   * Read the copy of a document that is still reachable.
   * @param {string} [uuid] The document UUID.
   * @returns {Promise<object|null>} The embeddable source, or `null`.
   */
  async #readSource(uuid) {
    const document = await resolveDocument(uuid);
    return document ? embeddableSource(document) : null;
  }

  /**
   * Remove every entry from the item, both the flagged activities and the stored roll tables.
   * @returns {Promise<number>} How many entries were removed.
   */
  async clearEntries() {
    const activities = this.activities.map((activity) => activity.id);
    for (const id of activities) await this.#deleteActivity(id);

    const tables = this.tables.length;
    if (tables) await this.item.update({ [`flags.${MODULE_ID}.tables`]: [] });
    return activities.length + tables;
  }

  /**
   * Refresh the copy of every entry from the document it was created from.
   *
   * Automatic synchronisation is not possible: a compendium document can change without any
   * notification reaching the item, and a mass update is too dangerous to run unprompted. The sheet
   * exposes this as a manual action; the entry keeps its copy when the original cannot be found.
   * A detached entry is skipped: its copy is the document it uses, so refreshing it from the old
   * original would undo the detach.
   * @returns {Promise<{synced: number, orphaned: number, detached: number}>} How many entries were
   * refreshed, how many kept their copy because the original is missing and how many were skipped
   * because they are detached.
   */
  async syncEntries() {
    const summary = { synced: 0, orphaned: 0, detached: 0 };
    const feats = new Map();

    for (const activity of this.activities) {
      if (activity.type === "cast") {
        if (activity.flags?.[MODULE_ID]?.detached) {
          summary.detached += 1;
          continue;
        }
        const uuid = castSpell(activity)?.uuid;
        const spell = await resolveDocument(uuid);
        if (!spell) {
          summary.orphaned += 1;
          continue;
        }
        await this.#updateActivity(activity.id, {
          name: spell.name,
          img: spell.img,
          spell: { level: this.system.spellLevel(spell) },
          flags: { [MODULE_ID]: { embedded: { type: "spell", uuid, source: embeddableSource(spell) } } },
        });
        summary.synced += 1;
        continue;
      }

      const sourceUuid = activity.flags?.[MODULE_ID]?.sourceUuid;
      if (!sourceUuid) continue;
      feats.set(sourceUuid, [...(feats.get(sourceUuid) ?? []), activity]);
    }

    for (const [uuid, rows] of feats) {
      const feat = await resolveDocument(uuid);
      if (!feat) {
        summary.orphaned += rows.length;
        continue;
      }
      await this.#refreshFeat(feat, rows);
      summary.synced += rows.length;
    }

    const tables = [];
    let changed = false;
    for (const table of this.tables) {
      if (table.detached) {
        summary.detached += 1;
        tables.push(table);
        continue;
      }
      const document = await resolveDocument(table.uuid);
      if (!document) {
        summary.orphaned += 1;
        tables.push(table);
        continue;
      }
      tables.push({
        ...table,
        name: document.name,
        img: document.img,
        embedded: { type: "table", uuid: table.uuid, source: embeddableSource(document) },
      });
      changed = true;
      summary.synced += 1;
    }
    if (changed) await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });

    return summary;
  }

  /**
   * Rebuild the activities cloned from a feat.
   *
   * A feat is stored as a clone rather than as a reference, so refreshing it means recreating the
   * activities; the per-entry settings (cost, uses, visibility) are kept by position.
   * @param {object} feat The current feat document.
   * @param {object[]} rows The activities cloned from the feat.
   * @returns {Promise<void>}
   */
  async #refreshFeat(feat, rows) {
    const ordered = [...rows].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    const previous = ordered.map((row) => {
      const source = row.toObject?.() ?? {};
      const target = source.consumption?.targets?.[0] ?? row.consumption?.targets?.[0] ?? {};
      return {
        cost: String(target.value ?? "1"),
        scaling: target.scaling ?? null,
        uses: source.uses ?? row.uses ?? null,
        visibility: source.visibility ?? row.visibility ?? null,
        requireEquipped: Boolean(row.flags?.[MODULE_ID]?.requireEquipped),
      };
    });

    for (const row of ordered) await this.#deleteActivity(row.id);

    const data = buildFeatActivities(feat, { cost: previous[0]?.cost ?? "1" });
    for (const [index, entry] of data.entries()) {
      const kept = previous[index];
      if (kept?.uses) entry.uses = kept.uses;
      if (kept?.visibility) entry.visibility = kept.visibility;
      if (kept?.scaling) entry.consumption.targets[0].scaling = kept.scaling;
      if (kept?.requireEquipped) entry.flags[MODULE_ID].requireEquipped = true;
      await this.#createActivity(entry.type, entry);
    }
  }

  /**
   * Store the charge cost of an entry.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {string} cost Charges consumed by a single use.
   * @returns {Promise<void>}
   */
  async setEntryCost(entry, cost) {
    if (entry.kind === "table") {
      const tables = this.tables.map((table) => (table.uuid === entry.id ? { ...table, cost: String(cost) } : table));
      await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
      return;
    }

    const activity = this.item.system.activities.get(entry.id);
    if (!activity) return;
    const consumption = foundry.utils.deepClone(activity.toObject().consumption ?? { targets: [] });
    consumption.targets ??= [];
    if (consumption.targets.length) consumption.targets[0].value = String(cost);
    else
      consumption.targets.push({
        type: this.system.consumptionType ?? "itemUses",
        target: "",
        value: String(cost),
        scaling: { mode: "", formula: "" },
      });
    await this.#updateActivity(entry.id, { consumption });
  }

  /**
   * Store the usage mode of a roll table entry.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {string} usage Usage key (`u1` as spell, `u2` as feat, `u3` at use).
   * @returns {Promise<void>}
   */
  async setTableUsage(entry, usage) {
    if (entry.kind !== "table") return;
    const tables = this.tables.map((table) => (table.uuid === entry.id ? { ...table, usage } : table));
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
  }

  /**
   * Toggle whether a Cast activity is listed in the actor spellbook.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<void>}
   */
  async toggleSpellbook(entry) {
    if (entry.kind !== "activity" || !entry.isSpell) return;
    const activity = this.item.system.activities.get(entry.id);
    if (!activity) return;
    await this.#updateActivity(entry.id, { spell: { spellbook: !castSpell(activity)?.spellbook } });
  }

  /**
   * Store the per-entry limited uses of an activity.
   *
   * dnd5e keeps a `uses` block on every activity, independent from the item charges, so a single
   * entry can be limited (e.g. `1` per `Day`) without touching the shared item uses.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {{max?: string, period?: string, type?: string, formula?: string}} [uses] The new profile.
   * @returns {Promise<void>}
   */
  async setEntryUses(entry, { max = "", period, type, formula } = {}) {
    if (entry.kind !== "activity") return;
    const activity = this.item.system.activities.get(entry.id);
    if (!activity) return;

    const current = activity.uses?.recovery?.[0] ?? { period: "lr", type: "recoverAll", formula: "" };
    const recovery = {
      period: period ?? current.period,
      type: type ?? current.type,
      formula: formula ?? current.formula ?? "",
    };
    if (recovery.period === "recharge" && !recovery.formula) recovery.formula = "6";

    const uses = { max: String(max ?? ""), recovery: [recovery] };
    if (Number(max) < Number(activity.uses?.spent ?? 0)) uses.spent = 0;
    await this.#updateActivity(entry.id, { uses });
  }

  /**
   * Store the visibility requirements of an activity entry.
   *
   * Attunement, identification and magic are native `activity.visibility` fields enforced by
   * dnd5e; the equipped requirement has no native equivalent and is stored in the module flag.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {{attunement?: boolean, identification?: boolean, magic?: boolean, equipped?: boolean}} [patch]
   * @returns {Promise<void>}
   */
  async setEntryVisibility(entry, patch = {}) {
    if (entry.kind !== "activity") return;
    const activity = this.item.system.activities.get(entry.id);
    if (!activity) return;

    const current = activity.visibility ?? {};
    const visibility = {
      requireAttunement: Boolean(patch.attunement ?? current.requireAttunement),
      requireIdentification: Boolean(patch.identification ?? current.requireIdentification),
      requireMagic: Boolean(patch.magic ?? current.requireMagic),
    };
    const requireEquipped = Boolean(patch.equipped ?? activity.flags?.[MODULE_ID]?.requireEquipped);

    await this.#updateActivity(entry.id, { visibility, flags: { [MODULE_ID]: { requireEquipped } } });
  }

  /**
   * Store the attack and saving throw override of a Cast activity.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {{ability?: string, attack?: string, save?: string, override?: boolean}} [patch]
   * @returns {Promise<void>}
   */
  async setEntryChallenge(entry, patch = {}) {
    if (entry.kind !== "activity" || !entry.isSpell) return;
    if (!this.system.config().supportsChallenge) return;
    const activity = this.item.system.activities.get(entry.id);
    if (!castSpell(activity)) return;

    const current = castSpell(activity)?.challenge ?? {};
    const challenge = {
      attack: patch.attack ?? current.attack ?? "",
      save: patch.save ?? current.save ?? "",
      override: Boolean(patch.override ?? current.override),
    };
    await this.#updateActivity(entry.id, {
      spell: { ability: patch.ability ?? castSpell(activity)?.ability ?? "", challenge },
    });
  }

  /**
   * Store the consumption scaling of an activity entry.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @param {{mode?: string, formula?: string}} [scaling] `level` scales the cost with the cast level.
   * @returns {Promise<void>}
   */
  async setEntryScaling(entry, { mode = "", formula = "" } = {}) {
    if (entry.kind !== "activity") return;
    if (!this.system.config().supportsScaling) return;
    const activity = this.item.system.activities.get(entry.id);
    if (!activity) return;

    const consumption = foundry.utils.deepClone(activity.toObject().consumption ?? { targets: [] });
    consumption.targets ??= [];
    if (!consumption.targets.length) {
      consumption.targets.push({
        type: this.system.consumptionType ?? "itemUses",
        target: "",
        value: entry.cost ?? "1",
        scaling: { mode: "", formula: "" },
      });
    }
    consumption.targets[0].scaling = { mode, formula };
    await this.#updateActivity(entry.id, { consumption });
  }

  /**
   * Store a copy of the referenced document inside the item, so the entry keeps working without
   * the compendium or world document it was created from.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<boolean>} Whether the entry now carries an embedded copy.
   */
  async embedEntry(entry) {
    if (entry.kind === "table") return this.#embedTable(entry);
    return this.#embedActivity(entry);
  }

  /**
   * Embed the spell referenced by a Cast activity.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<boolean>}
   */
  async #embedActivity(entry) {
    if (entry.kind !== "activity" || !entry.isSpell || entry.embedded) return false;
    const activity = this.item.system.activities.get(entry.id);
    const uuid = castSpell(activity)?.uuid;
    if (!uuid) return false;

    const spell = await fromUuid(uuid);
    if (!spell) return false;
    await this.#updateActivity(entry.id, {
      flags: { [MODULE_ID]: { embedded: { type: "spell", uuid, source: embeddableSource(spell) } } },
    });
    return true;
  }

  /**
   * Embed the roll table referenced by a stored table entry.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<boolean>}
   */
  async #embedTable(entry) {
    if (entry.kind !== "table") return false;
    const index = this.tables.findIndex((table) => table.uuid === entry.id);
    if (index < 0 || this.tables[index].embedded) return false;

    const table = await fromUuid(entry.id);
    if (!table) return false;
    const tables = this.tables.map((row, position) =>
      position === index
        ? { ...row, embedded: { type: "table", uuid: row.uuid, source: embeddableSource(table) } }
        : row,
    );
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
    return true;
  }

  /**
   * Replace an external reference to a document that is being deleted with an embedded copy.
   *
   * Deleting a spell or a roll table from the world (or from a compendium) would otherwise leave
   * every magic item that uses it with a broken reference; the snapshot keeps those items working.
   * An entry that already carries a copy is refreshed from the deleted document, which is the last
   * chance to capture its final state.
   * @param {string} uuid The UUID of the deleted document.
   * @param {object} document The deleted document, still readable in memory.
   * @returns {Promise<boolean>} Whether a reference was snapshotted.
   */
  async snapshotReference(uuid, document) {
    if (!uuid || !document) return false;
    let changed = false;

    for (const activity of this.activities) {
      if (activity.type !== "cast" || castSpell(activity)?.uuid !== uuid) continue;
      await this.#updateActivity(activity.id, {
        flags: { [MODULE_ID]: { embedded: { type: "spell", uuid, source: embeddableSource(document) } } },
      });
      changed = true;
    }

    const index = this.tables.findIndex((row) => row.uuid === uuid);
    if (index >= 0) {
      const tables = this.tables.map((row, position) =>
        position === index ? { ...row, embedded: { type: "table", uuid, source: embeddableSource(document) } } : row,
      );
      await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
      changed = true;
    }

    return changed;
  }

  /**
   * Snapshot a deleted document into every world and actor item that references it.
   * @param {object} document The deleted item or roll table.
   * @returns {Promise<number>} How many items received a snapshot.
   */
  static async snapshotReferences(document) {
    const uuid = document?.uuid;
    if (!uuid) return 0;

    const items = [
      ...(globalThis.game?.items?.contents ?? []),
      ...(globalThis.game?.actors?.contents ?? []).flatMap((actor) => actor.items?.contents ?? []),
    ];

    let count = 0;
    for (const item of items) {
      if (item === document || item.uuid === uuid) continue;
      if (!item.flags?.[MODULE_ID]?.enabled) continue;
      if (await new MagicItem(item).snapshotReference(uuid, document)) count += 1;
    }
    return count;
  }

  /**
   * Use an entry: run its activity or draw from its roll table.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<void>}
   */
  async use(entry) {
    if (entry.kind === "table") {
      await this.useTable(entry);
      return;
    }

    const activity = this.item.system.activities.get(entry.id);
    if (!activity) return;
    await this.system.useActivity(activity);

    // Black Flag does not spend the charges of a Cast activity, so the module does it and checks
    // the destruction; the other activities consume their target natively.
    if (this.system.consumesCast === false && activity.type === "cast") {
      const cost = Math.max(Number(entry.cost) || 0, 0);
      if (cost > 0) await this.changeCharges(-cost);
      await this.checkDestruction();
    }
  }

  /**
   * Recreate the documents of the embedded references that no longer resolve.
   *
   * Runs when an item is imported into a world without the compendium it was built from: the
   * embedded copies are written to the world folder and the entry references are repointed.
   * @returns {Promise<number>} How many documents were materialized.
   */
  async materializeEmbedded() {
    let created = 0;

    for (const activity of this.activities) {
      const embedded = activity.flags?.[MODULE_ID]?.embedded;
      if (embedded?.type !== "spell" || resolveSync(castSpell(activity)?.uuid)) continue;
      const item = await this.#createEmbedded("Item", embedded.source);
      if (!item) continue;
      await this.#updateActivity(activity.id, { spell: { uuid: item.uuid } });
      created += 1;
    }

    const tables = [];
    let changed = false;
    for (const row of this.tables) {
      if (row.embedded?.type !== "table" || resolveSync(row.uuid)) {
        tables.push(row);
        continue;
      }
      const table = await this.#createEmbedded("RollTable", row.embedded.source);
      tables.push(table ? { ...row, uuid: table.uuid } : row);
      if (table) {
        changed = true;
        created += 1;
      }
    }
    if (changed) await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });

    return created;
  }

  /**
   * Create a world document from an embedded source.
   * @param {"Item"|"RollTable"} type The document type.
   * @param {object} source The embedded source.
   * @returns {Promise<object|null>} The created document, or `null`.
   */
  async #createEmbedded(type, source) {
    const document = globalThis[type];
    if (!source || typeof document?.create !== "function") return null;
    const folder = await embeddedFolder(type);
    return document.create({ ...foundry.utils.deepClone(source), folder }, { renderSheet: false });
  }

  /**
   * Draw from a roll table entry, spending its charges and using the drawn items.
   * @param {object} entry The entry returned by {@link MagicItem#entries}.
   * @returns {Promise<void>}
   */
  async useTable(entry) {
    const table = await fromUuid(entry.id);
    if (!table) {
      logger.warn(`The roll table ${entry.id} of ${this.item.name} could not be resolved.`);
      return;
    }

    const cost = Math.max(Number(entry.cost) || 0, 0);
    if (!(await this.#confirmCharges(cost, entry))) return;

    const { results = [] } = (await table.draw({ displayChat: true })) ?? {};
    for (const result of results) {
      if (result.type !== "document" || !result.documentUuid) continue;
      const document = await fromUuid(result.documentUuid);
      if (document?.documentName === "Item") await this.#useDrawnItem(document);
    }

    if (cost > 0) {
      await this.changeCharges(-cost);
      await this.checkDestruction();
    }
  }

  /**
   * Ask for confirmation when an entry costs more charges than the item has left.
   * @param {number} cost Charges consumed by the entry.
   * @param {object} entry The entry being used.
   * @returns {Promise<boolean>} Whether the usage should proceed.
   */
  async #confirmCharges(cost, entry) {
    const uses = this.item.system?.uses;
    if (!uses || cost <= 0 || Number(uses.value ?? 0) >= cost) return true;

    const message = game.i18n.localize(translationKey("SheetNoChargesMessage"));
    return foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize(translationKey("SheetDialogTitle")) },
      content: `<p><b>${this.item.name}</b> ${message} <b>${entry.name}</b></p>`,
      yes: { label: game.i18n.localize(translationKey("SheetDialogUseAnyway")) },
      no: { label: game.i18n.localize(translationKey("SheetDialogClose")) },
      modal: true,
      rejectClose: false,
    });
  }

  /**
   * Create a drawn item on the owning actor and use it.
   *
   * dnd5e items are used through `use()`; Black Flag has no such entry point, so the item posts its
   * own card instead of leaving the drawn item unused.
   * @param {object} document The item drawn from the roll table.
   * @returns {Promise<void>}
   */
  async #useDrawnItem(document) {
    const actor = this.item.actor;
    if (!actor) return;

    const data = document.toObject();
    delete data._id;
    const [item] = await actor.createEmbeddedDocuments("Item", [data]);
    if (!item) return;
    if (typeof item.use === "function") await item.use();
    else await item.toMessage?.();
  }

  /**
   * Roll the destruction check when the last charge was spent.
   * @returns {Promise<boolean>} Whether the item was destroyed.
   */
  async checkDestruction() {
    const flags = this.flags;
    const uses = this.item.system?.uses;
    if (!flags.destroy || !uses || Number(uses.value ?? 0) > 0) return false;
    if (!this.item.parent?.items?.has(this.item.id)) return false;

    const check = flags.destroyCheck ?? "d1";
    if (check === "d2" || check === "d3") {
      const roll = await new Roll("1d20").evaluate();
      const destroyed = check === "d2" ? roll.total === 1 : roll.total <= Number(flags.destroyDC ?? 0);
      const outcome = destroyed ? "MagicItemDestroyCheckFailure" : "MagicItemDestroyCheckSuccess";
      await roll.toMessage({
        flavor: `<b>${this.item.name}</b> ${game.i18n.localize(translationKey("MagicItemDestroyCheck"))} - ${game.i18n.localize(translationKey(outcome))}`,
        speaker: ChatMessage.getSpeaker({ actor: this.item.actor }),
      });
      if (!destroyed) return false;
    }

    await this.#destroy();
    return true;
  }

  /**
   * Destroy one copy of the item and announce it in chat.
   * @returns {Promise<void>}
   */
  async #destroy() {
    const item = this.item;
    const actor = item.actor;
    const quantity = Number(foundry.utils.getProperty(item, "system.quantity") ?? 1);
    const flavor = this.flags.destroyFlavorText || game.i18n.localize(translationKey("MagicItemDestroy"));

    if (actor && quantity > 1) {
      await actor.updateEmbeddedDocuments("Item", [
        { _id: item.id, "system.quantity": quantity - 1, "system.uses.spent": 0 },
      ]);
    } else if (actor) {
      await actor.deleteEmbeddedDocuments("Item", [item.id]);
    }

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<b>${item.name}</b> ${flavor}`,
    });
  }

  /**
   * Change the current charges.
   * @param {number} amount Signed amount applied to the current value.
   * @returns {Promise<void>}
   */
  async changeCharges(amount) {
    const uses = this.item.system?.uses;
    if (!uses) return;
    const max = Number(uses.max) || 0;
    const value = Math.clamp(Number(uses.value ?? 0) + amount, 0, max);
    await this.item.update({ "system.uses.spent": max - value });
  }

  /**
   * Store the maximum number of charges.
   * @param {string} max Formula or number of charges.
   * @returns {Promise<void>}
   */
  async setUsesMax(max) {
    await this.item.update({ "system.uses.max": String(max) });
  }

  /**
   * Store the recovery profile of the charges.
   * @param {object} recovery Partial recovery data (`period`, `type`, `formula`).
   * @returns {Promise<void>}
   */
  async setRecovery(recovery) {
    const current = this.item.system?.uses?.recovery?.[0];
    const period = recovery.period ?? current?.period ?? "lr";
    const data = {
      period,
      type: recovery.type ?? current?.type ?? "recoverAll",
      formula: recovery.formula ?? current?.formula ?? "",
    };
    if (period === "recharge" && !data.formula) data.formula = "6";
    await this.item.update({ "system.uses.recovery": [data] });
  }
}

/**
 * Build the configuration object of an item with the class of the running system.
 *
 * dnd5e and Black Flag share the activity engine, so they share {@link MagicItem}; PF2e has no
 * activities and maps its entries on the native embedded spell, so it gets {@link Pf2eMagicItem}.
 * The two classes expose the same surface, which is why the tab, the actor wrapper and the API do
 * not need to know which one they hold.
 * @param {object} item The item document.
 * @returns {MagicItem|Pf2eMagicItem} The configuration object of the item.
 */
export function createMagicItem(item) {
  const profile = getSystemProfile() ?? dnd5eSystem;
  return profile.engine === "pf2e" ? new Pf2eMagicItem(item) : new MagicItem(item);
}
