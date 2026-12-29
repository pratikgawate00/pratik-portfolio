// Runs before the page paints: applies the saved theme (dark by default) so the
// page never flashes the wrong colors, and marks that JavaScript is on so
// content can animate in. If main.js never starts, everything is shown anyway.
(function () {
  var root = document.documentElement;
  try {
    var saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved);
  } catch (e) {}
  root.classList.add("js");
  setTimeout(function () {
    if (!root.classList.contains("ready")) root.classList.add("no-anim");
  }, 2500);
})();
