// Style the default canvas of the same-origin TinyMCE discussion reply editor.
// The style is confined to its head, outside the editable and serialized body.
(() => {
  if (!/^\/courses\/\d+\/discussion_topics\/\d+\/?$/.test(location.pathname)) return;

  const selector = '#discussion-redesign-layout [data-testid="DiscussionEdit-container"] ' +
    '.discussions-editor iframe.tox-edit-area__iframe[id^="message-body-"][id$="_ifr"]';
  const styleId = "canvas-optimizer-discussion-editor-style";
  const hex = /^#[\da-f]{6}$/i;

  function apply(frame) {
    const editor = frame.contentDocument;
    const head = editor?.head;
    if (!head) return;
    const existing = head.querySelector(`#${styleId}`);
    const theme = getComputedStyle(document.documentElement);
    if (theme.getPropertyValue("--ncd-discussion-editor-style").trim() !== "on") {
      existing?.remove();
      return;
    }
    const [background, ink, link] = ["--ncd-bg", "--ncd-text", "--ncd-link"].map(
      (property) => theme.getPropertyValue(property).trim()
    );
    if (![background, ink, link].every((color) => hex.test(color))) return;
    const scheme = theme.getPropertyValue("--ncd-color-scheme").trim() === "light" ? "light" : "dark";
    const css = `
      @media screen {
        html { color-scheme: ${scheme}; background-color: ${background}; }
        body#tinymce.mce-content-body {
          background-color: ${background} !important;
          color: ${ink} !important;
          caret-color: ${ink};
        }
        body#tinymce.mce-content-body a[href]:not([style*="color" i]) {
          color: ${link};
        }
      }
    `;
    const style = existing ?? editor.createElement("style");
    if (style.textContent !== css) style.textContent = css;
    if (!existing) {
      style.id = styleId;
      head.append(style);
    }
  }

  const applyToCurrent = () => document.querySelectorAll(selector).forEach(apply);
  applyToCurrent();
  // A reply editor can be opened after the initial discussion has loaded.
  document.addEventListener("load", ({ target }) => {
    if (target?.matches?.(selector)) apply(target);
  }, true);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (Object.hasOwn(changes, "enabled") || Object.hasOwn(changes, "theme"))) {
      requestAnimationFrame(applyToCurrent);
    }
  });
})();
