/**
 * Model the magic item configuration of a dnd5e item.
 *
 * Entries are native activities flagged as magic item entries, charges live in
 * `system.uses` and only the settings without a native equivalent are stored in
 * `flags.magicitems`.
 * @module
 */

import { MODULE_ID, translationKey } from "../constants.js";
import { logger } from "../logger.js";
import { buildCastActivity, buildFeatActivities } from "./activity-builder.js";

/** Item types that can carry magic item configuration. */
export const ACCEPTED_ITEM_TYPES = Object.freeze(["weapon", "equipment", "consumable", "tool", "backpack", "feat"]);

/** Defaults of the module flag, merged over the stored value. */
const DEFAULT_FLAGS = Object.freeze({
  enabled: false,
  equipped: false,
  attuned: false,
  sorting: "l",
  destroy: false,
  destroyCheck: "d1",
  destroyDC: 0,
  destroyFlavorText: "",
  tables: [],
});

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
  }

  /**
   * Test whether an item type can carry magic item configuration.
   * @param {object} document The candidate document.
   * @returns {boolean}
   */
  static supports(document) {
    return ACCEPTED_ITEM_TYPES.includes(document?.type);
  }

  /**
   * Test whether the current user may see the tab.
   * @returns {boolean}
   */
  static isAllowed() {
    return game.user.isGM || !game.settings.get(MODULE_ID, "hideFromPlayers");
  }

  /**
   * Ensure a physical magic item carries the `mgc` property.
   *
   * dnd5e only lists the cast activities of an item in the actor spellbook, and only keeps them
   * usable, while `system.magicAvailable` is true, which for physical items requires `mgc`.
   * @param {object} item The item document being created or updated.
   * @param {object} [changes] The update data, mutated in place; omitted while creating.
   * @returns {void}
   */
  static ensureMagical(item, changes) {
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
    const activities = this.activities
      .map((activity) => ({
        id: activity.id,
        kind: "activity",
        name: activity.name,
        img: activity.img,
        level: activity.type === "cast" ? Number(activity.spell?.level ?? 0) : null,
        cost: String(activity.consumption?.targets?.[0]?.value ?? "1"),
        isSpell: activity.type === "cast",
        spellbook: Boolean(activity.spell?.spellbook),
      }))
      .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.name.localeCompare(b.name, game.i18n.lang));

    const tables = this.tables.map((table) => ({
      id: table.uuid,
      kind: "table",
      name: table.name ?? table.uuid,
      img: table.img ?? "icons/svg/d20-black.svg",
      level: null,
      cost: String(table.cost ?? "1"),
      isSpell: false,
      spellbook: false,
      usage: table.usage ?? "u3",
    }));

    return [...activities, ...tables];
  }

  /**
   * Test whether a document is already an entry of this item.
   * @param {string} uuid
   * @returns {boolean}
   */
  hasSource(uuid) {
    if (this.tables.some((table) => table.uuid === uuid)) return true;
    return this.activities.some((activity) => activity.flags?.[MODULE_ID]?.sourceUuid === uuid);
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
    await this.item.createActivity("cast", buildCastActivity(spell), { renderSheet: false });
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
      await this.item.createActivity(data.type, data, { renderSheet: false });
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
    tables.push({ uuid: table.uuid, name: table.name, img: table.img, usage: "u3", cost: "1" });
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
      await this.item.deleteActivity(entry.id);
      return;
    }
    const tables = this.tables.filter((table) => table.uuid !== entry.id);
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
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
        type: "itemUses",
        target: "",
        value: String(cost),
        scaling: { mode: "", formula: "" },
      });
    await this.item.updateActivity(entry.id, { consumption });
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
    await this.item.updateActivity(entry.id, { spell: { spellbook: !activity.spell.spellbook } });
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
    await this.item.system.activities.get(entry.id)?.use();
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
   * @param {object} document The item drawn from the roll table.
   * @returns {Promise<void>}
   */
  async #useDrawnItem(document) {
    const actor = this.item.actor;
    if (!actor) return;

    const data = document.toObject();
    delete data._id;
    const [item] = await actor.createEmbeddedDocuments("Item", [data]);
    await item?.use();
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
