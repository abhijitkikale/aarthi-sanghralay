import test from "node:test";
import assert from "node:assert/strict";
import { installKind } from "../app/js/install.js";
import { watchForUpdate } from "../app/js/updater.js";
import { readSound, writeSound } from "../app/js/prefs.js";

const android = "Mozilla/5.0 (Linux; Android 14) Chrome/130";
const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Version/18 Safari/604.1";
const kind = (o) => installKind({ ua: android, touchPoints: 5, standalone: false, hasPrompt: false, ...o });

test("which install help each phone gets", () => {
  assert.equal(kind({ standalone: true, hasPrompt: true }), "installed");
  assert.equal(kind({ hasPrompt: true }), "prompt");
  assert.equal(kind({}), "android");
  assert.equal(kind({ ua: iphone }), "ios-safari");
  assert.equal(kind({ ua: iphone + " CriOS/130" }), "ios-other");
  assert.equal(kind({ ua: "Mozilla/5.0 (Windows NT 10.0) Chrome/130", touchPoints: 0 }), "none");
});

const target = (extra) => {
  const on = {};
  return { ...extra, addEventListener: (t, fn) => { on[t] = fn; }, fire: (t) => on[t]?.() };
};

test("a new version waiting or finishing its download is reported, a first install is not", () => {
  const seen = [];
  watchForUpdate(target({ waiting: "old-download" }), () => true, (w) => seen.push(w));
  const worker = target({ state: "installing" });
  const reg = target({ installing: worker });
  watchForUpdate(reg, () => true, (w) => seen.push(w));
  reg.fire("updatefound");
  worker.state = "installed";
  worker.fire("statechange");
  assert.deepEqual(seen, ["old-download", worker]);
  watchForUpdate(target({ waiting: "first" }), () => false, () => assert.fail("first install"));
});

test("sound is on until switched off, and blocked storage does not break it", () => {
  const data = {};
  const storage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
  assert.equal(readSound(storage), true);
  writeSound(storage, false);
  assert.equal(data["aarti.sound"], "off");
  assert.equal(readSound(storage), false);
  assert.equal(readSound(undefined), true);
});
