import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { route, textOf, deitiesWithAartis, listFor, art, ART, headline, search, sharedHash, shareHash, neighbours, artOf, OWN_ART } from "../app/js/content.js";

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

const sample = (first, extra = {}) => ({
  id: "x", deity: "shiva", language: "mr", roman_title: "Lavthavti Vikrala", aliases: ["shankar aarti"],
  texts: { Deva: { title: "श्री शंकर आरती", verses: [{ text: first + "\nदुसरी ओळ ॥" }] } }, ...extra,
});
const world = { deities: [{ id: "shiva", name: "Shiva" }], aartis: [sample("लवथवती विक्राळा ब्रह्मांडी माळा ।")] };

test("an aarti is named by its first line, without the closing marks", () => {
  assert.equal(headline(world.aartis[0]), "लवथवती विक्राळा ब्रह्मांडी माळा");
  assert.equal(headline(sample("पाहे... ॥ १ ॥")), "पाहे");
});

test("search finds native text, Roman title, alias and deity", () => {
  for (const q of ["लवथवती", "विक्राळा", "lavthavti", "LAVTHAVTI vik", "shankar", "शंकर", "shiva", "लव‍थवती"]) {
    assert.equal(search(world, q).length, 1, q);
  }
  assert.equal(search(world, "ganesha").length, 0);
  assert.equal(search(world, "   ").length, 0);
});

test("a label line or refrain mark is not part of the name", () => {
  assert.equal(headline(sample("॥ दोहा ॥\nश्रीगुरु चरन")), "श्रीगुरु चरन");
  assert.equal(headline(sample("आरती भुवनसुंदराची ॥ धृ ॥")), "आरती भुवनसुंदराची");
});

const many = {
  deities: [{ id: "shiva", name: "Shiva" }],
  aartis: ["a", "b", "c"].map((id) => sample(id + " ओळ", { id })),
};

test("a shared list keeps its order, drops unknown and repeated aartis", () => {
  assert.deepEqual(route("#/shared/c,a,nope,a,%3Cimg%3E", many), { view: "shared", ids: ["c", "a"], unknown: 2, name: "" });
  assert.deepEqual(route("#/shared/", many), { view: "home" });
  assert.equal(route("#/favourites", many).view, "favourites");
});

test("a shared link is found inside a pasted message", () => {
  assert.equal(sharedHash("My list: https://x.github.io/aarthi-sanghralay/#/shared/a,b-2 jai ho"), "#/shared/a,b-2");
  assert.equal(sharedHash(shareHash(["a", "b"])), "#/shared/a,b");
  assert.equal(sharedHash("hello"), null);
});

test("swiping goes to the neighbours in the list and stops at the ends", () => {
  assert.deepEqual(neighbours(["c", "a", "b"], "a"), { prev: "c", next: "b", at: 2, of: 3 });
  assert.deepEqual(neighbours(["c", "a"], "c"), { prev: null, next: "a", at: 1, of: 2 });
  assert.equal(neighbours(["c"], "zz"), null);
});

test("an aarti with its own picture shows it, otherwise its deity's", () => {
  assert.equal(artOf({ id: "tukaram", deity: "sant" }), "img/deity/tukaram.jpg");
  assert.equal(artOf({ id: "x", deity: "sant" }), "img/deity/sant.jpg");
  for (const id of OWN_ART) assert.ok(existsSync(new URL(`../app/img/deity/${id}.jpg`, import.meta.url)), id);
});
