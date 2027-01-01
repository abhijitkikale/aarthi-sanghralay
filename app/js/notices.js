// The two cards above the bottom bar: a new version, and adding the app to the home screen.
import { installKind } from "./install.js";
import { watchForUpdate } from "./updater.js";
import { both, say } from "./strings.js";

const DISMISSED = "aarti.installDismissed";
const HOUR = 60 * 60 * 1000;

export function startNotices(box, storage, onHome) {
  let waiting; // the new version, once downloaded
  let later = false;
  let prompt; // Android's saved install prompt
  let ready = false;
  let dismissed = false;
  try {
    dismissed = storage.getItem(DISMISSED) === "1";
  } catch {
    // blocked storage: the card can still be closed for this visit
  }

  const button = (label, act, main) => {
    const node = document.createElement("button");
    node.type = "button";
    node.className = main ? "action" : "action plain";
    node.append(say(label));
    node.addEventListener("click", act);
    return node;
  };
  const card = (label, text, ...buttons) => {
    const node = document.createElement("section");
    node.className = "card";
    node.setAttribute("aria-label", both(label));
    const p = document.createElement("p");
    p.append(say(text));
    node.append(p, ...buttons);
    return node;
  };
  const closeInstall = () => {
    dismissed = true;
    try {
      storage.setItem(DISMISSED, "1");
    } catch {
      // not remembered
    }
    draw();
  };

  function draw() {
    if (waiting && !later) {
      return box.replaceChildren(card("updateTitle", "updateText",
        button("updateNow", () => {
          navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
          waiting.postMessage("update");
        }, true),
        button("later", () => { later = true; draw(); })));
    }
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    const kind = installKind({ ua: navigator.userAgent, touchPoints: navigator.maxTouchPoints ?? 0, standalone, hasPrompt: !!prompt });
    if (!ready || dismissed || !onHome() || kind === "installed" || kind === "none") return box.replaceChildren();
    const install = kind === "prompt" && button("install", async () => {
      const saved = prompt;
      prompt = undefined;
      draw();
      try {
        await saved.prompt();
      } catch {
        // closed or refused
      }
    }, true);
    const text = { prompt: "installText", android: "installAndroid", "ios-safari": "installIos", "ios-other": "installIosOther" }[kind];
    box.replaceChildren(card("install", text, ...(install ? [install] : []), button("notNow", closeInstall)));
  }

  addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    draw();
  });
  addEventListener("appinstalled", closeInstall);
  addEventListener("hashchange", () => setTimeout(draw));
  // wait a moment: Android offers its prompt shortly after the page opens
  setTimeout(() => { ready = true; draw(); }, 2500);

  const redraw = () => draw();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((registration) => {
      watchForUpdate(registration, () => !!navigator.serviceWorker.controller, (worker) => {
        waiting = worker;
        later = false;
        draw();
      });
      const check = () => registration.update().catch(() => {});
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
      setInterval(check, HOUR);
    }).catch(() => {});
  }
  return redraw;
}
