import test from "node:test";
import assert from "node:assert/strict";
import { readSize, stepSize, writeSize } from "../app/js/prefs.js";

const storing = (value) => ({ getItem: () => value });
const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };

test("a missing or unusable stored size gives 21", () => {
  for (const storage of [storing(null), storing("abc"), storing("999"), storing("3"), blocked, undefined]) {
    assert.equal(readSize(storage), 21);
  }
  assert.equal(readSize(storing("27")), 27);
});

test("size steps by 2 and stays between 17 and 31", () => {
  assert.equal(stepSize(21, 1), 23);
  assert.equal(stepSize(21, -1), 19);
  assert.equal(stepSize(31, 1), 31);
  assert.equal(stepSize(17, -1), 17);
});

test("saving uses the app's own key and ignores blocked storage", () => {
  const saved = {};
  writeSize({ setItem: (k, v) => { saved[k] = v; } }, 23);
  assert.deepEqual(saved, { "aarti.size": "23" });
  assert.doesNotThrow(() => writeSize(blocked, 23));
});
