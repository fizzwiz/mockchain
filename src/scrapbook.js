import { MockChain } from "./main/core/MockChain.js";
import assert from "assert";

// Your async-like function
function loadUserProfile(id, autostart = true) {
  return MockChain.fromResponse(`https://api/user/${id}`, {}, autostart)
    .then(res => res.json());
}

// Your test
const chain = loadUserProfile('xxx', false);
chain.root.mock(new Response(JSON.stringify({ name: "Ada Lovelace" })));
const user = await chain;
assert.deepEqual(user, { name: "Ada Lovelace" });
