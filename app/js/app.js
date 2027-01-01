import { route, listFor } from "./content.js";
import { readSize, writeSize, stepSize, readLists, writeLists, readLang, writeLang, readSound, writeSound } from "./prefs.js";
import { homeView, listView, deitiesView, readerView, favouritesView, sharedView, icon } from "./views.js";
import { S, both, getLang, setLang } from "./strings.js";
import { startNotices } from "./notices.js";
import { playShankh, stopShankh } from "./shankh.js";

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
let lists = readLists(storage);
let openList = lists[0].id;
const fav = {
  lists: () => lists,
  // the playlist shown on the Favourites screen
  current: () => (lists.some((l) => l.id === openList) ? openList : lists[0].id),
  list: () => lists.find((l) => l.id === fav.current()).ids,
  select(id) {
    openList = id;
  },
  update(next) {
    lists = next;
    writeLists(storage, next);
  },
};

let soundOn = readSound(storage);
const sound = {
  on: () => soundOn,
  toggle() {
    soundOn = !soundOn;
    writeSound(storage, soundOn);
    if (soundOn) playShankh();
    else stopShankh();
  },
};

// The aartis a swipe moves through: those of the screen the reader was opened from.
function sequence(id) {
  const [, view, deity] = lastList.split("/");
  const ids = view === "favourites"
    ? fav.list().filter((x) => content.aartis.some((a) => a.id === x))
    : listFor(content, deity).map((a) => a.id);
  // opened from search or a link, or just un-starred: fall back to the full list
  return ids.includes(id) ? ids : listFor(content, null).map((a) => a.id);
}

// Turns the page to another aarti. The back button still returns to the list.
let turning = "";
function go(id, direction) {
  turning = direction;
  location.replace(`#/aarti/${id}`);
}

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
  if (to.view === "list" || to.view === "favourites") lastList = location.hash;
  const views = {
    home: () => homeView(content, fav, sound, switchLang),
    list: () => listView(content, to.deity, fav),
    favourites: () => favouritesView(content, fav, redraw),
    shared: () => sharedView(content, to.ids, to.unknown, to.name, fav),
    deities: () => deitiesView(content),
    reader: () => readerView(content, to.aarti, lastList, changeSize, fav, sequence(to.aarti.id), go),
  };
  main.replaceChildren(...views[to.view]());
  main.dataset.view = to.view;
  document.title = to.view === "home" ? S("app") : `${main.querySelector("h1").firstChild.textContent} · ${S("app")}`;
  for (const other of document.querySelectorAll("dialog")) other.remove();
  const tab = { home: "home", list: "aartis", deities: "aartis", reader: "aartis", favourites: "favourites", shared: "favourites" }[to.view];
  for (const link of document.querySelectorAll(".tabs a")) {
    if (link.dataset.tab === tab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
  if (moveFocus) main.querySelector("h1").focus({ preventScroll: true });
  keepAwake(to.view === "reader");
}

function tabs() {
  const tab = (name, key, id, href) => {
    const node = document.createElement(href ? "a" : "span");
    node.className = href ? "tab" : "tab off";
    if (href) node.href = href;
    else node.setAttribute("aria-disabled", "true");
    node.dataset.tab = id;
    node.setAttribute("aria-label", href ? both(key) : `${both(key)}, ${S("soon")}`);
    node.append(icon(name));
    return node;
  };
  document.querySelector(".tabs").replaceChildren(
    tab("home", "home", "home", "#/"), tab("calendar", "calendar", "calendar"), tab("book", "aartis", "aartis", "#/list"),
    tab("star", "favourites", "favourites", "#/favourites"), tab("gear", "settings", "settings"));
}

// Draws the same screen again without losing the place in it.
function redraw() {
  const y = window.scrollY;
  show(false);
  window.scrollTo(0, y);
}

// Slides or fades to the new screen, where the phone can.
const DEPTH = { home: 0, list: 1, deities: 1, favourites: 1, shared: 1, reader: 2 };
let moves = 0;
function changed() {
  const step = DEPTH[route(location.hash, content).view] - DEPTH[main.dataset.view];
  const direction = turning || (step > 0 ? "forward" : step < 0 ? "back" : "fade");
  turning = "";
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return show(true);
  const mine = ++moves;
  root.dataset.turn = direction;
  window.scrollTo(0, 0);
  document.startViewTransition(() => show(true)).finished.finally(() => {
    if (mine === moves) delete root.dataset.turn;
  });
}

// A sideways swipe on an aarti: leftwards for the next one, rightwards for the one before.
function swipes() {
  let from;
  main.addEventListener("pointerdown", (e) => { from = e.isPrimary && main.dataset.view === "reader" ? [e.clientX, e.clientY] : null; });
  main.addEventListener("pointercancel", () => { from = null; });
  main.addEventListener("pointerup", (e) => {
    if (!from) return;
    const [dx, dy] = [e.clientX - from[0], e.clientY - from[1]];
    from = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    main.querySelector(`.turner [data-go="${dx < 0 ? "next" : "prev"}"]`)?.click();
  });
}

// Marathi or English as the main language of the screens; aarti text does not change.
let refreshNotices = () => {};
function applyLang(lang) {
  setLang(lang);
  root.lang = getLang();
  document.querySelector(".tabs").setAttribute("aria-label", both("sections"));
  tabs();
}
function switchLang() {
  applyLang(getLang() === "mr" ? "en" : "mr");
  writeLang(storage, getLang());
  redraw();
  refreshNotices();
}

async function start() {
  applyLang(readLang(storage));
  refreshNotices = startNotices(document.getElementById("notices"), storage, () => main.dataset.view === "home");
  applySize();
  try {
    const response = await fetch("content.json");
    if (!response.ok) throw new Error(response.status);
    content = await response.json();
  } catch {
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = S("failed");
    main.replaceChildren(note);
    return;
  }
  // the entrance plays once, when the app is opened
  root.classList.add("intro");
  setTimeout(() => root.classList.remove("intro"), 2600);
  show(false);
  if (soundOn) playShankh();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible") stopShankh(); });
  window.addEventListener("hashchange", () => root.classList.remove("intro"));
  window.addEventListener("hashchange", changed);
  swipes();
  // ask again when the app comes back, and on a touch if the phone let the lock go
  for (const event of ["visibilitychange", "pointerup"]) {
    document.addEventListener(event, () => keepAwake(main.dataset.view === "reader"));
  }
}

start();
