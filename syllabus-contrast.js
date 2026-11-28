// Read only the rendered colors of headings and table labels in course content.
// The theme stylesheet applies the ink. The authored colors and text stay intact.
(() => {
  const content = document.querySelector("#application.ic-app #content");
  if (!content) return;
  const syllabus = content.querySelector("#course_syllabus.user_content");
  const wiki = /^\/courses\/\d+(?:\/pages\/[^/]+)?\/?$/.test(location.pathname)
    ? content.querySelector("#wiki_page_show")
    : null;
  if (!syllabus && !wiki) return;

  const wikiBody = () => wiki?.querySelector(".show-content.user_content");

  const linearize = (value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };

  const inkFor = (heading, body) => {
    for (let element = heading; element; element = element.parentElement) {
      const { backgroundColor, backgroundImage } = getComputedStyle(element);
      // A gradient or picture cannot be represented by one solid color.
      if (backgroundImage !== "none") return null;
      const rgb = backgroundColor.match(/^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/);
      if (!rgb) return null;
      const alpha = Number(rgb[4] ?? 1);
      if (alpha === 1) {
        const [red, green, blue] = rgb.slice(1, 4).map(linearize);
        const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        const contrastWithBlack = (luminance + 0.05) / 0.05;
        const contrastWithWhite = 1.05 / (luminance + 0.05);
        return contrastWithBlack >= contrastWithWhite ? "dark" : "light";
      }
      // Stop at the description boundary. Partial opacity depends on the
      // page behind it, which can change when the user switches themes.
      if (element === body || alpha !== 0) return null;
    }
    return null;
  };

  const marker = "data-canvas-optimizer-syllabus-ink";
  const labels = "h1, h2, h3, h4, h5, h6, [role='heading'], caption, th, " +
    "[role='columnheader'], [role='rowheader'], td[colspan]";
  function updateHeadings() {
    const choices = [];
    for (const body of [syllabus, wikiBody()]) {
      if (!body) continue;
      for (const heading of body.querySelectorAll(labels)) {
        if (heading.closest("[contenteditable]:not([contenteditable='false'])")) continue;
        choices.push([heading, inkFor(heading, body)]);
      }
    }
    for (const [heading, ink] of choices) {
      if (ink) heading.setAttribute(marker, ink);
      else heading.removeAttribute(marker);
    }
  }
  updateHeadings();
  // Canvas builds Pages from an initially empty mount during its ready
  // callback. Give that native rendering step a second chance to finish.
  if (wiki && !wikiBody() && document.readyState !== "complete") {
    window.addEventListener("load", updateHeadings, { once: true });
  }

  // Refresh after Canvas Optimizer applies the changed palette, since theming
  // can change which authored backgrounds are actually visible.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (Object.hasOwn(changes, "enabled") || Object.hasOwn(changes, "theme"))) {
      requestAnimationFrame(updateHeadings);
    }
  });
})();
