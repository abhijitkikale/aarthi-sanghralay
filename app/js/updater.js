// Reports a downloaded new version that is waiting to take over.
export function watchForUpdate(registration, controlled, ready) {
  // with no page controlled yet, this is the first install and not an update
  if (registration.waiting && controlled()) ready(registration.waiting);
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && controlled()) ready(worker);
    });
  });
}
