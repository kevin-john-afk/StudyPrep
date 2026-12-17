(() => {
  if (!("serviceWorker" in navigator)) return;

  const manifestLink = document.querySelector('link[rel="manifest"]');
  if (!manifestLink || !manifestLink.href) return;

  const appBase = new URL(".", manifestLink.href);
  const workerUrl = new URL("service-worker.js", appBase);

  // Register as soon as this deferred script runs so Chrome can finish its
  // installability checks without waiting for every page asset to load.
  navigator.serviceWorker
    .register(workerUrl.pathname, { scope: appBase.pathname })
    .catch((error) => {
      console.warn("StudyPrep offline support could not be enabled.", error);
    });
})();
