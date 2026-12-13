/**
 * Read the magic items owned by an actor.
 *
 * The item is the unit of configuration, but a macro usually starts from the actor that owns it:
 * this wrapper resolves the items of an actor and forwards the operations to {@link MagicItem}.
 * @module
 */

import { MODULE_ID } from "../constants.js";
import { createMagicItem, MagicItem } from "./magic-item.js";

/**
 * Expose the magic items of an actor.
 */
export class ActorMagicItems {
  /**
   * @param {object} actor The actor document.
   */
  constructor(actor) {
    this.actor = actor;
  }

  /**
   * Magic items enabled on the actor.
   * @returns {MagicItem[]}
   */
  get items() {
    return this.#supported()
      .filter((item) => item.flags?.[MODULE_ID]?.enabled)
      .map((item) => createMagicItem(item));
  }

  /**
   * Every item of the actor that can carry the magic item configuration, enabled or not.
   * @returns {MagicItem[]}
   */
  get all() {
    return this.#supported().map((item) => createMagicItem(item));
  }

  /**
   * Find an item by identifier or name.
   * @param {string} reference Item id or name.
   * @returns {MagicItem|undefined}
   */
  find(reference) {
    return this.all.find((magicItem) => magicItem.id === reference || magicItem.name === reference);
  }

  /**
   * Use an entry of one of the actor's magic items.
   * @param {string} item Item id or name.
   * @param {string} entry Entry id or name.
   * @returns {Promise<boolean>} Whether the entry was used.
   */
  async use(item, entry) {
    const magicItem = this.find(item);
    const target = magicItem?.entry(entry);
    if (!target) return false;
    await magicItem.use(target);
    return true;
  }

  /**
   * Add a spell, feat or roll table to one of the actor's magic items.
   * @param {string} item Item id or name.
   * @param {object} document The document to add.
   * @returns {Promise<boolean>} Whether the document was added.
   */
  async add(item, document) {
    const magicItem = this.find(item);
    if (!magicItem) return false;
    return magicItem.addEntity(document);
  }

  /**
   * Items of the actor that can carry the magic item configuration.
   * @returns {object[]}
   */
  #supported() {
    return Array.from(this.actor?.items ?? []).filter((item) => MagicItem.supports(item));
  }
}
