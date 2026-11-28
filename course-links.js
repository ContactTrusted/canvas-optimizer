// Native link navigation, changed only for an ordinary course-image activation.
// Delegation also covers cards rendered later without polling or observers.
(() => {
  if (location.pathname !== "/") return;
  const selector = 'a[data-testid^="course-"][data-testid$="-link"]:not([data-testid$="-gradebook-link"])';
  document.addEventListener("click", (event) => {
    if (event.isTrusted === false || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!document.documentElement.hasAttribute("data-canvas-optimizer-page")) return;
    if (document.documentElement.getAttribute("data-canvas-optimizer-enabled") === "off") return;
    const link = event.target.closest?.(selector);
    const content = document.getElementById("content");
    if (!link || !content?.contains(link) || !content.querySelector('[data-testid="dashboard-tabs"]') ||
        !link.closest('[data-testid^="course-grade-card-"]')) return;
    let url;
    try { url = new URL(link.getAttribute("href"), location.origin); }
    catch { return; }
    if (url.origin !== location.origin || !/^\/courses\/\d+\/?$/.test(url.pathname)) return;
    event.preventDefault();
    window.open(url.href, "_blank", "noopener");
  }, true);
})();
