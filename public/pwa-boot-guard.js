/*
 * StudyPrep boot guard.
 *
 * A blank page is the worst possible failure: nothing to tap, nothing to read.
 * This script is inlined into the exported index.html, so it runs even when the
 * app bundle never executes or the service worker serves a stale shell. If the
 * app root stays empty, loses its content, or the bundle fails to load, it
 * renders a plain recovery screen with a reload action and a one-tap way to
 * drop the cached offline shell.
 */
(() => {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const ROOT_ID = "root";
  const APP_START_TIMEOUT_MS = 6000;
  const GUARD_ID = "studyprep-boot-guard";
  const CACHE_PREFIX = "studyprep-pwa-";
  let shown = false;
  let detail = "";

  function root() {
    return document.getElementById(ROOT_ID);
  }

  function appHasContent() {
    const element = root();
    if (!element) return false;
    if (element.childElementCount === 0) return false;
    // A mounted app always renders laid-out content with readable text. This
    // also catches a screen that mounted but paints nothing (invisible layer).
    if (element.getBoundingClientRect().height <= 0) return false;
    const text = (element.innerText || element.textContent || "").trim();
    return text.length > 0;
  }

  function buildRecovery() {
    const wrapper = document.createElement("div");
    wrapper.id = GUARD_ID;
    wrapper.setAttribute("role", "alert");
    wrapper.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:2147483647",
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "padding:24px",
      "background:#f3eff9",
      "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
      "color:#26163e",
      "-webkit-font-smoothing:antialiased",
    ].join(";");

    const card = document.createElement("div");
    card.style.cssText = [
      "width:100%",
      "max-width:420px",
      "padding:22px",
      "border-radius:18px",
      "background:#fff",
      "border:1px solid #e4daf0",
      "box-shadow:0 18px 40px rgba(44,28,66,0.14)",
    ].join(";");

    const eyebrow = document.createElement("p");
    eyebrow.textContent = "STUDYPREP";
    eyebrow.style.cssText = "margin:0 0 8px;font-size:11px;letter-spacing:1.3px;font-weight:700;color:#7e6c9a";

    const title = document.createElement("h1");
    title.textContent = "StudyPrep did not finish loading";
    title.style.cssText = "margin:0 0 10px;font-size:22px;line-height:28px;font-weight:800";

    const body = document.createElement("p");
    body.textContent =
      "Your saved materials are still on this device. Reload the app; if this screen keeps appearing, reset the cached offline copy.";
    body.style.cssText = "margin:0 0 18px;font-size:14px;line-height:21px;color:#5d4b72";

    const reload = document.createElement("button");
    reload.type = "button";
    reload.textContent = "Reload StudyPrep";
    reload.style.cssText = [
      "display:block",
      "width:100%",
      "min-height:48px",
      "margin:0 0 10px",
      "border:0",
      "border-radius:14px",
      "background:#5921db",
      "color:#fff",
      "font-size:15px",
      "font-weight:800",
      "cursor:pointer",
    ].join(";");
    reload.addEventListener("click", () => {
      window.location.reload();
    });

    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset cached app and reload";
    reset.style.cssText = [
      "display:block",
      "width:100%",
      "min-height:48px",
      "border:0",
      "border-radius:14px",
      "background:#efe7fb",
      "color:#5523bf",
      "font-size:15px",
      "font-weight:800",
      "cursor:pointer",
    ].join(";");
    reset.addEventListener("click", async () => {
      reset.disabled = true;
      reset.textContent = "Resetting…";
      try {
        if (window.caches && typeof window.caches.keys === "function") {
          const names = await window.caches.keys();
          await Promise.all(
            names
              .filter((name) => name.indexOf(CACHE_PREFIX) === 0)
              .map((name) => window.caches.delete(name)),
          );
        }
      } catch {
        // Keep the reload available even if cache access is blocked.
      }
      try {
        if (navigator.serviceWorker && typeof navigator.serviceWorker.getRegistrations === "function") {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map((registration) => registration.unregister()));
        }
      } catch {
        // Ignore; the reload below still fetches a fresh shell.
      }
      window.location.reload();
    });

    card.appendChild(eyebrow);
    card.appendChild(title);
    card.appendChild(body);
    if (detail) {
      const detailText = document.createElement("p");
      detailText.textContent = detail;
      detailText.style.cssText =
        "margin:0 0 16px;padding:10px 12px;border-radius:10px;background:#f7f3fc;border:1px solid #e8dff4;font-size:12px;line-height:17px;color:#4b3a63;word-break:break-word";
      card.appendChild(detailText);
    }
    card.appendChild(reload);
    card.appendChild(reset);
    wrapper.appendChild(card);
    return wrapper;
  }

  function offlineDetail() {
    try {
      if (window.navigator && window.navigator.onLine === false) {
        return "This device looks offline. Turn Wi-Fi or mobile data back on, then reload.";
      }
    } catch {
      // Ignore; fall through to the generic detail.
    }
    return "";
  }

  function showRecovery(reason) {
    if (shown) return;
    if (appHasContent()) return;
    shown = true;
    detail = offlineDetail() || reason || "";
    const existing = document.getElementById(GUARD_ID);
    if (existing) existing.remove();
    const target = document.body || document.documentElement;
    target.appendChild(buildRecovery());
  }

  function checkOnce() {
    if (!appHasContent()) {
      showRecovery("The app shell loaded, but the StudyPrep screen never appeared.");
    }
  }

  // A bundle that never runs can never render: surface recoverable UI fast.
  window.setTimeout(checkOnce, APP_START_TIMEOUT_MS);

  document.addEventListener("DOMContentLoaded", () => {
    window.setTimeout(checkOnce, 500);
    const observer = new MutationObserver(() => {
      if (shown) {
        if (appHasContent()) {
          const guard = document.getElementById(GUARD_ID);
          if (guard) guard.remove();
          shown = false;
        }
        return;
      }
      checkOnce();
    });
    const element = root();
    if (element) observer.observe(element, { childList: true });
    observer.observe(document.body, { childList: true });
  });

  // Capture phase sees resource (script/stylesheet) load errors.
  window.addEventListener(
    "error",
    (event) => {
      const target = event && event.target;
      const isScript = target && target.tagName === "SCRIPT";
      if (isScript) {
        showRecovery("The StudyPrep app file could not be loaded from this device or the network.");
        return;
      }
      if (!appHasContent()) {
        showRecovery(
          event && event.message ? String(event.message) : "The app stopped while starting.",
        );
      }
    },
    true,
  );

  window.addEventListener("unhandledrejection", (event) => {
    if (appHasContent()) return;
    const reason = event && event.reason;
    showRecovery(
      typeof reason === "string"
        ? reason
        : (reason && reason.message) || "The app stopped while starting.",
    );
  });
})();
