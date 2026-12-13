/**
 * Apply the saved logging preference.
 * @module
 */

import { initializeSettings } from "../settings.js";

/**
 * Apply the saved logging preference.
 *
 * The module API is exposed only on `game.modules.get("magicitems").api`; no global alias is
 * published, so a macro reads it from the module registry.
 * @returns {void}
 */
export function onSetup() {
  initializeSettings();
}
