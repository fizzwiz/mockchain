/**
 * A mockable Promise subclass for deterministic asynchronous testing.
 *
 * `MockChain` extends native Promise and allows external control over
 * resolution and rejection at any node in the chain. Each instance tracks
 * its parent (via `.parent`) and can expose the root via `.root`.
 *
 * By default, executors run immediately unless `autoStart = false` is passed.
 * Non-auto-start chains wait for explicit `.mock()` or `.fail()` calls to resolve.
 *
 * @class
 * @extends Promise
 */
export class MockChain extends Promise {

  /**
   * Constructs a new mockable promise chain node.
   *
   * @constructor
   * @param {Function} [executor] - Standard Promise executor `(resolve, reject) => void`.
   * @param {boolean} [autoStart=true] - If `false`, the executor will not run automatically
   *                                    until `.mock()` or `.fail()` is manually called.
   * @param {MockChain|null} [parent=null] - Optional reference to the previous node in the chain.
   */
  constructor(executor, autoStart = true, parent = null) {
    let _resolve, _reject;

    super((resolve, reject) => {
      _resolve = resolve;
      _reject = reject;

      // Auto-run the executor only when autoStart is true
      if (typeof executor === 'function' && autoStart) {
        queueMicrotask(() => {
          try {
            executor(_resolve, _reject);
          } catch (err) {
            _reject(err);
          }
        });
      }
    });

    /**
     * Internal resolve reference.
     * @private
     * @type {Function}
     */
    this._resolve = _resolve;

    /**
     * Internal reject reference.
     * @private
     * @type {Function}
     */
    this._reject = _reject;

    /**
     * Whether this chain node starts automatically.
     * @instance
     * @type {boolean}
     */
    this.autoStart = autoStart;

    /**
     * Reference to the previous chain node.
     * @instance
     * @type {MockChain|null}
     */
    this.parent = parent;
  }

  /**
   * Ensures that chained calls (`super.then`, etc.) return native Promises
   * rather than inheriting the MockChain constructor.
   * @returns {PromiseConstructor} The base Promise constructor.
   */
  static get [Symbol.species]() { return Promise; }

  // ---------------------------------------------------------------------------
  // 🔗 Chain Introspection
  // ---------------------------------------------------------------------------

  /**
   * The first (root) node in this chain.
   * Traverses `.parent` links recursively until the root node is found.
   * @type {MockChain}
   * @readonly
   */
  get root() { return this.parent?.root || this; }

  // ---------------------------------------------------------------------------
  // 🧩 External Control
  // ---------------------------------------------------------------------------

  /**
   * Resolves this node manually with a given value.
   * @param {*} value - The resolution value.
   * @returns {void}
   */
  mock(value) { this._resolve(value); }

  /**
   * Rejects this node manually with a given error or reason.
   * @param {*} error - The rejection reason.
   * @returns {void}
   */
  fail(error) { this._reject(error); }

  /**
   * Resolves this node after a specified delay.
   * Useful for simulating latency or deferred resolution.
   * @param {number} ms - Delay in milliseconds.
   * @param {*} value - The resolution value.
   * @returns {void}
   */
  mockAfter(ms, value) { setTimeout(() => this.mock(value), ms); }

  /**
   * Rejects this node after a specified delay.
   * Useful for simulating timeouts or delayed errors.
   * @param {number} ms - Delay in milliseconds.
   * @param {*} error - The rejection reason.
   * @returns {void}
   */
  failAfter(ms, error) { setTimeout(() => this.fail(error), ms); }

  // ---------------------------------------------------------------------------
  // 🔄 Promise Overrides
  // ---------------------------------------------------------------------------

  /**
   * Chains a `.then()` call and returns a new MockChain node.
   * @override
   * @param {Function} [onFulfilled] - Fulfillment callback.
   * @param {Function} [onRejected] - Rejection callback.
   * @returns {MockChain} A new chain node wrapping the result.
   */
  then(onFulfilled, onRejected) {
    return MockChain.from(super.then(onFulfilled, onRejected), true, this);
  }

  /**
   * Chains a `.catch()` call and returns a new MockChain node.
   * @override
   * @param {Function} [onRejected] - Rejection callback.
   * @returns {MockChain} A new chain node wrapping the result.
   */
  catch(onRejected) {
    return MockChain.from(super.catch(onRejected), true, this);
  }

  /**
   * Chains a `.finally()` call and returns a new MockChain node.
   * @override
   * @param {Function} [onFinally] - Finalization callback.
   * @returns {MockChain} A new chain node wrapping the result.
   */
  finally(onFinally) {
    return MockChain.from(super.finally(onFinally), true, this);
  }

  // ---------------------------------------------------------------------------
  // 🏗️ Static Constructors
  // ---------------------------------------------------------------------------

  /**
   * Creates an immediately resolved MockChain.
   * @static
   * @param {*} value - The resolved value.
   * @returns {MockChain}
   */
  static resolve(value) {
    return new MockChain(resolve => resolve(value));
  }

  /**
   * Creates an immediately rejected MockChain.
   * @static
   * @param {*} reason - The rejection reason.
   * @returns {MockChain}
   */
  static reject(reason) {
    return new MockChain((_, reject) => reject(reason));
  }

  /**
   * Wraps any Promise or value into a MockChain.
   * @static
   * @param {Promise|*} promise - Promise or value to wrap.
   * @param {boolean} [autoStart=true] - Whether to start execution immediately.
   * @param {MockChain|null} [parent=null] - Optional reference to the parent node.
   * @returns {MockChain} A new chain wrapping the provided promise or value.
   */
  static from(promise, autoStart = true, parent = null) {
    return new MockChain(
      (resolve, reject) => Promise.resolve(promise).then(resolve, reject),
      autoStart,
      parent
    );
  }

  /**
   * Wraps a `fetch()` call in a MockChain, allowing test-time control.
   * Returns a non-auto-start placeholder if `url` is omitted.
   * @static
   * @param {string|undefined} url - URL to fetch, or `undefined` for placeholder.
   * @param {RequestInit} [opts] - Optional fetch options.
   * @param {boolean} [autoStart=true] - Whether to start execution immediately.
   * @returns {MockChain} A mockable chain for fetch results.
   */
  static fromResponse(url, opts, autoStart = true) {
    if (!autoStart) return new MockChain(() => {}, false);
    return MockChain.from(fetch(url, opts), autoStart);
  }

  /**
   * Wraps a WebSocket `message` listener in a MockChain.
   * @static
   * @param {WebSocket|undefined} ws - The WebSocket instance or `undefined` for placeholder.
   * @param {Function} [isMessage=() => true] - Predicate to filter which messages resolve.
   * @param {boolean} [attach=false] - Whether to attach the listener immediately.
   * @param {boolean} [autoStart=true] - Whether to auto-start the listener.
   * @returns {MockChain} A mockable chain for WebSocket messages.
   */
  static fromMessage(ws, isMessage = () => true, attach = false, autoStart = true) {
    if (!autoStart) return new MockChain(() => {}, false);
    return MockChain.fromEvent(ws, 'message', isMessage, attach, autoStart);
  }

  /**
   * Wraps any event emitter or target in a MockChain.
   * Can be used for Node.js `EventEmitter` or browser `EventTarget`.
   * @static
   * @param {EventTarget|EventEmitter|undefined} emitter - The event source, or `undefined` for placeholder.
   * @param {string} eventName - The event name to listen for.
   * @param {Function} [isEvent=() => true] - Predicate to filter which events resolve.
   * @param {boolean} [attach=false] - Whether to attach the listener immediately.
   * @param {boolean} [autoStart=true] - Whether to start execution immediately.
   * @returns {MockChain} A mockable chain that resolves when the event fires.
   */
  static fromEvent(emitter, eventName, isEvent = () => true, attach = false, autoStart = true) {
    if (!autoStart) return new MockChain(() => {}, false);

    return new MockChain(resolve => {
      const handler = (...args) => {
        if (!isEvent(...args)) return;
        resolve(args.length <= 1 ? args[0] : args);

        if (attach) {
          emitter.off
            ? emitter.off(eventName, handler)
            : emitter.removeEventListener(eventName, handler);
        }
      };
      if (attach) {
        emitter.on
          ? emitter.on(eventName, handler)
          : emitter.addEventListener(eventName, handler);
      }
    }, autoStart);
  }
}
