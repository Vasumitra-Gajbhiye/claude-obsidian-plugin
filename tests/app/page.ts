/** Waits until `check` returns something truthy, and returns it. */
export async function until<T>(what: string, check: () => Promise<T> | T, ms = 10_000): Promise<NonNullable<T>> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value as NonNullable<T>;
    if (Date.now() > end) throw new Error(`Gave up waiting for: ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** One window of the test Obsidian, reached through the DevTools Protocol. */
export class Page {
  private next = 1;
  private waiting = new Map<number, { resolve(v: any): void; reject(e: Error): void }>();

  private constructor(private socket: WebSocket) {
    socket.addEventListener("message", (e) => {
      const message = JSON.parse(String(e.data));
      const call = this.waiting.get(message.id);
      this.waiting.delete(message.id);
      if (message.error) call?.reject(new Error(message.error.message));
      else call?.resolve(message.result);
    });
    socket.addEventListener("close", () => {
      for (const call of this.waiting.values()) call.reject(new Error("The window was closed."));
      this.waiting.clear();
    });
  }

  static async connect(url: string): Promise<Page> {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve);
      socket.addEventListener("error", () => reject(new Error(`Couldn't connect to ${url}`)));
    });
    return new Page(socket);
  }

  send(method: string, params: object = {}): Promise<any> {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  /** Runs a function in the window. It is sent as text, so it can only use its own arguments. */
  async run<A extends unknown[], R>(fn: (...args: A) => R, ...args: A): Promise<Awaited<R>> {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", {
      expression: `(${fn})(...${JSON.stringify(args)})`,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }
    return result.value;
  }

  close(): void {
    this.socket.close();
  }
}
