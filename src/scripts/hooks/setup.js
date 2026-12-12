/**
 * Initialize the client diagnostics and expose the API to macros.
 * @module
 */

import { moduleApi } from "../api.js";
import { initializeSettings } from "../settings.js";

/**
 * Apply the saved logging preference and publish the legacy global alias.
 * @returns {void}
 */
export function onSetup() {
  initializeSettings();
  // Retained for macros written against the original Magic Items API.
  globalThis.MagicItems = moduleApi;
}
