// What to show, worked out from content.json. No DOM here, so it is testable.

export function route(hash, content) {
  const [, view, id, extra] = hash.split("/");
  if (view === "shared" && id) {
    // a list someone sent: only aartis this app has are taken from it
    const sent = [...new Set(id.split(",").filter(Boolean))].slice(0, 200);
    const ids = sent.filter((x) => content.aartis.some((a) => a.id === x));
    let name = "";
    try {
      name = decodeURIComponent(extra ?? "").slice(0, 40);
    } catch {
      // a link cut off in the middle of a letter
    }
    return { view: "shared", ids, unknown: sent.length - ids.length, name };
  }
  if (extra === undefined) {
    if (view === "aarti") {
      const aarti = content.aartis.find((a) => a.id === id);
      if (aarti) return { view: "reader", aarti };
    }
    if (view === "list" && (id === undefined || content.deities.some((d) => d.id === id))) {
      return { view: "list", deity: id ?? null };
    }
    if (view === "deities" && id === undefined) return { view: "deities" };
    if (view === "favourites" && id === undefined) return { view: "favourites" };
  }
  return { view: "home" };
}

// A non-Sanskrit aarti has one text, in its own script. Sanskrit is Devanagari until milestone 3.
export function textOf(aarti) {
  return (aarti.language === "sa" && aarti.texts.Deva) || Object.values(aarti.texts)[0];
}

// An aarti is known by its first line, so that is its name on screen.
export function headline(aarti) {
  // a line that starts with ॥ is a label such as "॥ दोहा ॥", not a first line
  const line = textOf(aarti).verses[0].text.split("\n").find((l) => !l.trim().startsWith("॥")) ?? textOf(aarti).title;
  return line.replace(/\s*॥\s*धृ.*$/u, "").replace(/[\s।॥.…|]*([०-९\d]+[\s।॥.…|]*)?$/u, "");
}

const plain = (s) => s.normalize("NFC").replace(/[\u200c\u200d]/g, "").toLowerCase();

// English typing is loose: "sukhkarta", "Sukh Karta" and "sukhakarta" are one word.
const sounds = (s) => s.toLowerCase().replace(/[^a-z]/g, "")
  .replace(/chh|ch/g, "c").replace(/sh/g, "s").replace(/ph/g, "f").replace(/w/g, "v").replace(/ee/g, "i").replace(/oo/g, "u")
  .replace(/m(?=[^aeioubpm])/g, "n").replace(/a/g, "").replace(/(.)\1+/g, "$1");

// Every word typed, Marathi or English, must be in the first line, a title, the Roman name,
// an alias, the deity, or (for English typing) the opening lines.
export function search(content, query) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const deity = new Map(content.deities.map((d) => [d.id, `${d.name} ${d.mr ?? ""}`]));
  return listFor(content, null).filter((a) => {
    const all = plain([headline(a), textOf(a).title, a.roman_title, ...(a.aliases ?? []), deity.get(a.deity)].join(" "));
    const heard = sounds([a.latin ?? "", a.roman_title, ...(a.aliases ?? []), deity.get(a.deity)].join(" "));
    return words.every((w) => all.includes(w) || (sounds(w).length > 1 && heard.includes(sounds(w))));
  });
}

export function deitiesWithAartis(content) {
  return content.deities
    .map((d) => ({ ...d, count: content.aartis.filter((a) => a.deity === d.id).length }))
    .filter((d) => d.count);
}

export function listFor(content, deity) {
  const order = new Map(content.deities.map((d, i) => [d.id, i]));
  return content.aartis
    .filter((a) => !deity || a.deity === deity)
    .sort((a, b) => order.get(a.deity) - order.get(b.deity));
}

// Deities that have a picture in img/deity/, and aartis that have their own.
export const ART = ["ganesha", "shiva", "vishnu", "rama", "krishna", "vitthala", "datta", "devi", "hanuman", "shani", "sant", "other", "swami-samarth"];
export const OWN_ART = ["sainath", "gajanan-maharaj", "dnyaneshwar-dnyanraja", "tukaram", "eknath", "ramdas", "santoshi-mata", "mahalakshmi", "tulsi", "vatsavitri", "gita-bhagavadgite", "gayatri"];
const SAME_ART = { "mahalakshmi-karveer": "mahalakshmi" };
export const art = (id) => (ART.includes(id) ? `img/deity/${id}.jpg` : null);
export function artOf(aarti) {
  const own = SAME_ART[aarti.id] ?? (OWN_ART.includes(aarti.id) ? aarti.id : null);
  return own ? `img/deity/${own}.jpg` : art(aarti.deity);
}

export const shareHash = (ids, name) => `#/shared/${ids.join(",")}${name ? `/${encodeURIComponent(name)}` : ""}`;
export const sharedHash = (message) => message.match(/#\/shared\/[a-z0-9,-]+(\/[A-Za-z0-9%_.!~*'()-]+)?/)?.[0] ?? null;

export function neighbours(ids, id) {
  const i = ids.indexOf(id);
  return i < 0 ? null : { prev: ids[i - 1] ?? null, next: ids[i + 1] ?? null, at: i + 1, of: ids.length };
}
