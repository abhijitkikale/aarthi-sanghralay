import test from "node:test";
import assert from "node:assert/strict";
import { readSize, stepSize, writeSize, readFavourites, writeFavourites, toggle, move, merge } from "../app/js/prefs.js";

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

const memory = (start = {}) => ({ data: { ...start }, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });

test("favourites are stored in order under an aarti. key; bad values give an empty list", () => {
  const storage = memory();
  writeFavourites(storage, ["b", "a"]);
  assert.deepEqual(JSON.parse(storage.data["aarti.favourites"]), ["b", "a"]);
  assert.deepEqual(readFavourites(storage), ["b", "a"]);
  for (const bad of [storing(null), storing("{"), storing('{"a":1}'), blocked, undefined]) assert.deepEqual(readFavourites(bad), []);
  assert.deepEqual(readFavourites(storing('["a",5,"a",null,"b"]')), ["a", "b"]);
});

test("a favourite can be added, removed, moved and merged without doubles", () => {
  assert.deepEqual(toggle(["a"], "b"), ["a", "b"]);
  assert.deepEqual(toggle(["a", "b"], "a"), ["b"]);
  assert.deepEqual(move(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(move(["a", "b"], 0, -1), ["a", "b"]);
  assert.deepEqual(move(["a", "b"], 1, 2), ["a", "b"]);
  assert.deepEqual(merge(["b"], ["a", "b", "c"]), ["b", "a", "c"]);
});
