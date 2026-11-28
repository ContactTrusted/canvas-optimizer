const cards = [...document.querySelectorAll(".theme-card")];
const status = document.getElementById("status");
const documents = document.getElementById("invert-documents");
const themeIds = ["terminal", "charcoal", "ayu-axiom", "asuka"];
const normalizeTheme = (theme) => themeIds.includes(theme) ? theme : "terminal";
const saved = { enabled: true, theme: "terminal", invertDocuments: false };
const revision = { enabled: 0, theme: 0, invertDocuments: 0 };

const render = () => {
  document.documentElement.classList.toggle("asuka-popup", saved.enabled && saved.theme === "asuka");
  for (const card of cards) {
    card.setAttribute("aria-pressed", String(saved.enabled && card.dataset.theme === saved.theme));
  }
  status.textContent = "";
  status.hidden = true;
  documents.setAttribute("aria-pressed", String(saved.invertDocuments));
};
const showError = (message) => { status.hidden = false; status.textContent = message; };
const setBusy = (busy) => {
  for (const card of cards) card.disabled = busy;
  documents.disabled = busy;
};

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !["enabled", "theme", "invertDocuments"].some((key) => Object.hasOwn(changes, key))) return;
  if (Object.hasOwn(changes, "enabled")) {
    revision.enabled++;
    saved.enabled = changes.enabled.newValue !== false;
  }
  if (Object.hasOwn(changes, "theme")) {
    revision.theme++;
    saved.theme = normalizeTheme(changes.theme.newValue);
  }
  if (Object.hasOwn(changes, "invertDocuments")) {
    revision.invertDocuments++;
    saved.invertDocuments = changes.invertDocuments.newValue === true;
  }
  render();
});

chrome.storage.local.get({ enabled: true, theme: "terminal", invertDocuments: false }).then(({ enabled, theme, invertDocuments }) => {
  if (revision.enabled === 0) saved.enabled = enabled !== false;
  if (revision.theme === 0) saved.theme = normalizeTheme(theme);
  if (revision.invertDocuments === 0) saved.invertDocuments = invertDocuments === true;
  render();
  setBusy(false);
}).catch(() => { showError("Could not load settings. Reopen to retry."); });

for (const card of cards) {
  card.addEventListener("click", async () => {
    setBusy(true);
    const beforeSave = { ...revision };
    const theme = normalizeTheme(card.dataset.theme);
    const enabled = !(saved.enabled && saved.theme === theme);
    try {
      await chrome.storage.local.set({ enabled, theme });
      if (revision.enabled === beforeSave.enabled) saved.enabled = enabled;
      if (revision.theme === beforeSave.theme) saved.theme = theme;
      render();
    } catch {
      render();
      showError("Could not save. Your previous theme is still selected.");
    } finally {
      setBusy(false);
    }
  });
}

documents.addEventListener("click", async () => {
  const value = !saved.invertDocuments;
  const beforeSave = revision.invertDocuments;
  setBusy(true);
  try {
    await chrome.storage.local.set({ invertDocuments: value });
    if (revision.invertDocuments === beforeSave) saved.invertDocuments = value;
    render();
  } catch {
    render();
    showError("Could not save. Your previous document setting is unchanged.");
  } finally {
    setBusy(false);
  }
});
document.getElementById("close").addEventListener("click", () => window.close());
