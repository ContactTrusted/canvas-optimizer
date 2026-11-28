// One bounded pass over the global navigation after the page has loaded.
// Only the public Student Services label is inspected; no course/user data is read.
(() => {
  if (!document.documentElement.hasAttribute("data-canvas-optimizer-page")) return;
  const menu = document.querySelector("#header #menu");
  if (!menu) return;
  for (const link of menu.querySelectorAll("a.ic-app-header__menu-list-link:not(#global_nav_profile_link)")) {
    const label = link.querySelector(".menu-item__text");
    const text = label ? label.textContent : link.textContent;
    if (text.toLowerCase().replace(/[^a-z]/g, "") !== "studentservices") continue;
    if (link.querySelector("[data-canvas-optimizer-student-services-art]")) continue;
    const graphic = [...link.querySelectorAll("svg, img, i[class*='icon']")]
      .find((element) => !element.closest(".menu-item__text, .menu-item__badge"));
    if (!graphic) continue;
    const slot = document.createElement("span");
    slot.setAttribute("data-canvas-optimizer-student-services-art", "");
    slot.setAttribute("aria-hidden", "true");
    graphic.parentNode.insertBefore(slot, graphic);
    slot.append(graphic);
  }
})();
