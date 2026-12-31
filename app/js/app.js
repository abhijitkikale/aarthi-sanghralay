import { route } from "./content.js";
import { readSize, writeSize, stepSize } from "./prefs.js";
import { homeView, listView, deitiesView, readerView, icon } from "./views.js";
import { S } from "./strings.js";

const main = document.getElementById("view");
const root = document.documentElement;
let content;
let storage;
try {
  storage = window.localStorage;
} catch {
  storage = undefined;
}
let size = readSize(storage);
let lock;
let lastList = "#/list"; // where the reader's back arrow goes

const applySize = () => root.style.setProperty("--reader-size", `${size / 16}rem`);

function changeSize(direction) {
  size = stepSize(size, direction);
  writeSize(storage, size);
  applySize();
}

// Keeps the screen on while an aarti is open. Not every phone allows it.
async function keepAwake(wanted) {
  try {
    if (!wanted) {
      await lock?.release();
      lock = undefined;
    } else if (document.visibilityState === "visible" && (!lock || lock.released)) {
      lock = await navigator.wakeLock?.request("screen");
      // the phone can take the lock back, for example to save power
      lock?.addEventListener("release", () => warn(main.dataset.view === "reader"));
      // the reader may have been closed while the phone was answering
      if (main.dataset.view !== "reader") await keepAwake(false);
    }
  } catch {
    lock = undefined;
  }
  warn(wanted && document.visibilityState === "visible" && (!lock || lock.released));
}

// Says so on the page when the screen cannot be kept on.
function warn(show) {
  const note = main.querySelector(".maydim");
  if (note) note.hidden = !show;
}

function show(moveFocus) {
  const to = route(location.hash, content);
  if (to.view === "list") lastList = location.hash;
  const views = {
    home: () => homeView(content),
    list: () => listView(content, to.deity),
    deities: () => deitiesView(content),
    reader: () => readerView(content, to.aarti, lastList, changeSize),
  };
  main.replaceChildren(...views[to.view]());
  main.dataset.view = to.view;
  document.title = to.view === "home" ? S.app : `${main.querySelector("h1").textContent} · ${S.app}`;
  const tab = { home: "home", list: "aartis", deities: "aartis", reader: "aartis" }[to.view];
  for (const link of document.querySelectorAll(".tabs a")) {
    if (link.dataset.tab === tab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
  if (moveFocus) main.querySelector("h1").focus({ preventScroll: true });
  keepAwake(to.view === "reader");
}

function tabs() {
  const tab = (name, label, id, href) => {
    const node = document.createElement(href ? "a" : "span");
    node.className = href ? "tab" : "tab off";
    if (href) node.href = href;
    else node.setAttribute("aria-disabled", "true");
    node.dataset.tab = id;
    node.setAttribute("aria-label", href ? label : `${label}, ${S.soon}`);
    node.append(icon(name));
    return node;
  };
  document.querySelector(".tabs").replaceChildren(
    tab("home", S.home, "home", "#/"), tab("note", S.music, "music"), tab("book", S.aartis, "aartis", "#/list"),
    tab("star", S.favourites, "favourites"), tab("gear", S.settings, "settings"));
}

async function start() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
  tabs();
  applySize();
  try {
    const response = await fetch("content.json");
    if (!response.ok) throw new Error(response.status);
    content = await response.json();
  } catch {
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = S.failed;
    main.replaceChildren(note);
    return;
  }
  show(false);
  window.addEventListener("hashchange", () => show(true));
  // ask again when the app comes back, and on a touch if the phone let the lock go
  for (const event of ["visibilitychange", "pointerup"]) {
    document.addEventListener(event, () => keepAwake(main.dataset.view === "reader"));
  }
}

start();
