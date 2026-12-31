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
