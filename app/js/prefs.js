// Settings kept on the phone. Storage may be blocked, so every access is guarded.
const KEY = "aarti.size";
export const SIZE = { min: 17, max: 31, start: 21, step: 2 };

export function readSize(storage) {
  try {
    const size = Number(storage.getItem(KEY));
    return size >= SIZE.min && size <= SIZE.max ? size : SIZE.start;
  } catch {
    return SIZE.start;
  }
}

export function writeSize(storage, size) {
  try {
    storage.setItem(KEY, String(size));
  } catch {
    // not saved; the size still applies until the app is closed
  }
}

export function stepSize(size, direction) {
  return Math.min(SIZE.max, Math.max(SIZE.min, size + direction * SIZE.step));
}

// The user's own list: aarti ids in the order they chose.
const LIST = "aarti.favourites";

export function readFavourites(storage) {
  try {
    const list = JSON.parse(storage.getItem(LIST));
    return Array.isArray(list) ? [...new Set(list.filter((id) => typeof id === "string"))] : [];
  } catch {
    return [];
  }
}

export function writeFavourites(storage, list) {
  try {
    storage.setItem(LIST, JSON.stringify(list));
  } catch {
    // not saved; the list still works until the app is closed
  }
}

export const toggle = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export const merge = (list, extra) => [...new Set([...list, ...extra])];

export function move(list, from, to) {
  if (to < 0 || to >= list.length || from < 0 || from >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

// The main language of the screens: Marathi unless the user chose English.
export function readLang(storage) {
  try {
    return storage.getItem("aarti.lang") === "en" ? "en" : "mr";
  } catch {
    return "mr";
  }
}

export function writeLang(storage, lang) {
  try {
    storage.setItem("aarti.lang", lang);
  } catch {
    // not remembered
  }
}

// The opening shankh: on unless the user switched it off.
export function readSound(storage) {
  try {
    return storage.getItem("aarti.sound") !== "off";
  } catch {
    return true;
  }
}

export function writeSound(storage, on) {
  try {
    storage.setItem("aarti.sound", on ? "on" : "off");
  } catch {
    // not remembered
  }
}

// The user's playlists: [{ id, name, ids }], always at least one.
const LISTS = "aarti.playlists";
export const FIRST_LIST = "माझी आवडती";

const clean = (name) => String(name ?? "").trim().slice(0, 40);
const unique = (ids) => [...new Set(ids.filter((x) => typeof x === "string"))];

export function readLists(storage) {
  try {
    const lists = JSON.parse(storage.getItem(LISTS))
      .filter((l) => typeof l?.id === "string" && typeof l.name === "string" && Array.isArray(l.ids))
      .map((l) => ({ id: l.id, name: l.name, ids: unique(l.ids) }));
    if (lists.length) return lists;
  } catch {
    // nothing saved yet, or not readable
  }
  // the single list of earlier versions; it stays where it was, untouched
  return [{ id: "l1", name: FIRST_LIST, ids: readFavourites(storage) }];
}

export function writeLists(storage, lists) {
  try {
    storage.setItem(LISTS, JSON.stringify(lists));
  } catch {
    // not saved; the lists still work until the app is closed
  }
}

export function addList(lists, name, ids = []) {
  const id = `l${1 + Math.max(0, ...lists.map((l) => Number(l.id.slice(1)) || 0))}`;
  return { id, lists: [...lists, { id, name: clean(name) || `यादी ${lists.length + 1}`, ids: unique(ids) }] };
}

const change = (lists, id, what) => lists.map((l) => (l.id === id ? { ...l, ...what(l) } : l));
export const renameList = (lists, id, name) => change(lists, id, (l) => ({ name: clean(name) || l.name }));
export const setIds = (lists, id, ids) => change(lists, id, () => ({ ids: unique(ids) }));
export const toggleIn = (lists, id, aarti) => change(lists, id, (l) => ({ ids: toggle(l.ids, aarti) }));
export const removeList = (lists, id) => (lists.length > 1 ? lists.filter((l) => l.id !== id) : lists);
export const inAny = (lists, aarti) => lists.some((l) => l.ids.includes(aarti));
