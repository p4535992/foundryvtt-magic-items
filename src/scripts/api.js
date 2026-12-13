/**
 * Expose the client API and track its initialization.
 * @module
 */

/** @import { LifecycleStatus, ModuleStatus, SettingsView } from "./types.js" */

import { getModuleVersion, MODULE_ID, MODULE_TITLE } from "./constants.js";
import { ActorMagicItems } from "./domain/actor-magic-items.js";
import { createMagicItem, MagicItem } from "./domain/magic-item.js";
import { moduleSocket } from "./socket/module-socket.js";

/**
 * Expose module readiness, configuration and the query service.
 */
export class ModuleApi {
  #status = "initializing";
  #error = null;
  #whenReady;
  #resolveReady;
  #rejectReady;
  #opening = null;
  #openApplication;
  #socket;

  /**
   * Create the lifecycle controller and its readiness promise.
   * @param {{openApplication?: () => Promise<SettingsView>, socket?: typeof moduleSocket}} [options]
   */
  constructor({ openApplication = openModuleSettings, socket = moduleSocket } = {}) {
    this.#openApplication = openApplication;
    this.#socket = socket;
    this.#whenReady = new Promise((resolve, reject) => {
      this.#resolveReady = resolve;
      this.#rejectReady = reject;
    });
    // Startup reports failures even when no external consumer is waiting yet.
    void this.#whenReady.catch(() => {});
  }

  /**
   * Foundry package identifier.
   * @returns {string}
   */
  get id() {
    return MODULE_ID;
  }

  /**
   * Display title of the installed module.
   * @returns {string}
   */
  get title() {
    return MODULE_TITLE;
  }

  /**
   * Installed manifest version.
   * @returns {string}
   */
  get version() {
    return getModuleVersion();
  }

  /**
   * Whether initialization completed successfully.
   * @returns {boolean}
   */
  get ready() {
    return this.#status === "ready";
  }

  /**
   * Current lifecycle state.
   * @returns {LifecycleStatus}
   */
  get status() {
    return this.#status;
  }

  /**
   * Startup error recorded when initialization failed.
   * @returns {Error | null}
   */
  get error() {
    return this.#error;
  }

  /**
   * Wait for this API instance, or reject with its startup error.
   * @returns {Promise<this>}
   */
  get whenReady() {
    return this.#whenReady;
  }

  /**
   * The shared native Foundry query service.
   * @returns {typeof moduleSocket}
   */
  get socket() {
    return this.#socket;
  }

  /**
   * Read serializable diagnostics for this client.
   * @returns {ModuleStatus}
   */
  getStatus() {
    return {
      id: this.id,
      title: this.title,
      version: this.version,
      ready: this.ready,
      status: this.status,
      socketActive: this.#socket?.active ?? false,
      socketProvider: this.#socket?.active ? this.#socket.provider : null,
    };
  }

  /**
   * Render the client settings window, sharing any pending render.
   * @returns {Promise<SettingsView>}
   */
  async open() {
    await this.#whenReady;
    this.#opening ??= Promise.resolve().then(this.#openApplication);
    const operation = this.#opening;
    try {
      return await operation;
    } finally {
      if (this.#opening === operation) this.#opening = null;
    }
  }

  /**
   * Render the client settings window, sharing any pending render.
   * @returns {Promise<SettingsView>}
   */
  openSettings() {
    return this.open();
  }

  /**
   * Resolve a magic item from a document, a UUID or an actor reference.
   *
   * This is the entry point of every item operation: the returned wrapper exposes the entry
   * operations (`entries`, `entry()`, `addSpell()`, `addTable()`, `relinkEntry()`, `detachEntry()`,
   * `syncEntries()`, `use()`, `changeCharges()`, ...) documented in the wiki.
   * @param {object|string} target Item document, item UUID, or `{actor, id}` / `{actor, name}`.
   * @returns {Promise<MagicItem>}
   */
  async item(target) {
    await this.#whenReady;
    if (target?.documentName === "Item" || MagicItem.supports(target)) return createMagicItem(target);

    if (typeof target === "string") {
      const document = await fromUuid(target);
      if (document?.documentName !== "Item") {
        throw new TypeError(`The UUID ${target} does not resolve to an item.`);
      }
      return createMagicItem(document);
    }

    if (target?.actor) {
      const actor = await this.#resolveActor(target.actor);
      const reference = target.id ?? target.name;
      const document = Array.from(actor.items ?? []).find((item) => item.id === reference || item.name === reference);
      if (!document) throw new TypeError(`The actor ${actor.name} has no item named ${reference}.`);
      return createMagicItem(document);
    }

    throw new TypeError("The magic item reference must be an item document, a UUID or an actor reference.");
  }

  /**
   * Read the magic items of an actor, so a macro can start from the actor instead of the item.
   * @param {object|string} target Actor document or actor UUID.
   * @returns {Promise<ActorMagicItems>}
   */
  async actor(target) {
    await this.#whenReady;
    return new ActorMagicItems(await this.#resolveActor(target));
  }

  /**
   * List the magic items of the world, or of an actor when one is given.
   * @param {object|string} [target] Actor document or actor UUID.
   * @returns {Promise<MagicItem[]>}
   */
  async items(target) {
    if (target) return (await this.actor(target)).all;
    await this.#whenReady;
    return Array.from(globalThis.game?.items ?? [])
      .filter((item) => MagicItem.supports(item))
      .map((item) => createMagicItem(item));
  }

  /**
   * Resolve an actor document from a document or a UUID.
   * @param {object|string} target Actor document or actor UUID.
   * @returns {Promise<object>}
   */
  async #resolveActor(target) {
    const actor = typeof target === "string" ? await fromUuid(target) : target;
    if (actor?.documentName !== "Actor") throw new TypeError("The reference does not resolve to an actor.");
    return actor;
  }

  /**
   * Resolve the readiness promise after initialization completes.
   * @internal
   * @returns {void}
   */
  _markReady() {
    if (this.#status !== "initializing") return;
    this.#status = "ready";
    this.#resolveReady(this);
  }

  /**
   * Reject readiness and retain the startup failure.
   * @internal
   * @param {unknown} error
   * @returns {void}
   */
  _failInitialization(error) {
    if (this.#status !== "initializing") return;
    this.#error = error instanceof Error ? error : new Error(String(error));
    this.#status = "failed";
    this.#rejectReady(this.#error);
  }
}

let settingsApplication;

/**
 * Create or reuse the module settings application.
 * @returns {Promise<SettingsView>}
 */
async function openModuleSettings() {
  if (!settingsApplication) {
    const { ModuleSettingsApplication } = await import("./applications/module-settings.js");
    settingsApplication = new ModuleSettingsApplication();
  }
  await settingsApplication.render({ force: true });
  return settingsApplication;
}

/** Shared API registered on the installed Foundry module. */
export const moduleApi = new ModuleApi();
/**
 * Complete the shared API's startup.
 * @returns {void}
 */
export const markModuleReady = () => moduleApi._markReady();
/**
 * Record a failure in the shared API.
 * @param {unknown} error
 * @returns {void}
 */
export const failModuleInitialization = (error) => moduleApi._failInitialization(error);
