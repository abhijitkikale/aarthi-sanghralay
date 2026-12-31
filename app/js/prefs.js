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
