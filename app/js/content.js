// What to show, worked out from content.json. No DOM here, so it is testable.

export function route(hash, content) {
  const [, view, id, extra] = hash.split("/");
  if (extra === undefined) {
    if (view === "aarti") {
      const aarti = content.aartis.find((a) => a.id === id);
      if (aarti) return { view: "reader", aarti };
    }
    if (view === "list" && (id === undefined || content.deities.some((d) => d.id === id))) {
      return { view: "list", deity: id ?? null };
    }
    if (view === "deities" && id === undefined) return { view: "deities" };
  }
  return { view: "home" };
}

// A non-Sanskrit aarti has one text, in its own script. Sanskrit is Devanagari until milestone 3.
export function textOf(aarti) {
  return (aarti.language === "sa" && aarti.texts.Deva) || Object.values(aarti.texts)[0];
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

// Deities that have a picture in img/deity/.
export const ART = ["ganesha", "shiva", "vitthala", "datta"];
export const art = (id) => (ART.includes(id) ? `img/deity/${id}.jpg` : null);
