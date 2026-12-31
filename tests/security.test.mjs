import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../app", import.meta.url));
const code = readdirSync(app, { recursive: true })
  .filter((f) => /\.(html|js|css|webmanifest)$/.test(f))
  .map((f) => [f, readFileSync(join(app, f), "utf-8")]);

test("the app has no outside links or addresses", () => {
  for (const [file, text] of code) assert.doesNotMatch(text, /https?:\/\/|["'(]\/\/\w|mailto:|tel:/i, file);
});

test("nothing turns text into markup or runs strings", () => {
  for (const [file, text] of code) assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, file);
});

test("the page has a strict content policy and no inline script or style", () => {
  const html = readFileSync(join(app, "index.html"), "utf-8");
  assert.match(html, /Content-Security-Policy" content="default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"/);
  assert.doesNotMatch(html, /unsafe-|<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/);
});
