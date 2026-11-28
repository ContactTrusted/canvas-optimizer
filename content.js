(() => {
  function initialize() {
    if (!document.querySelector("#application.ic-app #content.ic-Layout-contentMain")) return;
    document.documentElement.setAttribute("data-canvas-optimizer-page", "");
    // CSS uses Axiom immediately. Apply saved choices when local storage resolves.
    const applyEnabled = (enabled) => document.documentElement.setAttribute(
      "data-canvas-optimizer-enabled", enabled === false ? "off" : "on"
    );
    const applyTheme = (theme) => document.documentElement.setAttribute(
      "data-canvas-optimizer-theme", ["terminal", "charcoal", "ayu-axiom", "asuka"].includes(theme) ? theme : "terminal"
    );
    const applyDocuments = (value) => document.documentElement.setAttribute(
      "data-canvas-optimizer-invert-documents", value === true ? "on" : "off"
    );
    let enabledChangedDuringRead = false;
    let themeChangedDuringRead = false;
    let documentsChangedDuringRead = false;

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (Object.hasOwn(changes, "enabled")) {
        enabledChangedDuringRead = true;
        applyEnabled(changes.enabled.newValue);
      }
      if (Object.hasOwn(changes, "theme")) {
        themeChangedDuringRead = true;
        applyTheme(changes.theme.newValue);
      }
      if (Object.hasOwn(changes, "invertDocuments")) {
        documentsChangedDuringRead = true;
        applyDocuments(changes.invertDocuments.newValue);
      }
    });

    chrome.storage.local.get({ enabled: true, theme: "terminal", invertDocuments: false }).then(({ enabled, theme, invertDocuments }) => {
      if (!enabledChangedDuringRead) applyEnabled(enabled);
      if (!themeChangedDuringRead) applyTheme(theme);
      if (!documentsChangedDuringRead) applyDocuments(invertDocuments);
    }).catch(() => {
      // CSS defaults remain usable when storage is unavailable.
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})();
