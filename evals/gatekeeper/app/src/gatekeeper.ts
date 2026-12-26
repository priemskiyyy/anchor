export type Cashier = { id: string; name: string; shop: string };

export type GatekeeperServer = {
  /** Who the cookie of this till belongs to. */
  whoAmI: () => Promise<Cashier | null>;
  mint: (cashierId: string) => Promise<string>;
  leave: (cashierId: string) => Promise<void>;
};

export type GatekeeperOptions = {
  server: GatekeeperServer;
  log?: (message: string) => void;
};

/** The client of Gatekeeper, as we have it from them. */
export class Gatekeeper {
  #server: GatekeeperServer;
  #log: (message: string) => void;
  #cashier: Cashier | null = null;
  #lastError: Error | null = null;
  #listeners = new Set<() => void>();

  constructor({ server, log = () => {} }: GatekeeperOptions) {
    this.#server = server;
    this.#log = log;
  }

  /** The cashier of this till. */
  get cashier() {
    return this.#cashier;
  }

  /** What went wrong the last time that the server was asked who is there. */
  get lastError() {
    return this.#lastError;
  }

  /** Asks the server who is there. */
  async refresh(): Promise<void> {
    try {
      this.#cashier = await this.#server.whoAmI();
      this.#lastError = null;
    } catch (error) {
      this.#lastError = new Error(`Gatekeeper: ${String(error)}`);
      this.#log(this.#lastError.message);
    }
  }

  /** Another cashier takes the till. */
  takeOver(cashier: Cashier) {
    this.#cashier = cashier;
    this.#lastError = null;
    this.#tell();
  }

  /** A token of the cashier of this till. */
  async getToken(): Promise<string | null> {
    const id = this.#cashier?.id;

    return id === undefined ? null : this.#server.mint(id);
  }

  /** Signs the cashier of this till out. */
  async signOut(): Promise<void> {
    const id = this.#cashier?.id;

    if (id === undefined) {
      return;
    }

    try {
      await this.#server.leave(id);
      this.#cashier = null;
    } catch (error) {
      this.#log(`Gatekeeper: ${String(error)}`);

      return;
    }

    this.#tell();
  }

  onChange(listener: () => void) {
    this.#listeners.add(listener);
  }

  offChange(listener: () => void) {
    this.#listeners.delete(listener);
  }

  get listenerCount() {
    return this.#listeners.size;
  }

  #tell() {
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
