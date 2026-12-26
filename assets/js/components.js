(function () {
  async function loadComponent(el) {
    var name = el.getAttribute("data-component");
    if (!name) return;
    try {
      var res = await fetch("components/" + name + ".html");
      if (!res.ok) throw new Error("HTTP " + res.status);
      el.outerHTML = await res.text();
    } catch (err) {
      console.error("Failed to load component:", name, err);
    }
  }

  function markActiveNav() {
    var current = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    document.querySelectorAll("nav.main a, .bottomnav a").forEach(function (a) {
      var href = (a.getAttribute("href") || "").split("?")[0].split("#")[0].toLowerCase();
      if (href === current) a.classList.add("active");
    });
  }

  window.KHAZANA_COMPONENTS_READY = (async function () {
    var nodes = Array.prototype.slice.call(document.querySelectorAll("[data-component]"));
    await Promise.all(nodes.map(loadComponent));
    markActiveNav();
    document.dispatchEvent(new CustomEvent("components:ready"));
  })();
})();
