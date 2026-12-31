// Which "add to home screen" help suits this phone. Same choices as the owner's gym app,
// plus written steps for Android when the browser offers no install button.
export function installKind({ ua, touchPoints, standalone, hasPrompt }) {
  if (standalone) return "installed";
  if (hasPrompt) return "prompt";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) {
    return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|YaBrowser/.test(ua) ? "ios-other" : "ios-safari";
  }
  return /Android/.test(ua) ? "android" : "none";
}
