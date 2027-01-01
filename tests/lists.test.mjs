import test from "node:test";
import assert from "node:assert/strict";
import { readLists, writeLists, addList, renameList, removeList, setIds, toggleIn, inAny } from "../app/js/prefs.js";
import { search, route, shareHash, sharedHash, artOf } from "../app/js/content.js";

const store = (data = {}) => ({ data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });

test("the old single list becomes the first playlist and is left where it was", () => {
  const s = store({ "aarti.favourites": '["a","b"]' });
  assert.deepEqual(readLists(s), [{ id: "l1", name: "माझी आवडती", ids: ["a", "b"] }]);
  writeLists(s, addList(readLists(s), "गुरुवार").lists);
  assert.equal(readLists(s).length, 2);
  assert.equal(s.data["aarti.favourites"], '["a","b"]');
});

test("blocked or damaged storage still gives one empty list", () => {
  assert.deepEqual(readLists(undefined)[0].ids, []);
  assert.equal(readLists(store({ "aarti.playlists": "{oops" })).length, 1);
  assert.equal(readLists(store({ "aarti.playlists": '[{"id":1}]' })).length, 1);
});

test("playlists are made, renamed, filled and removed, never leaving none", () => {
  let lists = readLists(store());
  const made = addList(lists, "  गुरुवार  ", ["x"]);
  lists = made.lists;
  assert.equal(made.id, "l2");
  assert.equal(lists[1].name, "गुरुवार");
  lists = renameList(lists, "l2", "Thursday");
  lists = renameList(lists, "l2", "   ");
  assert.equal(lists[1].name, "Thursday");
  lists = toggleIn(lists, "l2", "y");
  assert.deepEqual(lists[1].ids, ["x", "y"]);
  assert.ok(inAny(lists, "y"));
  lists = setIds(lists, "l2", ["y", "x", "y"]);
  assert.deepEqual(lists[1].ids, ["y", "x"]);
  lists = removeList(lists, "l1");
  assert.deepEqual(removeList(lists, "l2"), lists);
});

const aarti = (id, first, latin) => ({ id, deity: "shiva", language: "mr", roman_title: "R " + id, aliases: [], latin,
  texts: { Deva: { title: "आरती", verses: [{ text: first }] } } });
const content = { deities: [{ id: "shiva", name: "Shiva", mr: "शंकर" }], aartis: [
  aarti("a", "लवथवती विक्राळा ब्रह्मांडीं माळा", "lavathavati vikrala brahmandim mala aarati"),
  aarti("b", "सुखकर्ता दुखहर्ता वार्ता विघ्नाची", "sukhakarta dukhaharta varta vighnaci aarati"),
] };

test("the same aarti is found by Marathi or by English typing, spelled the everyday way", () => {
  const ids = (q) => search(content, q).map((a) => a.id);
  assert.deepEqual(ids("सुखकर्ता"), ["b"]);
  assert.deepEqual(ids("sukhkarta dukhharta"), ["b"]);
  assert.deepEqual(ids("Sukh Karta"), ["b"]);
  assert.deepEqual(ids("vighnachi"), ["b"]);
  assert.deepEqual(ids("lavthavti"), ["a"]);
  assert.deepEqual(ids("bramhandi"), []);
  assert.deepEqual(ids("शंकर"), ["a", "b"]);
  assert.deepEqual(ids("zzz"), []);
});

test("a shared link can carry the playlist's name", () => {
  const hash = shareHash(["a", "b"], "गुरुवार / Thu");
  assert.deepEqual(route(hash, content), { view: "shared", ids: ["a", "b"], unknown: 0, name: "गुरुवार / Thu" });
  assert.equal(sharedHash(`माझी यादी https://x.test/app/${hash} पहा`), hash);
  assert.equal(route("#/shared/a", content).name, "");
  assert.equal(route("#/shared/a/%E0%A4", content).name, "");
});

test("aartis with their own picture use it", () => {
  assert.equal(artOf({ id: "mahalakshmi-karveer", deity: "devi" }), "img/deity/mahalakshmi.jpg");
  assert.equal(artOf({ id: "gayatri", deity: "devi" }), "img/deity/gayatri.jpg");
});
