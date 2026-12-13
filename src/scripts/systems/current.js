/**
 * Resolve the system profile of the running world.
 * @module
 */

import { blackFlagSystem } from "./black-flag.js";
import { dnd5eSystem } from "./dnd5e.js";
import { pf2eSystem } from "./pf2e.js";

/** Profiles of the supported game systems, keyed by system id. */
const PROFILES = new Map([dnd5eSystem, blackFlagSystem, pf2eSystem].map((profile) => [profile.id, profile]));

/** Game systems this module can run on. */
export const SUPPORTED_SYSTEMS = Object.freeze([...PROFILES.keys()]);

/**
 * Identifier of the running game system.
 *
 * Unit tests and pre-init code run without `game.system`; they get the dnd5e profile, which is the
 * system the module was written for.
 * @returns {string}
 */
export function getSystemId() {
  return globalThis.game?.system?.id ?? dnd5eSystem.id;
}

/**
 * Profile of the running game system.
 * @returns {object|null} The profile, or `null` when the system is not supported.
 */
export function getSystemProfile() {
  return PROFILES.get(getSystemId()) ?? null;
}

/**
 * Whether the module can run on the current game system.
 * @returns {boolean}
 */
export function isSupportedSystem() {
  return Boolean(getSystemProfile());
}

/**
 * Test whether an item can carry the magic item configuration.
 * @param {object} document The candidate document.
 * @returns {boolean}
 */
export function supportsItem(document) {
  return getSystemProfile()?.supports(document) ?? false;
}
