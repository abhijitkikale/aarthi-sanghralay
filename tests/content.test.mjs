import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { route, textOf, deitiesWithAartis, listFor, art, ART } from "../app/js/content.js";

const marathi = { id: "m", deity: "shiva", language: "mr", texts: { Deva: { title: "म" } } };
const sanskrit = { id: "s", deity: "devi", language: "sa", texts: { Gujr: { title: "g" }, Deva: { title: "d" } } };
const gujarati = { id: "g", deity: "devi", language: "gu", texts: { Gujr: { title: "gu" } } };
const content = {
  deities: [{ id: "ganesha" }, { id: "shiva" }, { id: "devi" }],
  aartis: [marathi, sanskrit, gujarati],
};

test("known addresses open their view", () => {
  assert.deepEqual(route("#/aarti/m", content), { view: "reader", aarti: marathi });
  assert.deepEqual(route("#/list", content), { view: "list", deity: null });
  assert.deepEqual(route("#/list/devi", content), { view: "list", deity: "devi" });
  assert.deepEqual(route("#/deities", content), { view: "deities" });
});

test("unknown, removed or junk addresses give home", () => {
  for (const hash of ["", "#", "#/", "#/aarti/gone", "#/aarti/", "#/list/nobody", "#/aarti/m/x", "#/aarti/%", "#nonsense"]) {
    assert.deepEqual(route(hash, content), { view: "home" }, hash);
  }
});

test("a non-Sanskrit aarti keeps its own script; Sanskrit shows Devanagari", () => {
  assert.equal(textOf(marathi).title, "म");
  assert.equal(textOf(gujarati).title, "gu");
  assert.equal(textOf(sanskrit).title, "d");
});

test("only deities with aartis are offered, in their order", () => {
  assert.deepEqual(deitiesWithAartis(content).map((d) => [d.id, d.count]), [["shiva", 1], ["devi", 2]]);
});

test("the list follows the deity order and can be filtered", () => {
  assert.deepEqual(listFor(content, null).map((a) => a.id), ["m", "s", "g"]);
  assert.deepEqual(listFor(content, "devi").map((a) => a.id), ["s", "g"]);
});

test("every deity picture the app names is there; others have none", () => {
  for (const id of ART) assert.ok(existsSync(new URL(`../app/img/deity/${id}.jpg`, import.meta.url)), id);
  assert.equal(art("shiva"), "img/deity/shiva.jpg");
  assert.equal(art("nobody"), null);
});
