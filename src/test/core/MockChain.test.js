import { strict as assert } from 'assert';
import { MockChain } from '@fizzwiz/mockchain';

describe('MockChain', function() {

  it('should resolve immediately with .resolve()', async function() {
    const value = 42;
    const chain = MockChain.resolve(value);
    const result = await chain;
    assert.equal(result, value);
  });

  it('should reject immediately with .reject()', async function() {
    const error = new Error('fail');
    const chain = MockChain.reject(error);
    await assert.rejects(() => chain, error);
  });

  it('should allow external .mock()', async function() {
    const chain = new MockChain(undefined, false); // no autoStart
    const leaf = chain.then(v => v * 2);
    chain.mock(21);
    const result = await leaf;
    assert.equal(result, 42);
  });

  it('should allow external .fail()', async function() {
    const chain = new MockChain(undefined, false); // no autoStart
    const leaf = chain.catch(err => err.message);
    const error = new Error('oops');
    chain.fail(error);
    const result = await leaf;
    assert.equal(result, 'oops');
  });

  it('should support .mockAfter()', async function() {
    const chain = new MockChain(undefined, false);
    const leaf = chain.then(v => v);
    const start = Date.now();
    chain.mockAfter(50, 99);
    const result = await leaf;
    assert.equal(result, 99);
    assert.ok(Date.now() - start >= 45, 'delayed resolution expected');
  });

  it('should support .failAfter()', async function() {
    const chain = new MockChain(undefined, false);
    const leaf = chain.catch(err => err.message);
    const error = new Error('delayed');
    chain.failAfter(50, error);
    const result = await leaf;
    assert.equal(result, 'delayed');
  });

  it('should wrap a raw promise with from()', async function() {
    const chain = MockChain.from(Promise.resolve(123));
    const result = await chain;
    assert.equal(result, 123);
  });

  it('should wrap fetch with fromResponse() and mock()', async function() {
    const fakeResponse = new Response(JSON.stringify({ ok: true }));
    const chain = MockChain.fromResponse('/fake', {}, false); // autoStart = false
    chain.mock(fakeResponse);
    const res = await chain;
    const json = await res.json();
    assert.deepEqual(json, { ok: true });
  });

  it('should return placeholder if fromResponse() called with undefined', async function() {
    const chain = MockChain.fromResponse(undefined, undefined, false);
    chain.mock(new Response(JSON.stringify({ mocked: true })));
    const res = await chain;
    const json = await res.json();
    assert.deepEqual(json, { mocked: true });
  });

  it('should wrap a WebSocket message with fromMessage() and mock()', async function() {
    const ws = { on: () => {}, off: () => {} };
    const chain = MockChain.fromMessage(ws, false, false); // no autoStart
    const mockData = { data: 'test' };
    chain.mock(mockData);
    const result = await chain;
    assert.deepEqual(result, mockData);
  });

  it('should return placeholder if fromMessage() called with undefined', async function() {
    const chain = MockChain.fromMessage(undefined, false, false);
    const mockMsg = { data: 'mocked' };
    chain.mock(mockMsg);
    const result = await chain;
    assert.deepEqual(result, mockMsg);
  });

  it('should wrap a generic event with fromEvent() and mock()', async function() {
    const emitter = { on: () => {}, off: () => {} };
    const chain = MockChain.fromEvent(emitter, 'data', false, false);
    const mockValue = 777;
    chain.mock(mockValue);
    const result = await chain;
    assert.equal(result, mockValue);
  });

  it('should return placeholder if fromEvent() called with undefined', async function() {
    const chain = MockChain.fromEvent(undefined, 'any', false, false);
    const mockVal = 'manual trigger';
    chain.mock(mockVal);
    const result = await chain;
    assert.equal(result, mockVal);
  });

  it('should expose .root as the topmost parent', async function() {
    const root = new MockChain(undefined, false);
    const child = root.then(x => x + 1).then(x => x * 2);

    assert.equal(child.root, root, 'root reference must propagate');
    root.mock(3);

    const result = await child;
    assert.equal(result, 8);
  });

  it('should allow mocking an intermediate parent in the chain', async function() {
    const chain = new MockChain(undefined, false);
    const mid = chain.then(v => v + 1);
    const end = mid.then(v => v * 2);

    mid.mock(10); // simulate downstream bypass
    const result = await end;
    assert.equal(result, 20);
  });

  it('should propagate errors through .fail() in parent', async function() {
    const chain = new MockChain(undefined, false);
    const mid = chain.then(v => v * 2);
    const end = mid.catch(() => 999);

    chain.fail(new Error('boom'));
    const result = await end;
    assert.equal(result, 999);
  });

  it('should work with .finally()', async function() {
    let finalized = false;
    const chain = new MockChain(undefined, false);
    const resultPromise = chain.finally(() => { finalized = true; });
    chain.mock('ok');
    await resultPromise;
    assert.ok(finalized, 'finally must execute');
  });

  it('should chain properly through from() and maintain parent reference', async function() {
    const root = MockChain.from(Promise.resolve(1));
    const child = root.then(v => v + 1);
    assert.equal(child.parent, root);
    const result = await child;
    assert.equal(result, 2);
  });

  it('should mock root to resolve downstream chains', async function() {
    const chain = MockChain.fromResponse('/api', {}, false);
    const downstream = chain.then(res => res.json());
    const fakeResponse = new Response(JSON.stringify({ ok: true }));

    chain.root.mock(fakeResponse);
    const data = await downstream;
    assert.deepEqual(data, { ok: true });
  });

});
