// Builds each screen. Text only ever goes in through textContent.
import { textOf, deitiesWithAartis, listFor, art, artOf, headline, search, neighbours, sharedHash, shareHash } from "./content.js";
import { toggle, merge, move } from "./prefs.js";
import { S } from "./strings.js";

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
    el("a", { class: "iconbtn", href: back, "aria-label": S.back }, icon("back")),
    el("div", { class: "divider", "aria-hidden": "true" }, icon("lotus")),
    el("div", { class: "actions" }, ...actions));
}

function row(href, badge, title, sub, lang, before, after) {
  return el("li", {}, before ?? "", el("a", { class: "row", href, draggable: "false" },
    el("span", { class: "badge", "aria-hidden": "true" }, badge),
    el("span", { class: "rowtext" },
      el("span", { class: "rowtitle", ...(lang && { lang }) }, title),
      el("span", { class: "rowsub" }, sub)),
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

// The star that puts an aarti in the user's list, or takes it out.
function star(fav, id, changed) {
  const node = el("button", { type: "button", class: "iconbtn star" }, icon("star"));
  const paint = () => {
    const on = fav.list().includes(id);
    node.setAttribute("aria-pressed", String(on));
    node.setAttribute("aria-label", on ? S.removeFavourite : S.addFavourite);
  };
  node.addEventListener("click", () => {
    fav.save(toggle(fav.list(), id));
    paint();
    changed?.();
  });
  paint();
  return node;
}

function tile(name, label, href) {
  if (!href) {
    return el("span", { class: "tile off", "aria-disabled": "true" },
      icon(name), el("span", {}, label), el("small", {}, S.soon));
  }
  return el("a", { class: "tile", href }, icon(name), el("span", {}, label));
}

const nameOf = (content, id) => content.deities.find((d) => d.id === id)?.name;

function aartiRow(content, a, fav, before, changed) {
  return row(`#/aarti/${a.id}`, picture(artOf(a)) ?? "ॐ", headline(a),
    `${nameOf(content, a.deity)} · ${S.languages[a.language] ?? a.language}`, a.language,
    before, fav && star(fav, a.id, changed));
}

// The search box, and the screen it replaces while something is typed.
function searchable(content, fav, ...screen) {
  const input = el("input", { type: "search", class: "search", placeholder: S.search, "aria-label": S.search,
    autocomplete: "off", autocapitalize: "none", spellcheck: "false", enterkeyhint: "search" });
  const found = el("div", { "aria-live": "polite" });
  const rest = el("div", { class: "rest" }, ...screen);
  input.addEventListener("input", () => {
    const typed = input.value.trim() !== "";
    const hits = search(content, input.value);
    rest.hidden = typed;
    found.replaceChildren(...(!typed ? []
      : hits.length ? [el("ul", { class: "rows" }, ...hits.map((a) => aartiRow(content, a, fav)))]
      : [el("p", { class: "note" }, S.nothing)]));
  });
  return [input, found, rest];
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
    node.setAttribute("aria-label", sound.on() ? S.soundOn : S.soundOff);
    node.replaceChildren(icon(sound.on() ? "sound" : "mute"));
  };
  node.addEventListener("click", () => {
    sound.toggle();
    paint();
  });
  paint();
  return node;
}

export function homeView(content, fav, sound) {
  return searchable(content, fav,
    el("div", { class: "hero" },
      soundButton(sound),
      el("p", { class: "om", lang: "sa", "aria-hidden": "true" }, "ॐ"),
      el("h1", { tabindex: "-1" }, "Aarthi", el("br"), "Sanghralay"),
      el("div", { class: "divider", "aria-hidden": "true" }, icon("lotus")),
      el("div", { class: "lampbox" }, lamp())),
    el("nav", { class: "tiles", "aria-label": S.app },
      tile("play", S.listen), tile("book", S.aartis, "#/list"), tile("calendar", S.calendar),
      tile("temple", S.deities, "#/deities"), tile("star", S.favourites, "#/favourites"), tile("gear", S.settings)));
}

export function listView(content, deity, fav) {
  const chip = (href, label, current) =>
    el("a", { class: "chip", href, ...(current && { "aria-current": "true" }) }, label);
  const rows = listFor(content, deity).map((a) => aartiRow(content, a, fav));
  return [
    header("#/"),
    el("h1", { class: "sr", tabindex: "-1" }, nameOf(content, deity) ?? S.aartis),
    ...searchable(content, fav, el("nav", { class: "chips", "aria-label": S.deities },
      chip("#/list", S.all, !deity),
      ...deitiesWithAartis(content).map((d) => chip(`#/list/${d.id}`, d.name, d.id === deity))),
    rows.length ? el("ul", { class: "rows" }, ...rows) : el("p", { class: "note" }, S.empty)),
  ];
}

export function deitiesView(content) {
  return [
    header("#/"),
    el("h1", { class: "sr", tabindex: "-1" }, S.deities),
    banner(),
    el("ul", { class: "rows" }, ...deitiesWithAartis(content).map((d) =>
      row(`#/list/${d.id}`, picture(art(d.id)) ?? icon("lotus"), d.name, S.count(d.count)))),
  ];
}

export function readerView(content, aarti, back, changeSize, fav, sequence, go) {
  const text = textOf(aarti);
  const button = (label, shown, act) => {
    const node = el("button", { type: "button", class: "iconbtn", "aria-label": label }, shown);
    node.addEventListener("click", act);
    return node;
  };
  const near = neighbours(sequence, aarti.id);
  const turn = (label, shown, to, direction) => {
    const node = button(label, shown, () => go(to, direction));
    if (!to) node.disabled = true;
    return node;
  };
  return [
    header(back, star(fav, aarti.id)),
    banner(artOf(aarti)),
    el("article", { class: "sheet", lang: aarti.language },
      el("div", { class: "sizes" }, button(S.smaller, "A−", () => changeSize(-1)), button(S.larger, "A+", () => changeSize(1))),
      el("h1", { tabindex: "-1" }, headline(aarti)),
      el("p", { class: "deity", lang: "en" }, nameOf(content, aarti.deity)),
      el("p", { class: "maydim", lang: "en", hidden: "" }, S.mayDim),
      ...text.verses.map((v) => el("p", { class: v.refrain ? "verse refrain" : "verse" }, v.text))),
    near && near.of > 1 ? el("nav", { class: "turner", "aria-label": S.aartis },
      turn(S.previous, icon("back"), near.prev, "prev"),
      el("span", {}, S.position(near.at, near.of)),
      turn(S.next, icon("chevron"), near.next, "next")) : "",
  ];
}

// Lets a row be dragged by its handle, or moved with the arrow keys.
function sortable(ul, fav, said) {
  const rows = () => [...ul.children];
  // saved aartis that are not on screen (not in this version) are kept
  const saveOrder = () => fav.save(merge(rows().map((li) => li.dataset.id), fav.list()));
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
    said.textContent = S.moved(order.indexOf(li) + 1, order.length);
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

export function favouritesView(content, fav, redraw) {
  const list = known(content, fav.list());
  const said = el("p", { class: "status", "aria-live": "polite" });
  const ul = el("ul", { class: "rows mine" }, ...list.map((a) => {
    const grip = el("button", { type: "button", class: "iconbtn grip", "aria-label": S.reorder(headline(a)) }, icon("grip"));
    const li = aartiRow(content, a, fav, grip, redraw);
    li.dataset.id = a.id;
    return li;
  }));
  sortable(ul, fav, said);

  const share = el("button", { type: "button", class: "action" }, icon("share"), S.share);
  share.addEventListener("click", async () => {
    const url = location.origin + location.pathname + shareHash(known(content, fav.list()).map((a) => a.id));
    try {
      if (navigator.share) return await navigator.share({ title: S.app, text: S.shareText, url });
      await navigator.clipboard.writeText(url);
      said.textContent = S.copied;
    } catch (error) {
      if (error.name !== "AbortError") said.textContent = `${S.copyThis} ${url}`;
    }
  });

  // for phones where a tapped link opens in the browser and not in this app
  const paste = el("input", { type: "text", class: "search", placeholder: S.paste, "aria-label": S.paste, autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
  const open = el("button", { type: "button", class: "action" }, S.open);
  open.addEventListener("click", () => {
    const hash = sharedHash(paste.value);
    if (hash) location.hash = hash;
    else said.textContent = S.badLink;
  });

  return [
    header("#/"),
    el("h1", { class: "title", tabindex: "-1" }, S.favourites),
    list.length ? ul : el("p", { class: "note" }, S.noFavourites),
    list.length ? share : "",
    said,
    el("div", { class: "paste" }, paste, open),
  ];
}

export function sharedView(content, ids, unknown, fav) {
  const list = known(content, ids);
  const fresh = ids.filter((id) => !fav.list().includes(id));
  const add = el("button", { type: "button", class: "action" }, icon("star"), S.addAll);
  add.addEventListener("click", () => {
    fav.save(merge(fav.list(), ids));
    location.replace("#/favourites");
  });
  return [
    header("#/"),
    el("h1", { class: "title", tabindex: "-1" }, S.shared),
    el("p", { class: "status" }, S.count(list.length)),
    unknown ? el("p", { class: "status" }, S.unknown(unknown)) : "",
    fresh.length ? add : list.length ? el("p", { class: "status" }, S.allHave) : "",
    el("a", { class: "action plain", href: "#/" }, S.notNow),
    el("ul", { class: "rows" }, ...list.map((a) => aartiRow(content, a))),
  ];
}
