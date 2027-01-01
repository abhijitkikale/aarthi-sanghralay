// Every interface string, as [Marathi, English]. The chosen language is the main line;
// the other one is the sub line. Aarti text is never translated.
const n = (x) => x.toLocaleString("mr-IN");

const T = {
  app: ["आरती संग्रहालय", "Aarthi Sanghralay"],
  aartis: ["आरत्या", "Aartis"],
  deities: ["देवता", "Deities"],
  calendar: ["दिनदर्शिका", "Calendar"],
  listen: ["ऐका", "Listen"],
  favourites: ["आवडती", "Favourites"],
  settings: ["सेटिंग्ज", "Settings"],
  home: ["मुख्यपृष्ठ", "Home"],
  soon: ["लवकरच", "Soon"],
  sections: ["विभाग", "Sections"],
  all: ["सर्व", "All"],
  back: ["मागे", "Back"],
  smaller: ["लहान अक्षर", "Smaller text"],
  larger: ["मोठे अक्षर", "Larger text"],
  count: [(x) => (x === 1 ? "१ आरती" : `${n(x)} आरत्या`), (x) => (x === 1 ? "1 aarti" : `${x} aartis`)],
  empty: ["अजून आरत्या नाहीत.", "No aartis yet."],
  search: ["आरती शोधा", "Search aartis"],
  nothing: ["आरती सापडली नाही.", "No aarti found."],
  soundOn: ["सुरुवातीचा शंखनाद: चालू", "Sound on opening: on"],
  soundOff: ["सुरुवातीचा शंखनाद: बंद", "Sound on opening: off"],
  toOther: ["English", "मराठी"],
  updateTitle: ["नवीन आवृत्ती", "Update available"],
  updateText: ["नवीन आवृत्ती उपलब्ध आहे.", "A new version is available."],
  updateNow: ["आता अपडेट करा", "Update now"],
  later: ["नंतर", "Later"],
  install: ["ॲप इन्स्टॉल करा", "Install app"],
  installText: ["हे ॲप होम स्क्रीनवर ठेवा. इंटरनेट नसतानाही चालते.", "Add this app to your home screen. It works without internet."],
  installAndroid: ["Chrome मध्ये उघडा, ⋮ दाबा आणि ‘Add to Home screen’ निवडा.", "Open in Chrome, tap ⋮, then Add to Home screen."],
  installIos: ["Safari मध्ये Share दाबा, मग ‘Add to Home Screen’ निवडा.", "In Safari tap Share, then Add to Home Screen."],
  installIosOther: ["हे पान Safari मध्ये उघडा.", "Open this page in Safari to add it."],
  addFavourite: ["आवडतीत जोडा", "Add to favourites"],
  removeFavourite: ["आवडतीतून काढा", "Remove from favourites"],
  noFavourites: ["ही यादी रिकामी आहे. आरतीवरील तारा दाबून जोडा.", "This list is empty. Tap the star on an aarti to add it."],
  reorder: [(name) => `${name} हलवा. ओढा किंवा बाण कळा वापरा.`, (name) => `Move ${name}. Drag, or use the arrow keys.`],
  moved: [(at, of) => `${n(of)} पैकी ${n(at)} व्या जागी`, (at, of) => `Moved to ${at} of ${of}`],
  newList: ["नवीन यादी", "New list"],
  listName: ["यादीचे नाव", "List name"],
  save: ["जतन करा", "Save"],
  rename: ["नाव बदला", "Rename"],
  deleteList: ["यादी काढा", "Delete list"],
  confirmDelete: [(name) => `“${name}” ही यादी काढायची?`, (name) => `Delete the list “${name}”?`],
  whichList: ["कोणत्या यादीत?", "Which list?"],
  done: ["झाले", "Done"],
  share: ["ही यादी पाठवा", "Share this list"],
  shareText: ["माझी आरती यादी", "My aarti list"],
  copied: ["लिंक कॉपी झाली. WhatsApp मध्ये पेस्ट करा.", "Link copied. Paste it in WhatsApp."],
  copyThis: ["ही लिंक कॉपी करून पाठवा:", "Copy this link and send it:"],
  paste: ["आलेली लिंक येथे पेस्ट करा", "Paste a shared list link"],
  open: ["उघडा", "Open"],
  badLink: ["ही आरती यादीची लिंक नाही.", "That is not an aarti list link."],
  shared: ["तुम्हाला पाठवलेली यादी", "A list shared with you"],
  addAll: ["ही यादी जोडा", "Add this list"],
  notNow: ["आत्ता नको", "Not now"],
  allHave: ["ही यादी तुमच्याकडे आधीच आहे.", "You already have these."],
  unknown: [(x) => `${n(x)} आरत्या या ॲपमध्ये अजून नाहीत. इंटरनेट सुरू करून ॲप उघडा.`, (x) => `${x} not in this app yet. Open it online once to update.`],
  previous: ["मागील आरती", "Previous aarti"],
  next: ["पुढील आरती", "Next aarti"],
  position: [(at, of) => `${n(at)} / ${n(of)}`, (at, of) => `${at} of ${of}`],
  mayDim: ["फोन स्क्रीन बंद करू शकतो. पॉवर सेव्हिंग बंद ठेवा.", "Your phone may still switch the screen off. Check power saving."],
  failed: ["आरत्या उघडल्या नाहीत. इंटरनेट सुरू करून पुन्हा उघडा.", "The aartis could not be loaded. Connect and open again."],
};

let lang = "mr";
export const getLang = () => lang;
export const otherLang = () => (lang === "mr" ? "en" : "mr");
export function setLang(next) {
  lang = next === "en" ? "en" : "mr";
}

function pick(key, of, args) {
  const value = T[key][of === "mr" ? 0 : 1];
  return typeof value === "function" ? value(...args) : value;
}
export const S = (key, ...args) => pick(key, lang, args);
export const sub = (key, ...args) => pick(key, otherLang(), args);
export const both = (key, ...args) => `${S(key, ...args)} · ${sub(key, ...args)}`;

// A main line and, under it, the same words in the other language.
export function bi(first, second) {
  const line = (text, of, name) => {
    const node = document.createElement("span");
    node.className = name;
    node.lang = of;
    node.textContent = text;
    return node;
  };
  const both2 = document.createDocumentFragment();
  both2.append(line(first, lang, "m"), line(second, otherLang(), "s"));
  return both2;
}
export const say = (key, ...args) => bi(S(key, ...args), sub(key, ...args));
