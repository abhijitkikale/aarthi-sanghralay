// Builds each screen. Text only ever goes in through textContent.
import { textOf, deitiesWithAartis, listFor, art, artOf, headline, search, neighbours, sharedHash, shareHash } from "./content.js";
import { merge, move, addList, renameList, removeList, setIds, toggleIn, inAny, FIRST_LIST } from "./prefs.js";
import { S, both, bi, say, getLang, otherLang } from "./strings.js";

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

export function icon(name) {
  const template = document.getElementById(`i-${name}`);
  return template.content.firstElementChild.cloneNode(true);
}

function header(back, ...actions) {
  return el("header", { class: "top" },
    el("a", { class: "iconbtn", href: back, "aria-label": both("back") }, icon("back")),
    el("div", { class: "divider", "aria-hidden": "true" }, icon("lotus")),
    el("div", { class: "actions" }, ...actions));
}

function row(href, badge, title, second, lang, before, after) {
  return el("li", {}, before ?? "", el("a", { class: "row", href, draggable: "false" },
    el("span", { class: "badge", "aria-hidden": "true" }, badge),
    el("span", { class: "rowtext" },
      el("span", { class: "rowtitle", lang: lang ?? getLang() }, title),
      el("span", { class: "rowsub", lang: lang === "en" ? "mr" : "en" }, second)),
    after ? "" : icon("chevron")), after ?? "");
}

// The deity's picture when there is one, otherwise the lamp and temple.
function banner(src) {
  return src
    ? el("img", { class: "banner art", src, alt: "", width: "640", height: "640" })
    : el("div", { class: "banner", "aria-hidden": "true" });
}

function picture(src) {
  return src && el("img", { src, alt: "", width: "52", height: "52", loading: "lazy", draggable: "false" });
}

function button(attrs, act, ...children) {
  const node = el("button", { type: "button", ...attrs }, ...children);
  node.addEventListener("click", act);
  return node;
}

// With more than one playlist, the star asks which ones the aarti belongs in.
function chooseLists(fav, id, closed) {
  const box = el("dialog", { class: "picker", "aria-label": both("whichList") });
  const options = fav.lists().map((l) => {
    const tick = el("input", { type: "checkbox" });
    tick.checked = l.ids.includes(id);
    tick.addEventListener("change", () => fav.update(toggleIn(fav.lists(), l.id, id)));
    return el("label", {}, tick, el("span", {}, l.name));
  });
  box.append(el("h2", {}, say("whichList")), ...options, button({ class: "action" }, () => box.close(), say("done")));
  box.addEventListener("close", () => {
    box.remove();
    closed();
  });
  document.body.append(box);
  box.showModal();
}

// The star that puts an aarti in the user's playlists, or takes it out.
function star(fav, id, changed) {
  const paint = () => {
    const on = inAny(fav.lists(), id);
    node.setAttribute("aria-pressed", String(on));
    node.setAttribute("aria-label", both(on ? "removeFavourite" : "addFavourite"));
  };
  const node = button({ class: "iconbtn star" }, () => {
    const done = () => {
      paint();
      changed?.();
    };
    if (fav.lists().length > 1) return chooseLists(fav, id, done);
    fav.update(toggleIn(fav.lists(), fav.current(), id));
    done();
  }, icon("star"));
  paint();
  return node;
}

function tile(name, key, href) {
  if (!href) {
    return el("span", { class: "tile off", "aria-disabled": "true" },
      icon(name), el("span", { class: "m" }, S(key)), el("span", { class: "s", lang: otherLang() }, `${both("soon").split(" · ")[1]}`));
  }
  return el("a", { class: "tile", href }, icon(name), say(key));
}

const deityOf = (content, id) => content.deities.find((d) => d.id === id);
const deityName = (d, lang = getLang()) => (d ? (lang === "mr" ? d.mr ?? d.name : d.name) : "");

function aartiRow(content, a, fav, before, changed) {
  const marathiFirst = getLang() === "mr";
  return row(`#/aarti/${a.id}`, picture(artOf(a)) ?? "ॐ",
    marathiFirst ? headline(a) : a.roman_title,
    marathiFirst ? a.roman_title : headline(a),
    marathiFirst ? a.language : "en",
    before, fav && star(fav, a.id, changed));
}

// The search box, and the screen it replaces while something is typed.
function searchable(content, fav, above, ...screen) {
  const input = el("input", { type: "search", class: "search", placeholder: both("search"), "aria-label": both("search"),
    autocomplete: "off", autocapitalize: "none", spellcheck: "false", enterkeyhint: "search" });
  const found = el("div", { "aria-live": "polite" });
  const rest = el("div", { class: "rest" }, ...screen);
  input.addEventListener("input", () => {
    const typed = input.value.trim() !== "";
    const hits = search(content, input.value);
    rest.hidden = typed;
    if (above) above.hidden = typed;
    found.replaceChildren(...(!typed ? []
      : hits.length ? [el("ul", { class: "rows" }, ...hits.map((a) => aartiRow(content, a, fav)))]
      : [el("p", { class: "note" }, say("nothing"))]));
  });
  return [above ?? "", input, found, rest];
}

// The lamp: a picture with five flames drawn over its wicks.
function lamp() {
  const flame = () => el("span", { class: "flame" }, el("img", { src: "img/flame.svg", alt: "" }));
  return el("div", { class: "lamp", "aria-hidden": "true" },
    el("img", { src: "img/diya.jpg", alt: "", width: "1536", height: "1024" }),
    flame(), flame(), flame(), flame(), flame());
}

function soundButton(sound) {
  const node = el("button", { type: "button", class: "iconbtn sound" });
  const paint = () => {
    node.setAttribute("aria-label", both(sound.on() ? "soundOn" : "soundOff"));
    node.replaceChildren(icon(sound.on() ? "sound" : "mute"));
  };
  node.addEventListener("click", () => {
    sound.toggle();
    paint();
  });
  paint();
  return node;
}

export function homeView(content, fav, sound, switchLang) {
  const hero = el("div", { class: "hero" },
    soundButton(sound),
    button({ class: "lang", lang: otherLang() }, switchLang, S("toOther")),
    el("h1", { class: "sr", tabindex: "-1" }, both("app")),
    el("img", { class: "logo", src: "img/logo.webp", alt: "", width: "480", height: "575" }),
    el("div", { class: "lampbox" }, lamp()));
  return searchable(content, fav, hero,
    el("nav", { class: "tiles", "aria-label": both("app") },
      tile("book", "aartis", "#/list"), tile("temple", "deities", "#/deities"), tile("calendar", "calendar"),
      tile("play", "listen"), tile("star", "favourites", "#/favourites"), tile("gear", "settings")));
}

export function listView(content, deity, fav) {
  const chip = (href, first, second, current) =>
    el("a", { class: "chip", href, ...(current && { "aria-current": "true" }) }, bi(first, second));
  const rows = listFor(content, deity).map((a) => aartiRow(content, a, fav));
  return [
    header("#/"),
    el("h1", { class: "sr", tabindex: "-1" }, deity ? deityName(deityOf(content, deity)) : S("aartis")),
    ...searchable(content, fav, null, el("nav", { class: "chips", "aria-label": both("deities") },
      chip("#/list", S("all"), both("all").split(" · ")[1], !deity),
      ...deitiesWithAartis(content).map((d) => chip(`#/list/${d.id}`, deityName(d), deityName(d, otherLang()), d.id === deity))),
    rows.length ? el("ul", { class: "rows" }, ...rows) : el("p", { class: "note" }, say("empty"))),
  ];
}

export function deitiesView(content) {
  return [
    header("#/"),
    el("h1", { class: "title", tabindex: "-1" }, say("deities")),
    el("ul", { class: "rows" }, ...deitiesWithAartis(content).map((d) =>
      row(`#/list/${d.id}`, picture(art(d.id)) ?? icon("lotus"), deityName(d),
        `${deityName(d, otherLang())} · ${S("count", d.count)}`))),
  ];
}

export function readerView(content, aarti, back, changeSize, fav, sequence, go) {
  const text = textOf(aarti);
  const near = neighbours(sequence, aarti.id);
  const turn = (key, shown, to, direction) => {
    const node = button({ class: "iconbtn", "aria-label": both(key), "data-go": direction }, () => go(to, direction), shown);
    if (!to) node.disabled = true;
    return node;
  };
  const deity = deityOf(content, aarti.deity);
  return [
    header(back, star(fav, aarti.id)),
    banner(artOf(aarti)),
    el("article", { class: "sheet", lang: aarti.language },
      el("div", { class: "sizes" },
        button({ class: "iconbtn", "aria-label": both("smaller") }, () => changeSize(-1), "A−"),
        button({ class: "iconbtn", "aria-label": both("larger") }, () => changeSize(1), "A+")),
      el("h1", { tabindex: "-1" }, headline(aarti)),
      el("p", { class: "deity" }, bi(`${deityName(deity)}`, `${aarti.roman_title} · ${deityName(deity, otherLang())}`)),
      el("p", { class: "maydim", lang: getLang(), hidden: "" }, S("mayDim")),
      ...text.verses.map((v) => el("p", { class: v.refrain ? "verse refrain" : "verse" }, v.text))),
    near && near.of > 1 ? el("nav", { class: "turner", "aria-label": both("aartis") },
      turn("previous", icon("back"), near.prev, "prev"),
      el("span", {}, S("position", near.at, near.of)),
      turn("next", icon("chevron"), near.next, "next")) : "",
  ];
}

// Lets a row be dragged by its handle, or moved with the arrow keys.
function sortable(ul, fav, said) {
  const rows = () => [...ul.children];
  // saved aartis that are not on screen (not in this version) are kept
  const saveOrder = () => fav.update(setIds(fav.lists(), fav.current(), merge(rows().map((li) => li.dataset.id), fav.list())));
  ul.addEventListener("keydown", (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step || !event.target.classList.contains("grip")) return;
    event.preventDefault();
    const li = event.target.closest("li");
    const from = rows().indexOf(li);
    const order = move(rows(), from, from + step);
    ul.append(...order);
    event.target.focus();
    saveOrder();
    said.textContent = S("moved", order.indexOf(li) + 1, order.length);
  });
  ul.addEventListener("pointerdown", (event) => {
    const grip = event.target.closest(".grip");
    if (!grip || event.button) return;
    event.preventDefault();
    const li = grip.closest("li");
    li.classList.add("dragging");
    // the neighbours move around the held row, so the row is never taken out of the page
    const drag = (e) => {
      const middle = (node) => node.getBoundingClientRect().top + node.offsetHeight / 2;
      while (li.previousElementSibling && e.clientY < middle(li.previousElementSibling)) li.after(li.previousElementSibling);
      while (li.nextElementSibling && e.clientY > middle(li.nextElementSibling)) li.before(li.nextElementSibling);
      if (e.clientY < 90) window.scrollBy(0, -12);
      else if (e.clientY > window.innerHeight - 100) window.scrollBy(0, 12);
    };
    const drop = () => {
      li.classList.remove("dragging");
      window.removeEventListener("pointermove", drag);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
      saveOrder();
    };
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  });
}

const known = (content, ids) => ids.map((id) => content.aartis.find((a) => a.id === id)).filter(Boolean);

// One line to type a name, shown when a list is made or renamed.
function nameForm(value, done) {
  const input = el("input", { type: "text", class: "search", maxlength: "40", placeholder: both("listName"), "aria-label": both("listName") });
  input.value = value;
  const form = el("form", { class: "paste", hidden: "" }, input, el("button", { type: "submit", class: "action" }, say("save")));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (input.value.trim()) done(input.value);
  });
  const open = () => {
    form.hidden = false;
    input.focus();
  };
  return { form, open };
}

export function favouritesView(content, fav, redraw) {
  const current = fav.lists().find((l) => l.id === fav.current());
  const list = known(content, current.ids);
  const said = el("p", { class: "status", "aria-live": "polite" });
  const ul = el("ul", { class: "rows mine" }, ...list.map((a) => {
    const grip = el("button", { type: "button", class: "iconbtn grip", "aria-label": both("reorder", headline(a)) }, icon("grip"));
    const li = aartiRow(content, a, fav, grip, redraw);
    li.dataset.id = a.id;
    return li;
  }));
  sortable(ul, fav, said);

  const create = nameForm("", (name) => {
    const made = addList(fav.lists(), name);
    fav.update(made.lists);
    fav.select(made.id);
    redraw();
  });
  const rename = nameForm(current.name, (name) => {
    fav.update(renameList(fav.lists(), current.id, name));
    redraw();
  });
  const chips = el("nav", { class: "chips", "aria-label": both("favourites") },
    ...fav.lists().map((l) => button({ class: "chip", "aria-pressed": String(l.id === current.id) }, () => {
      fav.select(l.id);
      redraw();
    }, l.name)),
    button({ class: "chip add" }, create.open, `+ ${S("newList")}`));

  const share = button({ class: "action" }, async () => {
    const name = current.name === FIRST_LIST ? "" : current.name;
    const url = location.origin + location.pathname + shareHash(known(content, fav.list()).map((a) => a.id), name);
    try {
      if (navigator.share) return await navigator.share({ title: S("app"), text: `${S("shareText")}: ${current.name}`, url });
      await navigator.clipboard.writeText(url);
      said.textContent = S("copied");
    } catch (error) {
      if (error.name !== "AbortError") said.textContent = `${S("copyThis")} ${url}`;
    }
  }, icon("share"), el("span", {}, S("share")));

  const remove = button({ class: "action plain" }, () => {
    if (!confirm(S("confirmDelete", current.name))) return;
    fav.update(removeList(fav.lists(), current.id));
    redraw();
  }, say("deleteList"));

  // for phones where a tapped link opens in the browser and not in this app
  const paste = el("input", { type: "text", class: "search", placeholder: S("paste"), "aria-label": both("paste"), autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
  const open = button({ class: "action" }, () => {
    const hash = sharedHash(paste.value);
    if (hash) location.hash = hash;
    else said.textContent = S("badLink");
  }, S("open"));

  return [
    header("#/"),
    el("h1", { class: "title", tabindex: "-1" }, say("favourites")),
    chips,
    create.form,
    list.length ? ul : el("p", { class: "note" }, say("noFavourites")),
    list.length ? share : "",
    said,
    el("div", { class: "manage" },
      button({ class: "action plain" }, rename.open, say("rename")),
      fav.lists().length > 1 ? remove : ""),
    rename.form,
    el("div", { class: "paste" }, paste, open),
  ];
}

export function sharedView(content, ids, unknown, name, fav) {
  const list = known(content, ids);
  // a named list goes into the list of that name; one without a name into the open list
  const same = name ? fav.lists().find((l) => l.name === name) : fav.lists().find((l) => l.id === fav.current());
  const fresh = ids.filter((id) => !same?.ids.includes(id));
  const add = button({ class: "action" }, () => {
    if (same) {
      fav.update(setIds(fav.lists(), same.id, merge(same.ids, ids)));
      fav.select(same.id);
    } else {
      const made = addList(fav.lists(), name, ids);
      fav.update(made.lists);
      fav.select(made.id);
    }
    location.replace("#/favourites");
  }, icon("star"), el("span", {}, S("addAll")));
  return [
    header("#/"),
    el("h1", { class: "title", tabindex: "-1" }, say("shared")),
    el("p", { class: "status" }, [name, S("count", list.length)].filter(Boolean).join(" · ")),
    unknown ? el("p", { class: "status" }, S("unknown", unknown)) : "",
    fresh.length ? add : list.length ? el("p", { class: "status" }, S("allHave")) : "",
    el("a", { class: "action plain", href: "#/" }, say("notNow")),
    el("ul", { class: "rows" }, ...list.map((a) => aartiRow(content, a))),
  ];
}
