/**
 * Model the magic item configuration of a PF2e item.
 *
 * PF2e has no activities. A consumable grants a spell by embedding it in `system.spell` (the
 * native mechanism of scrolls, wands and spell gems) and spends `system.uses`; every other item
 * keeps its entries as references in `flags.magicitems`. The public surface matches `MagicItem`, so
 * the API, the actor wrapper and the tab work unchanged.
 * @module
 */

import { MODULE_ID, translationKey } from "../constants.js";
import { logger } from "../logger.js";
import { pf2eSystem } from "../systems/pf2e.js";

/** Defaults of the module flag, merged over the stored value. */
const DEFAULT_FLAGS = Object.freeze({
  enabled: false,
  sorting: "l",
  destroy: false,
  destroyCheck: "d1",
  destroyDC: 0,
  destroyFlavorText: "",
  entries: [],
  tables: [],
});

/** Localization keys of the available entry sortings. */
const SORTING_KEYS = Object.freeze({ l: "SheetSortByLevel", a: "SheetSortAlphabetically" });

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

/** Identifier of the entry backed by the native embedded spell. */
const NATIVE_ENTRY_ID = "system.spell";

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
 * Describe where the document referenced by an entry lives.
 * @param {string} [uuid] The document UUID.
 * @returns {"compendium"|"world"|"missing"} The link state shown by the entry LED.
 */
function linkState(uuid) {
  if (!uuid || typeof globalThis.fromUuidSync !== "function") return "missing";
  let document;
  try {
    document = globalThis.fromUuidSync(uuid, { strict: false });
  } catch {
    return "missing";
  }
  if (!document) return "missing";
  return document.pack ? "compendium" : "world";
}

/**
 * Read the magic item configuration of a PF2e item.
 */
export class Pf2eMagicItem {
  /**
   * @param {object} item The item document owning the configuration.
   */
  constructor(item) {
    this.item = item;
    this.system = pf2eSystem;
  }

  /**
   * Test whether an item type can carry magic item configuration.
   * @param {object} document The candidate document.
   * @returns {boolean}
   */
  static supports(document) {
    return pf2eSystem.supports(document);
  }

  /**
   * Test whether the current user may see the tab.
   * @returns {boolean}
   */
  static isAllowed() {
    return game.user.isGM || !game.settings.get(MODULE_ID, "hideFromPlayers");
  }

  /**
   * PF2e keeps the spell inside the item, so there is no reference to snapshot.
   * @returns {Promise<number>} Always `0`.
   */
  static async snapshotReferences() {
    return 0;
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
   * @param {boolean} [enabled] Whether the module manages the item.
   * @returns {Promise<void>}
   */
  async setEnabled(enabled = true) {
    await this.item.update({ [`flags.${MODULE_ID}.enabled`]: Boolean(enabled) });
  }

  /**
   * Current charges, read from the native item uses.
   * @returns {object}
   */
  get uses() {
    const uses = this.item.system?.uses ?? {};
    return { value: Number(uses.value ?? 0), max: uses.max ?? "", period: "lr", type: "recoverAll", formula: "" };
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
   * Spell and feat references stored in the module flag.
   * @returns {object[]}
   */
  get storedEntries() {
    const entries = this.flags.entries;
    return Array.isArray(entries) ? entries : [];
  }

  /**
   * Entries displayed in the tab: the native embedded spell, the stored references and the tables.
   * @returns {object[]}
   */
  get entries() {
    const collator = new Intl.Collator(game.i18n.lang);
    const sort = (entries) =>
      entries.sort((a, b) =>
        this.flags.sorting === "a"
          ? collator.compare(a.name, b.name)
          : (a.level ?? 0) - (b.level ?? 0) || collator.compare(a.name, b.name),
      );

    const spells = sort([...this.#nativeEntry(), ...this.storedEntries.map((row) => this.#storedEntry(row))]);
    return [...spells, ...this.tables.map((table) => this.#tableEntry(table))];
  }

  /**
   * Find an entry by identifier, by name, or the entry object itself.
   * @param {object|string} reference Entry object, entry uuid or entry name.
   * @returns {object|undefined} The entry returned by {@link Pf2eMagicItem#entries}.
   */
  entry(reference) {
    if (!reference) return undefined;
    if (typeof reference === "object") return reference;
    return (
      this.entries.find((entry) => entry.id === reference) ?? this.entries.find((entry) => entry.name === reference)
    );
  }

  /**
   * Build the entry backed by the native embedded spell.
   * @returns {object[]}
   */
  #nativeEntry() {
    const spell = this.item.type === "consumable" ? this.item.system?.spell : null;
    if (!spell) return [];

    return [
      {
        id: NATIVE_ENTRY_ID,
        kind: "spell",
        native: true,
        name: spell.name ?? this.item.name,
        img: spell.img ?? this.item.img,
        level: this.system.spellLevel(spell),
        cost: "1",
        isSpell: false,
        spellbook: false,
        usage: undefined,
        link: "embedded",
        detached: false,
        hasCopy: true,
        canEmbed: false,
        canDetach: false,
        embedded: true,
        uses: null,
        visibility: null,
        challenge: null,
        scaling: null,
      },
    ];
  }

  /**
   * Build the tab entry of a stored reference.
   * @param {object} row The stored row.
   * @returns {object}
   */
  #storedEntry(row) {
    return {
      id: row.uuid,
      kind: row.kind ?? "spell",
      native: false,
      name: row.name ?? row.uuid,
      img: row.img ?? this.system.tableIcon,
      level: row.level ?? null,
      cost: String(row.cost ?? "1"),
      isSpell: false,
      spellbook: false,
      usage: undefined,
      link: linkState(row.uuid),
      detached: false,
      hasCopy: false,
      canEmbed: false,
      canDetach: false,
      embedded: false,
      uses: null,
      visibility: null,
      challenge: null,
      scaling: null,
    };
  }

  /**
   * Build the tab entry of a stored roll table.
   * @param {object} table The stored table row.
   * @returns {object}
   */
  #tableEntry(table) {
    return {
      id: table.uuid,
      kind: "table",
      native: false,
      name: table.name ?? table.uuid,
      img: table.img ?? this.system.tableIcon,
      level: null,
      cost: String(table.cost ?? "1"),
      isSpell: false,
      spellbook: false,
      usage: table.usage ?? "u3",
      link: linkState(table.uuid),
      detached: false,
      hasCopy: false,
      canEmbed: false,
      canDetach: false,
      embedded: false,
      uses: null,
      visibility: null,
      challenge: null,
      scaling: null,
    };
  }

  /**
   * Test whether a document is already an entry of this item.
   * @param {string} uuid The candidate document UUID.
   * @returns {boolean}
   */
  hasSource(uuid) {
    if (this.flags.nativeSpell && this.flags.nativeSpell === uuid) return true;
    if (this.storedEntries.some((entry) => entry.uuid === uuid)) return true;
    return this.tables.some((table) => table.uuid === uuid);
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
   * Add a spell, natively when the item is a consumable that embeds spells.
   * @param {object} spell The spell item.
   * @returns {Promise<boolean>} Whether the spell was added.
   */
  async addSpell(spell) {
    if (this.hasSource(spell.uuid)) return false;
    if (this.system.canEmbedSpell(this.item) && !this.item.system?.spell) {
      await this.item.update({
        "system.spell": spell.toObject(),
        [`flags.${MODULE_ID}.nativeSpell`]: spell.uuid,
      });
      return true;
    }

    await this.#storeEntry({
      uuid: spell.uuid,
      name: spell.name,
      img: spell.img,
      kind: "spell",
      level: this.system.spellLevel(spell),
      cost: "1",
    });
    return true;
  }

  /**
   * Add a feat as a stored reference.
   * @param {object} feat The feat item.
   * @returns {Promise<boolean>} Whether the feat was added.
   */
  async addFeat(feat) {
    if (this.hasSource(feat.uuid)) return false;
    await this.#storeEntry({ uuid: feat.uuid, name: feat.name, img: feat.img, kind: "feat", level: null, cost: "1" });
    return true;
  }

  /**
   * Add a roll table entry, stored in the module flag.
   * @param {object} table The roll table document.
   * @returns {Promise<boolean>} Whether the table was added.
   */
  async addTable(table) {
    if (this.hasSource(table.uuid)) return false;
    const tables = [...this.tables, { uuid: table.uuid, name: table.name, img: table.img, usage: "u3", cost: "1" }];
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
    return true;
  }

  /**
   * Append a stored entry.
   * @param {object} row The entry to store.
   * @returns {Promise<void>}
   */
  async #storeEntry(row) {
    await this.item.update({ [`flags.${MODULE_ID}.entries`]: [...this.storedEntries, row] });
  }

  /**
   * Remove an entry from the item.
   * @param {object} entry The entry returned by {@link Pf2eMagicItem#entries}.
   * @returns {Promise<void>}
   */
  async removeEntry(entry) {
    if (entry.native) {
      await this.#clearNativeSpell();
      return;
    }

    if (entry.kind === "table") {
      await this.item.update({
        [`flags.${MODULE_ID}.tables`]: this.tables.filter((table) => table.uuid !== entry.id),
      });
      return;
    }

    await this.item.update({
      [`flags.${MODULE_ID}.entries`]: this.storedEntries.filter((row) => row.uuid !== entry.id),
    });
  }

  /**
   * Re-link an entry to another document, replacing a broken or outdated reference.
   * @param {object} entry The entry returned by {@link Pf2eMagicItem#entries}.
   * @param {object} document The new spell, feat or roll table.
   * @returns {Promise<boolean>} Whether the entry was re-linked.
   */
  async relinkEntry(entry, document) {
    if (!document) return false;

    if (entry.native) {
      if (document.type !== "spell") return false;
      await this.item.update({
        "system.spell": document.toObject(),
        [`flags.${MODULE_ID}.nativeSpell`]: document.uuid,
      });
      return true;
    }

    if (entry.kind === "table") {
      if (document.documentName !== "RollTable") return false;
      const tables = this.tables.map((row) =>
        row.uuid === entry.id ? { ...row, uuid: document.uuid, name: document.name, img: document.img } : row,
      );
      await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
      return true;
    }

    if (document.type !== "spell" && document.type !== "feat") return false;
    const entries = this.storedEntries.map((row) =>
      row.uuid === entry.id
        ? {
            ...row,
            uuid: document.uuid,
            name: document.name,
            img: document.img,
            kind: document.type,
            level: document.type === "spell" ? this.system.spellLevel(document) : null,
          }
        : row,
    );
    await this.item.update({ [`flags.${MODULE_ID}.entries`]: entries });
    return true;
  }

  /**
   * Remove every entry from the item.
   * @returns {Promise<number>} How many entries were removed.
   */
  async clearEntries() {
    const count = this.entries.length;
    if (this.item.type === "consumable" && this.item.system?.spell) await this.#clearNativeSpell();
    await this.item.update({ [`flags.${MODULE_ID}.entries`]: [], [`flags.${MODULE_ID}.tables`]: [] });
    return count;
  }

  /**
   * Remove the native embedded spell.
   * @returns {Promise<void>}
   */
  async #clearNativeSpell() {
    const flags = { [`flags.${MODULE_ID}.-=nativeSpell`]: null };
    try {
      await this.item.update({ "system.spell": null, ...flags });
    } catch {
      await this.item.update({ "system.spell": {}, ...flags });
    }
  }

  /**
   * Refresh the stored references from the documents they point to.
   *
   * The native spell is an embedded copy, so it is never refreshed; a reference whose document is
   * gone keeps its stored name and is reported as orphaned.
   * @returns {Promise<{synced: number, orphaned: number, detached: number}>}
   */
  async syncEntries() {
    const summary = { synced: 0, orphaned: 0, detached: 0 };

    const entries = [];
    let entriesChanged = false;
    for (const row of this.storedEntries) {
      const document = await this.#resolve(row.uuid);
      if (!document) {
        summary.orphaned += 1;
        entries.push(row);
        continue;
      }
      entries.push({
        ...row,
        name: document.name,
        img: document.img,
        kind: document.type,
        level: document.type === "spell" ? this.system.spellLevel(document) : null,
      });
      summary.synced += 1;
      entriesChanged = true;
    }
    if (entriesChanged) await this.item.update({ [`flags.${MODULE_ID}.entries`]: entries });

    const tables = [];
    let tablesChanged = false;
    for (const row of this.tables) {
      const document = await this.#resolve(row.uuid);
      if (!document) {
        summary.orphaned += 1;
        tables.push(row);
        continue;
      }
      tables.push({ ...row, name: document.name, img: document.img });
      summary.synced += 1;
      tablesChanged = true;
    }
    if (tablesChanged) await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });

    return summary;
  }

  /**
   * Resolve a document reference, treating a malformed UUID as a missing document.
   * @param {string} [uuid] The document UUID.
   * @returns {Promise<object|null>} The resolved document, or `null`.
   */
  async #resolve(uuid) {
    if (!uuid) return null;
    try {
      return (await fromUuid(uuid)) ?? null;
    } catch {
      return null;
    }
  }

  /**
   * PF2e stores the spell inside the item, so there is nothing to embed.
   * @returns {Promise<number>} Always `0`.
   */
  async embedEntries() {
    return 0;
  }

  /**
   * PF2e stores the spell inside the item, so there is nothing to detach.
   * @returns {Promise<number>} Always `0`.
   */
  async detachEntries() {
    return 0;
  }

  /**
   * PF2e stores the spell inside the item, so there is nothing to embed.
   * @returns {Promise<boolean>} Always `false`.
   */
  async embedEntry() {
    return false;
  }

  /**
   * PF2e stores the spell inside the item, so there is nothing to detach.
   * @returns {Promise<boolean>} Always `false`.
   */
  async detachEntry() {
    return false;
  }

  /**
   * PF2e stores the spell inside the item, so there is nothing to materialize.
   * @returns {Promise<number>} Always `0`.
   */
  async materializeEmbedded() {
    return 0;
  }

  /**
   * PF2e keeps the spell inside the item, so there is no reference to snapshot.
   * @returns {Promise<boolean>} Always `false`.
   */
  async snapshotReference() {
    return false;
  }

  /**
   * Store the charge cost of an entry.
   * @param {object} entry The entry returned by {@link Pf2eMagicItem#entries}.
   * @param {string} cost Charges consumed by a single use.
   * @returns {Promise<void>}
   */
  async setEntryCost(entry, cost) {
    if (entry.native) return;

    if (entry.kind === "table") {
      const tables = this.tables.map((row) => (row.uuid === entry.id ? { ...row, cost: String(cost) } : row));
      await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
      return;
    }

    const entries = this.storedEntries.map((row) => (row.uuid === entry.id ? { ...row, cost: String(cost) } : row));
    await this.item.update({ [`flags.${MODULE_ID}.entries`]: entries });
  }

  /**
   * Store the usage mode of a roll table entry.
   * @param {object} entry The entry returned by {@link Pf2eMagicItem#entries}.
   * @param {string} usage Usage key (`u1` as spell, `u2` as feat, `u3` at use).
   * @returns {Promise<void>}
   */
  async setTableUsage(entry, usage) {
    if (entry.kind !== "table") return;
    const tables = this.tables.map((row) => (row.uuid === entry.id ? { ...row, usage } : row));
    await this.item.update({ [`flags.${MODULE_ID}.tables`]: tables });
  }

  /**
   * PF2e has no per-entry limited uses.
   * @returns {Promise<void>}
   */
  async setEntryUses() {}

  /**
   * PF2e has no activity visibility requirements.
   * @returns {Promise<void>}
   */
  async setEntryVisibility() {}

  /**
   * PF2e has no activity challenge overrides.
   * @returns {Promise<void>}
   */
  async setEntryChallenge() {}

  /**
   * PF2e has no consumption scaling.
   * @returns {Promise<void>}
   */
  async setEntryScaling() {}

  /**
   * PF2e has no spellbook filtering.
   * @returns {Promise<void>}
   */
  async toggleSpellbook() {}

  /**
   * PF2e has no recovery profile for item uses.
   * @returns {Promise<void>}
   */
  async setRecovery() {}

  /**
   * Use an entry: consume the native spell, post the stored document or draw from the table.
   * @param {object} entry The entry returned by {@link Pf2eMagicItem#entries}.
   * @returns {Promise<void>}
   */
  async use(entry) {
    if (entry.kind === "table") {
      await this.useTable(entry);
      return;
    }

    const cost = Math.max(Number(entry.cost) || 0, 0);
    if (!(await this.#confirmCharges(cost, entry))) return;

    if (entry.native) {
      if (this.item.type === "consumable") await this.item.consume?.();
      return;
    }

    const document = await this.#resolve(entry.id);
    if (!document) {
      logger.warn(`The entry ${entry.name} of ${this.item.name} could not be resolved.`);
      return;
    }
    await this.#postEntry(document);

    if (cost > 0) await this.changeCharges(-cost);
  }

  /**
   * Post an entry to chat.
   *
   * PF2e refuses to build a chat card for a document that no actor owns, which is the normal case
   * of a compendium reference, so those entries post their description instead.
   * @param {object} document The resolved document.
   * @returns {Promise<void>}
   */
  async #postEntry(document) {
    if (document.actor) {
      await document.toMessage?.();
      return;
    }

    const source = document.system?.description?.value ?? "";
    const content = await foundry.applications.ux.TextEditor.implementation.enrichHTML(source, {
      relativeTo: document,
      async: true,
    });
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.item.actor }),
      content: `<h3>${document.name}</h3>${content}`,
    });
  }

  /**
   * Draw from a roll table entry, spending its charges and using the drawn items.
   * @param {object} entry The entry returned by {@link Pf2eMagicItem#entries}.
   * @returns {Promise<void>}
   */
  async useTable(entry) {
    const table = await this.#resolve(entry.id);
    if (!table) {
      logger.warn(`The roll table ${entry.id} of ${this.item.name} could not be resolved.`);
      return;
    }

    const cost = Math.max(Number(entry.cost) || 0, 0);
    if (!(await this.#confirmCharges(cost, entry))) return;

    const { results = [] } = (await table.draw({ displayChat: true })) ?? {};
    for (const result of results) {
      if (result.type !== "document" || !result.documentUuid) continue;
      const document = await this.#resolve(result.documentUuid);
      if (document?.documentName === "Item") await this.#useDrawnItem(document);
    }

    if (cost > 0) await this.changeCharges(-cost);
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
    await item?.toMessage?.();
  }

  /**
   * PF2e consumables already destroy themselves when their last use is spent.
   * @returns {Promise<boolean>} Always `false`.
   */
  async checkDestruction() {
    return false;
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
    await this.item.update({ "system.uses.value": value });
  }

  /**
   * Store the maximum number of charges.
   * @param {string} max Number of charges.
   * @returns {Promise<void>}
   */
  async setUsesMax(max) {
    await this.item.update({ "system.uses.max": Number(max) || 0 });
  }
}
