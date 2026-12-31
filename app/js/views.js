// Builds each screen. Text only ever goes in through textContent.
import { textOf, deitiesWithAartis, listFor, art, headline, search } from "./content.js";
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

function row(href, badge, title, sub, lang) {
  return el("li", {}, el("a", { class: "row", href },
    el("span", { class: "badge", "aria-hidden": "true" }, badge),
    el("span", { class: "rowtext" },
      el("span", { class: "rowtitle", ...(lang && { lang }) }, title),
      el("span", { class: "rowsub" }, sub)),
    icon("chevron")));
}

// The deity's picture when there is one, otherwise the lamp and temple.
function banner(deity) {
  const src = art(deity);
  return src
    ? el("img", { class: "banner art", src, alt: "", width: "640", height: "640" })
    : el("div", { class: "banner", "aria-hidden": "true" });
}

function picture(deity) {
  const src = art(deity);
  return src && el("img", { src, alt: "", width: "52", height: "52", loading: "lazy" });
}

function tile(name, label, href) {
  if (!href) {
    return el("span", { class: "tile off", "aria-disabled": "true" },
      icon(name), el("span", {}, label), el("small", {}, S.soon));
  }
  return el("a", { class: "tile", href }, icon(name), el("span", {}, label));
}

const nameOf = (content, id) => content.deities.find((d) => d.id === id)?.name;

function aartiRow(content, a) {
  const name = headline(a);
  return row(`#/aarti/${a.id}`, picture(a.deity) ?? "ॐ",
    name, `${nameOf(content, a.deity)} · ${S.languages[a.language] ?? a.language}`, a.language);
}

// The search box, and the screen it replaces while something is typed.
function searchable(content, ...screen) {
  const input = el("input", { type: "search", class: "search", placeholder: S.search, "aria-label": S.search,
    autocomplete: "off", autocapitalize: "none", spellcheck: "false", enterkeyhint: "search" });
  const found = el("div", { "aria-live": "polite" });
  const rest = el("div", { class: "rest" }, ...screen);
  input.addEventListener("input", () => {
    const typed = input.value.trim() !== "";
    const hits = search(content, input.value);
    rest.hidden = typed;
    found.replaceChildren(...(!typed ? []
      : hits.length ? [el("ul", { class: "rows" }, ...hits.map((a) => aartiRow(content, a)))]
      : [el("p", { class: "note" }, S.nothing)]));
  });
  return [input, found, rest];
}

export function homeView(content) {
  return searchable(content,
    el("div", { class: "hero" },
      el("p", { class: "om", lang: "sa", "aria-hidden": "true" }, "ॐ"),
      el("h1", { tabindex: "-1" }, "Aarthi", el("br"), "Sanghralay"),
      el("div", { class: "divider", "aria-hidden": "true" }, icon("lotus")),
      el("img", { src: "img/hero.jpg", alt: "", width: "454", height: "254" })),
    el("nav", { class: "tiles", "aria-label": S.app },
      tile("play", S.listen), tile("book", S.aartis, "#/list"), tile("note", S.music),
      tile("temple", S.deities, "#/deities"), tile("star", S.favourites), tile("gear", S.settings)));
}

export function listView(content, deity) {
  const chip = (href, label, current) =>
    el("a", { class: "chip", href, ...(current && { "aria-current": "true" }) }, label);
  const rows = listFor(content, deity).map((a) => aartiRow(content, a));
  return [
    header("#/"),
    el("h1", { class: "sr", tabindex: "-1" }, nameOf(content, deity) ?? S.aartis),
    ...searchable(content, el("nav", { class: "chips", "aria-label": S.deities },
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
      row(`#/list/${d.id}`, picture(d.id) ?? icon("lotus"), d.name, S.count(d.count)))),
  ];
}

export function readerView(content, aarti, back, changeSize) {
  const text = textOf(aarti);
  const button = (label, shown, direction) => {
    const node = el("button", { type: "button", class: "iconbtn", "aria-label": label }, shown);
    node.addEventListener("click", () => changeSize(direction));
    return node;
  };
  return [
    header(back),
    banner(aarti.deity),
    el("article", { class: "sheet", lang: aarti.language },
      el("div", { class: "sizes" }, button(S.smaller, "A−", -1), button(S.larger, "A+", 1)),
      el("h1", { tabindex: "-1" }, headline(aarti)),
      el("p", { class: "deity", lang: "en" }, nameOf(content, aarti.deity)),
      el("p", { class: "maydim", lang: "en", hidden: "" }, S.mayDim),
      ...text.verses.map((v) => el("p", { class: v.refrain ? "verse refrain" : "verse" }, v.text))),
  ];
}
