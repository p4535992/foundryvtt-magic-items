/**
 * Register services and settings at initialization.
 * @module
 */

import { moduleApi } from "../api.js";
import { registerBabele } from "../babele.js";
import { Pf2eMagicItemTab } from "../features/magic-items/pf2e-tab.js";
import { MagicItemTab } from "../features/magic-items/tab.js";
import { HandlebarsHelpers } from "../handlebars-helpers.js";
import { registerModuleApi } from "../module-registry.js";
import { registerSettings } from "../settings.js";
import { registerSocketHandlers } from "../socket/handlers.js";

/**
 * Register the API, settings, Handlebars helpers, query handlers and translations.
 * @returns {void}
 */
export function onInit() {
  registerModuleApi(moduleApi);
  registerSettings();
  MagicItemTab.register();
  Pf2eMagicItemTab.register();
  HandlebarsHelpers.register();
  registerSocketHandlers();
  registerBabele();
}
