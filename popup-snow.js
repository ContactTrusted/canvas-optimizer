(() => {
  const layer = document.getElementById("popup-snow");
  const flakes = document.createDocumentFragment();
  const count = 28;
  const glyphs = ["雪", "・", "氷", "・", "霜", "雪", "・"];
  layer.lang = "ja";

  for (let index = 0; index < count; index++) {
    const flake = document.createElement("span");
    flake.textContent = glyphs[index % glyphs.length];
    if (flake.textContent === "・") flake.className = "snow-dot";

    // Give each flake its own horizontal lane and a different starting height.
    const lane = (index + Math.random()) / count;
    const phase = ((index * 11) % count + Math.random()) / count;
    const duration = 8 + Math.random() * 8;
    flake.style.left = `${lane * 98}%`;
    flake.style.animationDuration = `${duration}s`;
    flake.style.animationDelay = `${-phase * duration}s`;
    flake.style.setProperty("--snow-drift", `${Math.round(Math.random() * 20 - 10)}px`);
    flakes.append(flake);
  }

  layer.append(flakes);
})();
