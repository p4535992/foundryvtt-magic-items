/**
 * Exercise the actor-level access to the magic items.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";
import { MODULE_ID } from "../src/scripts/constants.js";
import { ActorMagicItems } from "../src/scripts/domain/actor-magic-items.js";

/**
 * Build an item stand-in carrying the fields read by the actor wrapper.
 * @param {{id: string, name: string, type?: string, enabled?: boolean}} options
 * @returns {object}
 */
function createItem({ id, name, type = "weapon", enabled = true }) {
  return {
    id,
    name,
    type,
    flags: { [MODULE_ID]: { enabled } },
    system: { activities: new Map() },
  };
}

test("the actor wrapper lists the enabled magic items and finds them by name", () => {
  const actor = {
    items: [
      createItem({ id: "wand", name: "Wand" }),
      createItem({ id: "staff", name: "Staff", enabled: false }),
      createItem({ id: "loot", name: "Loot", type: "loot" }),
    ],
  };
  const magicItems = new ActorMagicItems(actor);

  assert.deepEqual(
    magicItems.items.map((item) => item.id),
    ["wand"],
  );
  assert.deepEqual(
    magicItems.all.map((item) => item.id),
    ["wand", "staff"],
  );
  assert.equal(magicItems.find("Staff").id, "staff");
  assert.equal(magicItems.find("wand").name, "Wand");
  assert.equal(magicItems.find("Missing"), undefined);
});

/**
 * Install the Foundry globals read while building the entries.
 * @param {import("node:test").TestContext} t
 * @returns {void}
 */
function installGame(t) {
  const previous = { game: globalThis.game, foundry: globalThis.foundry };
  globalThis.game = { i18n: { lang: "en", localize: (key) => key } };
  globalThis.foundry = {
    utils: {
      mergeObject: (target, source, { inplace = true } = {}) => Object.assign(inplace ? target : {}, source),
      deepClone: (value) => structuredClone(value),
    },
  };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
}

test("the actor wrapper refuses to use an entry that does not exist", async (t) => {
  installGame(t);
  const actor = { items: [createItem({ id: "wand", name: "Wand" })] };
  const magicItems = new ActorMagicItems(actor);

  assert.equal(await magicItems.use("Wand", "Fireball"), false);
  assert.equal(await magicItems.use("Missing", "Fireball"), false);
});
