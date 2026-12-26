(function () {
  var D = window.KHAZANA_DATA;
  var PRODUCTS = D.PRODUCTS;
  var CATALOGUE = D.CATALOGUE;
  var CATALOGUE_CATS = D.CATALOGUE_CATS;

  /* Persistent state */
  function readStore(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeStore(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  var cart = readStore("khazana_cart", [{ id: 0, qty: 1 }]);
  var wishlist = readStore("khazana_wishlist", [1, 6]);

  function saveCart() { writeStore("khazana_cart", cart); bagSync(); }
  function saveWishlist() { writeStore("khazana_wishlist", wishlist); }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  function inr(n) { return "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2 }); }
  function waLink(text) { return "https://wa.me/" + D.WA_NUM + "?text=" + encodeURIComponent(text); }

  function bagSync() {
    var el = document.getElementById("bagCount");
    if (!el) return;
    el.textContent = cart.reduce(function (a, c) { return a + c.qty; }, 0);
  }

  var toastTimer;
  function toast(msg) {
    var t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  /* Theme */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    writeStore("khazana_theme", theme);
    document.querySelectorAll(".swatch").forEach(function (s) {
      var on = s.dataset.set === theme;
      s.classList.toggle("active", on);
      s.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  /* Cards */
  function homeProductCard(p) {
    return '<article class="product"><div class="ph"><img src="' + p.img + '" alt="' + esc(p.name) + '" loading="lazy">'
      + '<div class="actions"><button type="button" data-add="' + p.id + '">Add to Bag</button>'
      + '<a href="product.html?id=' + p.id + '">View Product</a></div></div>'
      + '<h3>' + esc(p.name) + '</h3><div class="price">' + p.price + '</div></article>';
  }

  function shopCard(p) {
    var wished = wishlist.indexOf(p.id) > -1;
    return '<article class="pcard"><div class="ph"><a href="product.html?id=' + p.id + '"><img src="' + p.img + '" alt="' + esc(p.name) + '" loading="lazy"></a>'
      + (p.badge ? '<span class="badge">' + esc(p.badge) + '</span>' : '')
      + '<button type="button" class="heart' + (wished ? ' on' : '') + '" data-wish="' + p.id + '" aria-label="Wishlist ' + esc(p.name) + '">' + (wished ? '♥' : '♡') + '</button></div>'
      + '<h3><a href="product.html?id=' + p.id + '">' + esc(p.name) + '</a></h3><div class="price">' + p.price + '</div>'
      + '<div class="rowbtns"><button type="button" data-add="' + p.id + '">Add to Bag</button><button type="button" data-quick="' + p.id + '">Quick View</button></div></article>';
  }

  function catName(slug) {
    var c = CATALOGUE_CATS.filter(function (x) { return x.slug === slug; })[0];
    return c ? c.name : slug;
  }

  function catalogueCard(item) {
    return '<article class="pcard"><div class="ph"><a href="catalogue-product.html?id=' + item.id + '"><img src="' + item.img + '" alt="' + esc(item.name) + '" loading="lazy"></a><span class="badge">In Store</span></div>'
      + '<h3><a href="catalogue-product.html?id=' + item.id + '">' + esc(item.name) + '</a></h3><div class="price">' + esc(catName(item.cat)) + ' · View in store</div>'
      + '<div class="rowbtns"><a href="catalogue-product.html?id=' + item.id + '">View Product</a><a target="_blank" rel="noopener" href="' + waLink("Hello Khazana Stores, I am interested in the " + item.name + " from your Instore Catalogue. Please share price and availability.") + '">WhatsApp Inquiry</a></div></article>';
  }

  /* Quick view modal */
  function openQuick(id) {
    var p = PRODUCTS[id] || PRODUCTS[0];
    var box = document.getElementById("quickBox");
    var modal = document.getElementById("quickModal");
    if (!box || !modal) return;
    box.innerHTML = '<div class="split2"><div class="gallery"><div class="main"><img src="' + p.img + '" alt="' + esc(p.name) + '"></div></div>'
      + '<div class="detail"><div class="eyebrow">' + esc(p.cat) + '</div><h1 style="font-size:28px">' + esc(p.name) + '</h1><div class="price">' + p.price + '</div>'
      + '<p class="muted">' + esc(p.desc) + '</p>'
      + '<div class="btnrow"><button type="button" class="btn solid" data-add="' + p.id + '">Add to Bag</button><a class="btn" href="product.html?id=' + p.id + '">Full Details</a><button type="button" class="btn" data-close-quick>Close</button></div></div></div>';
    modal.classList.add("open");
  }
  function closeQuick() {
    var modal = document.getElementById("quickModal");
    if (modal) modal.classList.remove("open");
  }

  /* Shared header, footer, search, theme bindings */
  function initChrome() {
    applyTheme(readStore("khazana_theme", "black"));
    bagSync();

    var header = document.getElementById("siteHeader");
    var nav = document.getElementById("mainNav");
    var isHome = document.body.dataset.page === "home";

    function onScroll() {
      if (!header) return;
      if (!isHome) { header.classList.add("solid"); return; }
      header.classList.toggle("solid", window.scrollY > window.innerHeight * 0.72 || (nav && nav.classList.contains("open")));
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    var burger = document.getElementById("burger");
    if (burger && nav) {
      burger.addEventListener("click", function () {
        nav.classList.toggle("open");
        onScroll();
      });
      nav.addEventListener("click", function (e) {
        if (e.target.tagName === "A") nav.classList.remove("open");
      });
    }

    /* Search overlay */
    var overlay = document.getElementById("searchOverlay");
    var input = document.getElementById("searchInput");
    var results = document.getElementById("searchResults");
    var searchBtn = document.getElementById("searchBtn");
    var searchClose = document.getElementById("searchClose");

    function renderSearch(q) {
      if (!results) return;
      var term = q.trim().toLowerCase();
      var list = PRODUCTS.filter(function (p) { return (p.name + " " + p.cat).toLowerCase().indexOf(term) > -1; });
      results.innerHTML = list.length
        ? list.map(function (p) { return '<a href="product.html?id=' + p.id + '">' + esc(p.name) + '<span>' + p.price + '</span></a>'; }).join("")
        : '<p style="color:var(--muted)">No match — try “brass” or “ceramic”.</p>';
    }

    if (searchBtn && overlay && input) {
      searchBtn.addEventListener("click", function () {
        overlay.classList.add("open");
        renderSearch("");
        setTimeout(function () { input.focus(); }, 50);
      });
      if (searchClose) searchClose.addEventListener("click", function () { overlay.classList.remove("open"); });
      overlay.addEventListener("click", function (e) { if (e.target === overlay) overlay.classList.remove("open"); });
      input.addEventListener("input", function () { renderSearch(input.value); });
    }

    /* Theme switcher */
    document.querySelectorAll(".swatch").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyTheme(btn.dataset.set);
        var hex = { black: "#171717", grey: "#6E6E6E", white: "#FFFFFF" }[btn.dataset.set];
        toast(btn.textContent.trim() + " theme — " + hex);
      });
    });

    /* Newsletter form */
    var newsForm = document.getElementById("newsForm");
    if (newsForm) {
      newsForm.addEventListener("submit", function (e) {
        e.preventDefault();
        toast("Thank you — you are on the list for new arrivals.");
        e.target.reset();
      });
    }
  }

  /* Global delegated interactions */
  document.addEventListener("click", function (e) {
    var t;
    if ((t = e.target.closest("[data-add]"))) {
      e.preventDefault();
      var id = parseInt(t.dataset.add, 10);
      var qty = t.dataset.useQty ? parseInt((document.getElementById("qtyVal") || {}).textContent || "1", 10) : 1;
      var line = cart.filter(function (c) { return c.id === id; })[0];
      if (line) line.qty += qty; else cart.push({ id: id, qty: qty });
      saveCart();
      toast(PRODUCTS[id].name + " added to your bag");
      return;
    }
    if ((t = e.target.closest("[data-wish]"))) {
      e.preventDefault();
      var wid = parseInt(t.dataset.wish, 10);
      var idx = wishlist.indexOf(wid);
      if (idx > -1) {
        wishlist.splice(idx, 1);
        toast("Removed from wishlist");
      } else {
        wishlist.push(wid);
        toast(PRODUCTS[wid].name + " saved to wishlist");
      }
      saveWishlist();
      if (document.body.dataset.page === "wishlist") initWishlist();
      else {
        t.classList.toggle("on", wishlist.indexOf(wid) > -1);
        if (t.classList.contains("heart")) t.textContent = wishlist.indexOf(wid) > -1 ? "♥" : "♡";
        else t.textContent = wishlist.indexOf(wid) > -1 ? "♥ In Wishlist" : "♡ Wishlist";
      }
      return;
    }
    if ((t = e.target.closest("[data-quick]"))) { e.preventDefault(); openQuick(parseInt(t.dataset.quick, 10)); return; }
    if ((t = e.target.closest("[data-close-quick]"))) { closeQuick(); return; }
    if (e.target.id === "quickModal") { closeQuick(); return; }
    if ((t = e.target.closest("[data-thumb]"))) {
      var main = document.getElementById("galMain");
      if (main) main.src = t.dataset.thumb;
      t.parentElement.querySelectorAll("button").forEach(function (b) { b.classList.toggle("active", b === t); });
      return;
    }
    if ((t = e.target.closest("[data-qty]"))) {
      var v = document.getElementById("qtyVal");
      if (v) v.textContent = Math.max(1, parseInt(v.textContent, 10) + parseInt(t.dataset.qty, 10));
      return;
    }
    if ((t = e.target.closest("[data-cartqty]"))) {
      var bits = t.dataset.cartqty.split(":");
      var line2 = cart.filter(function (c) { return c.id === parseInt(bits[0], 10); })[0];
      if (line2) {
        line2.qty += parseInt(bits[1], 10);
        if (line2.qty < 1) cart = cart.filter(function (c) { return c !== line2; });
      }
      saveCart();
      initCart();
      return;
    }
    if ((t = e.target.closest("[data-cartremove]"))) {
      cart = cart.filter(function (c) { return c.id !== parseInt(t.dataset.cartremove, 10); });
      saveCart();
      initCart();
      return;
    }
    if ((t = e.target.closest("[data-chip]"))) {
      t.parentElement.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("active", c === t); });
      return;
    }
    if ((t = e.target.closest("[data-faq]"))) { t.parentElement.classList.toggle("open"); return; }
    if ((t = e.target.closest("[data-toast]"))) { toast(t.dataset.toast); return; }
  });

  /* Form validation */
  document.addEventListener("submit", function (e) {
    var form = e.target;
    if (!form.hasAttribute("data-demo-form")) return;
    e.preventDefault();
    var ok = true;
    form.querySelectorAll("[data-req],[data-email],[data-phone],[data-pin]").forEach(function (inp) {
      var v = inp.value.trim();
      var valid = true;
      if (inp.hasAttribute("data-req") && !v) valid = false;
      if (inp.hasAttribute("data-email") && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) valid = false;
      if (inp.hasAttribute("data-phone") && v && v.replace(/\D/g, "").length < 10) valid = false;
      if (inp.hasAttribute("data-pin") && v && !/^\d{6}$/.test(v)) valid = false;
      var wrap = inp.closest(".field");
      if (wrap) wrap.classList.toggle("err", !valid);
      if (!valid) ok = false;
    });
    if (!ok) { toast("Please check the highlighted fields"); return; }
    if (form.dataset.clearCart === "1") {
      cart = [];
      saveCart();
    }
    form.innerHTML = '<div class="success-box" style="border:0;padding:24px 0"><div class="tick">✓</div>'
      + '<h3 style="font-weight:400;font-size:24px;margin-bottom:8px">' + esc(form.dataset.success || "Done") + '</h3>'
      + '<p style="color:var(--muted)">' + esc(form.dataset.successMsg || "") + '</p></div>';
  });

  /* Page initializers */
  function initHome() {
    var pg = document.getElementById("productGrid");
    var cg = document.getElementById("ceramicGrid");
    var rs = document.getElementById("reelStrip");
    if (pg) pg.innerHTML = PRODUCTS.slice(0, 6).map(homeProductCard).join("");
    if (cg) cg.innerHTML = PRODUCTS.slice(6).map(homeProductCard).join("");
    if (rs) {
      rs.innerHTML = (D.REELS || []).map(function (src, i) {
        var poster = PRODUCTS[i] ? PRODUCTS[i].img : "";
        return '<div class="reel"><video data-src="' + src + '" poster="' + poster + '" preload="none" muted loop playsinline></video></div>';
      }).join("");

      var reelVideos = rs.querySelectorAll("video[data-src]");
      if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            var v = entry.target;
            if (entry.isIntersecting) {
              if (!v.getAttribute("src")) {
                v.src = v.dataset.src;
                v.load();
              }
              var p = v.play();
              if (p && p.catch) p.catch(function () {});
            } else if (v.getAttribute("src") && !v.paused) {
              v.pause();
            }
          });
        }, { rootMargin: "250px 0px", threshold: 0.1 });
        reelVideos.forEach(function (v) { io.observe(v); });
      } else {
        reelVideos.forEach(function (v) {
          v.src = v.dataset.src;
          v.play().catch(function () {});
        });
      }
    }

    /* Hero carousel */
    var slides = document.querySelectorAll(".slide"), dotsBox = document.getElementById("heroDots"), cur = 0, timer;
    if (slides.length && dotsBox) {
      slides.forEach(function (_, i) {
        var d = document.createElement("button");
        d.setAttribute("aria-label", "Go to slide " + (i + 1));
        d.innerHTML = "<span></span>";
        if (i === 0) d.classList.add("active");
        d.addEventListener("click", function () { go(i); restart(); });
        dotsBox.appendChild(d);
      });
      function go(i) {
        cur = (i + slides.length) % slides.length;
        slides.forEach(function (s, j) { s.classList.toggle("active", j === cur); });
        dotsBox.querySelectorAll("button").forEach(function (d, j) { d.classList.toggle("active", j === cur); });
      }
      function restart() {
        clearInterval(timer);
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          timer = setInterval(function () { go(cur + 1); }, 5500);
        }
      }
      restart();
    }

    /* Pagers */
    document.querySelectorAll("[data-pager]").forEach(function (pager) {
      var track = pager.querySelector(".pager-track");
      var prev = pager.querySelector(".chev.prev"), next = pager.querySelector(".chev.next");
      var idx = 0;
      function maxIdx() { return Math.max(0, track.children.length - 3); }
      function apply() {
        idx = Math.min(Math.max(idx, 0), maxIdx());
        var item = track.children[0];
        var step = item ? item.getBoundingClientRect().width + 20 : 0;
        track.style.transform = "translateX(" + (-idx * step) + "px)";
        prev.disabled = idx === 0;
        next.disabled = idx === maxIdx();
      }
      prev.addEventListener("click", function () { idx--; apply(); });
      next.addEventListener("click", function () { idx++; apply(); });
      window.addEventListener("resize", apply);
      apply();
    });

    /* Gifting cycler */
    var giftIdx = 0, giftThumb = document.getElementById("giftThumb");
    function giftGo(d) {
      if (!giftThumb) return;
      giftIdx = (giftIdx + d + 6) % 6;
      giftThumb.src = PRODUCTS[giftIdx].img;
      giftThumb.alt = PRODUCTS[giftIdx].name;
    }
    var gp = document.getElementById("giftPrev"), gn = document.getElementById("giftNext");
    if (gp && gn) {
      gp.addEventListener("click", function () { giftGo(-1); });
      gn.addEventListener("click", function () { giftGo(1); });
    }

    /* Shop the look */
    var lookDots = document.getElementById("lookDots");
    if (lookDots) {
      var lookIdx = 0;
      D.LOOKS.forEach(function (_, i) {
        var d = document.createElement("button");
        d.setAttribute("aria-label", "Look " + (i + 1));
        d.innerHTML = "<span></span>";
        d.addEventListener("click", function () { lookGo(i); });
        lookDots.appendChild(d);
      });
      function lookGo(i) {
        lookIdx = (i + D.LOOKS.length) % D.LOOKS.length;
        var L = D.LOOKS[lookIdx], p = PRODUCTS[L.productId];
        document.getElementById("lookImg").src = L.img;
        document.getElementById("lookImg").alt = L.alt;
        document.getElementById("lookThumb").src = p.img;
        document.getElementById("lookThumb").alt = p.name;
        document.getElementById("lookName").textContent = p.name;
        document.getElementById("lookPrice").textContent = p.price;
        document.getElementById("lookLink").href = "product.html?id=" + p.id;
        lookDots.querySelectorAll("button").forEach(function (d, j) { d.classList.toggle("active", j === lookIdx); });
      }
      document.getElementById("lookPrev").addEventListener("click", function () { lookGo(lookIdx - 1); });
      document.getElementById("lookNext").addEventListener("click", function () { lookGo(lookIdx + 1); });
      lookGo(0);
    }
  }

  function initShop() {
    var params = new URLSearchParams(location.search);
    var cat = params.get("cat") || "";
    var sort = params.get("sort") || "";
    var q = (params.get("q") || "").trim().toLowerCase();

    var cats = ["Brass Gifts", "Brass Sculptures", "Ceramic Gifts", "Ceramic Vases"];
    var chips = document.getElementById("shopChips");
    if (chips) {
      chips.innerHTML = '<a class="chip' + (!cat ? ' active' : '') + '" href="shop.html">All</a>'
        + cats.map(function (c) { return '<a class="chip' + (cat === c ? ' active' : '') + '" href="shop.html?cat=' + encodeURIComponent(c) + '">' + esc(c) + '</a>'; }).join("");
    }
    var sel = document.getElementById("sortSel");
    if (sel) {
      sel.value = sort;
      sel.addEventListener("change", function () {
        var p = new URLSearchParams(location.search);
        if (sel.value) p.set("sort", sel.value); else p.delete("sort");
        location.search = p.toString();
      });
    }
    var list = PRODUCTS.filter(function (p) {
      var okCat = !cat || p.cat === cat;
      var okQ = !q || (p.name + " " + p.cat).toLowerCase().indexOf(q) > -1;
      return okCat && okQ;
    });
    if (sort === "low") list.sort(function (a, b) { return a.num - b.num; });
    if (sort === "high") list.sort(function (a, b) { return b.num - a.num; });
    if (sort === "name") list.sort(function (a, b) { return a.name.localeCompare(b.name); });

    var title = document.getElementById("shopTitle");
    if (title) title.textContent = cat || (q ? "Search: " + params.get("q") : "Shop All");

    var grid = document.getElementById("shopGrid");
    if (grid) {
      grid.innerHTML = list.length
        ? '<div class="grid3">' + list.map(shopCard).join("") + '</div>'
        : '<div class="empty"><h3>Nothing here yet</h3><p>Try another category or search term.</p><p style="margin-top:18px"><a class="btn" href="shop.html">Shop All</a></p></div>';
    }
  }

  function initProduct() {
    var id = parseInt(new URLSearchParams(location.search).get("id") || "0", 10);
    var p = PRODUCTS[id] || PRODUCTS[0];
    var wished = wishlist.indexOf(p.id) > -1;
    var thumbs = [p.img, "assets/images/look-interior.webp", "assets/images/gifting-display.webp", "assets/images/showroom.webp"];
    var related = PRODUCTS.filter(function (x) { return x.id !== p.id && x.cat === p.cat; })
      .concat(PRODUCTS.filter(function (x) { return x.id !== p.id && x.cat !== p.cat; })).slice(0, 3);

    document.getElementById("prodCrumb").innerHTML = '<a href="index.html">Home</a> &nbsp;/&nbsp; <a href="shop.html?cat=' + encodeURIComponent(p.cat) + '">' + esc(p.cat) + '</a> &nbsp;/&nbsp; ' + esc(p.name);
    document.getElementById("prodHeroTitle").textContent = p.name;
    document.getElementById("prodDetail").innerHTML =
      '<div class="split2"><div class="gallery"><div class="main"><img id="galMain" src="' + p.img + '" alt="' + esc(p.name) + '"></div>'
      + '<div class="thumbs">' + thumbs.map(function (t, i) { return '<button type="button" class="' + (i === 0 ? 'active' : '') + '" data-thumb="' + t + '"><img src="' + t + '" alt="View ' + (i + 1) + '"></button>'; }).join("") + '</div></div>'
      + '<div class="detail"><div class="eyebrow">' + esc(p.cat) + ' · Khazana Stores</div><h1>' + esc(p.name) + '</h1>'
      + '<div class="price">' + p.price + ' <span class="muted" style="font-size:14px">GST included</span></div>'
      + '<p class="muted">' + esc(p.desc) + '</p>'
      + '<div class="field" style="margin-top:22px"><label>Finish</label><div class="chips"><button type="button" class="chip active" data-chip>As Shown</button><button type="button" class="chip" data-chip>Antique</button><button type="button" class="chip" data-chip>Polished</button></div></div>'
      + '<div style="margin-top:24px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span class="qty"><button type="button" data-qty="-1" aria-label="Decrease quantity">−</button><b id="qtyVal">1</b><button type="button" data-qty="1" aria-label="Increase quantity">+</button></span>'
      + '<button type="button" class="btn solid" data-add="' + p.id + '" data-use-qty="1">Add to Bag</button>'
      + '<button type="button" class="btn" data-wish="' + p.id + '">' + (wished ? '♥ In Wishlist' : '♡ Wishlist') + '</button></div>'
      + '<div class="btnrow"><a class="btn wa-btn" target="_blank" rel="noopener" href="' + waLink("Hello Khazana Stores, I am interested in " + p.name + " (" + p.price + "). Please share more details.") + '">Ask on WhatsApp</a></div>'
      + '<form class="news-form" id="pinForm" style="margin:28px 0 0"><input inputmode="numeric" maxlength="6" placeholder="Delivery pincode — e.g. 380054" aria-label="Delivery pincode" id="pinInput"><button type="submit">Check</button></form>'
      + '<p class="muted" id="pinMsg" style="font-size:14.5px"></p>'
      + '<div class="spec"><div><span>Material</span><b style="font-weight:500">' + (p.cat.indexOf("Ceramic") === 0 ? "Handcrafted ceramic" : "Cast brass, hand-finished") + '</b></div>'
      + '<div><span>Delivery</span><b style="font-weight:500">Pan-India, carefully packed</b></div>'
      + '<div><span>Gifting</span><b style="font-weight:500">Gift wrap &amp; note available</b></div>'
      + '<div><span>See it in person</span><b style="font-weight:500">Bodakdev, Ahmedabad</b></div></div></div></div>';
    document.getElementById("relatedGrid").innerHTML = related.map(shopCard).join("");

    var pinForm = document.getElementById("pinForm");
    if (pinForm) {
      pinForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var pin = document.getElementById("pinInput").value.trim();
        document.getElementById("pinMsg").textContent = /^\d{6}$/.test(pin)
          ? "Delivery to " + pin + ": 5–7 working days, carefully packed. Gift wrap available."
          : "Please enter a valid 6-digit pincode.";
      });
    }
  }

  function initCatalogue() {
    var cat = new URLSearchParams(location.search).get("cat") || "";
    var chips = document.getElementById("catChips");
    if (chips) {
      chips.innerHTML = '<a class="chip' + (!cat ? ' active' : '') + '" href="catalogue.html">All Furniture</a>'
        + CATALOGUE_CATS.map(function (c) { return '<a class="chip' + (cat === c.slug ? ' active' : '') + '" href="catalogue.html?cat=' + c.slug + '">' + esc(c.name) + '</a>'; }).join("");
    }
    var list = CATALOGUE.filter(function (i) { return !cat || i.cat === cat; });
    document.getElementById("catalogueGrid").innerHTML = list.map(catalogueCard).join("");
  }

  function initCatalogueProduct() {
    var id = parseInt(new URLSearchParams(location.search).get("id") || "0", 10);
    var item = CATALOGUE[id] || CATALOGUE[0];
    var slides = [item.img, "assets/images/showroom.webp", "assets/images/look-interior.webp", "assets/images/banner-furniture.webp"];
    var more = CATALOGUE.filter(function (x) { return x.cat === item.cat && x.id !== item.id; });

    document.getElementById("catProdCrumb").innerHTML = '<a href="index.html">Home</a> &nbsp;/&nbsp; <a href="catalogue.html">Instore Catalogue</a> &nbsp;/&nbsp; ' + esc(item.name);
    document.getElementById("catProdHeroTitle").textContent = item.name;
    document.getElementById("catProdDetail").innerHTML =
      '<div class="cat-slider" id="catSlider">'
      + '<div class="cat-slider-stage" id="catSliderStage">'
      + '<div class="cat-slider-track" id="catSliderTrack">'
      + slides.map(function (src, k) {
          return '<div class="cat-slide"><img src="' + src + '" alt="' + esc(item.name) + ' — view ' + (k + 1) + '"></div>';
        }).join("")
      + '</div>'
      + '<button type="button" class="chev prev" id="catSlidePrev" aria-label="Previous image"><svg viewBox="0 0 24 44"><path d="M20 4L6 22l14 18"/></svg></button>'
      + '<button type="button" class="chev next" id="catSlideNext" aria-label="Next image"><svg viewBox="0 0 24 44"><path d="M4 4l14 18L4 40"/></svg></button>'
      + '</div>'
      + '<div class="look-dots" id="catSlideDots">'
      + slides.map(function (_, k) {
          return '<button type="button" class="' + (k === 0 ? 'active' : '') + '" aria-label="View ' + (k + 1) + '"><span></span></button>';
        }).join("")
      + '</div>'
      + '</div>'
      + '<div class="lightbox" id="catLightbox" role="dialog" aria-label="Image zoom">'
      + '<button type="button" class="lightbox-close" id="lbClose" aria-label="Close zoom">×</button>'
      + '<button type="button" class="chev prev" id="lbPrev" aria-label="Previous image"><svg viewBox="0 0 24 44"><path d="M20 4L6 22l14 18"/></svg></button>'
      + '<img class="lightbox-img" id="lbImg" src="" alt="' + esc(item.name) + '">'
      + '<button type="button" class="chev next" id="lbNext" aria-label="Next image"><svg viewBox="0 0 24 44"><path d="M4 4l14 18L4 40"/></svg></button>'
      + '</div>'
      + '<div class="detail cat-detail-wrap"><div class="eyebrow">' + esc(catName(item.cat)) + ' · Imported from Spain</div><h1>' + esc(item.name) + '</h1>'
      + '<p class="muted">On display at our Bodakdev store. This is a view-only catalogue piece — sit in it, feel the material, and our team will share price and availability personally.</p>'
      + '<div class="spec"><div><span>Dimensions</span><b style="font-weight:500">' + esc(item.dims) + '</b></div>'
      + '<div><span>Material</span><b style="font-weight:500">' + esc(item.mat) + '</b></div>'
      + '<div><span>Colour / Finish</span><b style="font-weight:500">' + esc(item.colour) + '</b></div>'
      + '<div><span>Where to see it</span><b style="font-weight:500">Khazana Stores, Bodakdev</b></div>'
      + '<div><span>Delivery</span><b style="font-weight:500">White-glove delivery &amp; installation</b></div></div>'
      + '<div class="btnrow"><a class="btn wa-btn" target="_blank" rel="noopener" href="' + waLink("Hello Khazana Stores, I am interested in the " + item.name + " (" + catName(item.cat) + ") from your Instore Catalogue. Please share price and availability.") + '">Inquire on WhatsApp</a>'
      + '<a class="btn" href="stores.html#appointment">Book Private Viewing</a><a class="btn" href="tel:+919879554463">Call the Store</a></div></div>';

    var slideIdx = 0;
    var stage = document.getElementById("catSliderStage");
    var track = document.getElementById("catSliderTrack");
    var prevBtn = document.getElementById("catSlidePrev");
    var nextBtn = document.getElementById("catSlideNext");
    var slideEls = document.querySelectorAll("#catSlider .cat-slide");
    var dotEls = document.querySelectorAll("#catSlideDots button");

    function perView() { return window.innerWidth <= 640 ? 1 : 2; }
    function maxSlide() { return Math.max(0, slideEls.length - perView()); }

    function goSlide(n) {
      slideIdx = Math.min(Math.max(n, 0), maxSlide());
      var step = slideEls[0] ? slideEls[0].getBoundingClientRect().width + 16 : 0;
      track.style.transform = "translateX(" + (-slideIdx * step) + "px)";
      prevBtn.disabled = slideIdx === 0;
      nextBtn.disabled = slideIdx === maxSlide();
      dotEls.forEach(function (el, idx) { el.classList.toggle("active", idx === slideIdx); });
    }

    slideEls.forEach(function (sl, idx) {
      var img = sl.querySelector("img");
      if (img) {
        img.addEventListener("click", function () {
          if (dragMoved) return;
          openLightbox(idx);
        });
      }
    });
    window.addEventListener("resize", function () { goSlide(slideIdx); });
    goSlide(0);

    prevBtn.addEventListener("click", function () { goSlide(slideIdx - 1); });
    nextBtn.addEventListener("click", function () { goSlide(slideIdx + 1); });
    dotEls.forEach(function (dot, idx) { dot.addEventListener("click", function () { goSlide(idx); }); });

    /* Touch / pointer swipe support */
    var startX = 0, dragMoved = false;
    stage.addEventListener("pointerdown", function (e) { startX = e.clientX; dragMoved = false; });
    stage.addEventListener("pointermove", function (e) { if (startX && Math.abs(e.clientX - startX) > 10) dragMoved = true; });
    stage.addEventListener("pointerup", function (e) {
      if (!startX) return;
      var diff = e.clientX - startX;
      startX = 0;
      if (Math.abs(diff) > 45) goSlide(diff < 0 ? slideIdx + 1 : slideIdx - 1);
      setTimeout(function () { dragMoved = false; }, 50);
    });

    /* Lightbox zoom */
    var lb = document.getElementById("catLightbox");
    var lbImg = document.getElementById("lbImg");
    var lbIdx = 0;
    function openLightbox(idx) {
      lbIdx = (idx + slides.length) % slides.length;
      lbImg.src = slides[lbIdx];
      lbImg.classList.remove("zoomed");
      lb.classList.add("open");
    }
    function closeLightbox() {
      lb.classList.remove("open");
      lbImg.classList.remove("zoomed");
    }
    lbImg.addEventListener("click", function (e) { e.stopPropagation(); lbImg.classList.toggle("zoomed"); });
    document.getElementById("lbClose").addEventListener("click", closeLightbox);
    document.getElementById("lbPrev").addEventListener("click", function (e) { e.stopPropagation(); openLightbox(lbIdx - 1); });
    document.getElementById("lbNext").addEventListener("click", function (e) { e.stopPropagation(); openLightbox(lbIdx + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) closeLightbox(); });
    document.addEventListener("keydown", function (e) {
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") openLightbox(lbIdx - 1);
      if (e.key === "ArrowRight") openLightbox(lbIdx + 1);
    });

    document.getElementById("catMoreGrid").innerHTML = more.map(catalogueCard).join("");
  }

  function cartTotals() {
    var sub = cart.reduce(function (a, c) { return a + (PRODUCTS[c.id] ? PRODUCTS[c.id].num * c.qty : 0); }, 0);
    var ship = sub >= 5000 || sub === 0 ? 0 : 499;
    return { sub: sub, ship: ship, total: sub + ship };
  }

  function initCart() {
    var box = document.getElementById("cartContainer");
    if (!box) return;
    if (!cart.length) {
      box.innerHTML = '<div class="empty"><h3>Your bag is empty</h3><p>Add something beautiful.</p><p style="margin-top:18px"><a class="btn" href="shop.html">Shop All</a></p></div>';
      return;
    }
    var t = cartTotals();
    box.innerHTML = '<div class="split2"><div>' + cart.map(function (c) {
      var p = PRODUCTS[c.id];
      if (!p) return "";
      return '<div class="cart-row"><img src="' + p.img + '" alt="' + esc(p.name) + '"><div><h3 style="font-weight:400;font-size:17px"><a href="product.html?id=' + p.id + '">' + esc(p.name) + '</a></h3><div style="color:var(--muted)">' + p.price + '</div>'
        + '<div style="margin-top:10px;display:flex;gap:12px;align-items:center"><span class="qty"><button type="button" data-cartqty="' + c.id + ':-1">−</button><b>' + c.qty + '</b><button type="button" data-cartqty="' + c.id + ':1">+</button></span>'
        + '<button type="button" data-cartremove="' + c.id + '" style="text-decoration:underline;color:var(--muted)">Remove</button></div></div>'
        + '<div class="cart-end" style="font-size:17px">' + inr(p.num * c.qty) + '</div></div>';
    }).join("") + '</div>'
    + '<div class="panelbox"><h3 style="letter-spacing:.24em;text-transform:uppercase;font-size:14px;margin-bottom:14px">Order Summary</h3>'
    + '<div class="sumrow"><span>Subtotal</span><span>' + inr(t.sub) + '</span></div>'
    + '<div class="sumrow"><span>Delivery</span><span>' + (t.ship ? inr(t.ship) : "Complimentary") + '</span></div>'
    + '<div class="sumrow total"><span>Total</span><span>' + inr(t.total) + '</span></div>'
    + '<form class="news-form" id="couponForm" style="margin:20px 0"><input placeholder="Gift / privilege code" aria-label="Code"><button type="submit">Apply</button></form><p id="couponMsg" style="color:var(--muted);font-size:14px"></p>'
    + '<a class="btn solid" href="checkout.html" style="width:100%">Proceed to Checkout</a>'
    + '<p style="text-align:center;margin:16px 0 0"><a href="shop.html" style="text-decoration:underline;color:var(--muted)">Continue shopping</a></p></div></div>';

    var cf = document.getElementById("couponForm");
    if (cf) {
      cf.addEventListener("submit", function (e) {
        e.preventDefault();
        document.getElementById("couponMsg").textContent = "Privilege codes are shared personally with store clients — this demo code is not active.";
      });
    }
  }

  function initCheckout() {
    var sum = document.getElementById("checkoutSummary");
    if (!sum) return;
    var t = cartTotals();
    sum.innerHTML = '<h3 style="letter-spacing:.24em;text-transform:uppercase;font-size:14px;margin-bottom:14px">Your Order</h3>'
      + (cart.length ? cart.map(function (c) { var p = PRODUCTS[c.id]; return '<div class="sumrow"><span>' + esc(p.name) + ' × ' + c.qty + '</span><span>' + inr(p.num * c.qty) + '</span></div>'; }).join("") : '<p style="color:var(--muted)">Bag is empty.</p>')
      + '<div class="sumrow"><span>Delivery</span><span>' + (t.ship ? inr(t.ship) : "Complimentary") + '</span></div>'
      + '<div class="sumrow total"><span>Total</span><span>' + inr(t.total) + '</span></div>';
  }

  function initWishlist() {
    var box = document.getElementById("wishlistContainer");
    if (!box) return;
    var list = PRODUCTS.filter(function (p) { return wishlist.indexOf(p.id) > -1; });
    box.innerHTML = list.length
      ? '<div class="grid3">' + list.map(shopCard).join("") + '</div>'
      : '<div class="empty"><h3>Your wishlist is empty</h3><p>Tap the heart on any product to save it here.</p><p style="margin-top:18px"><a class="btn" href="shop.html">Discover Pieces</a></p></div>';
  }

  function initAccount() {
    var tabs = document.querySelectorAll("[data-acct-tab]");
    var panels = document.querySelectorAll("[data-acct-panel]");
    function show(name) {
      tabs.forEach(function (t) { t.classList.toggle("active", t.dataset.acctTab === name); });
      panels.forEach(function (p) { p.style.display = p.dataset.acctPanel === name ? "block" : "none"; });
    }
    tabs.forEach(function (t) {
      t.addEventListener("click", function () { show(t.dataset.acctTab); });
    });
    if (tabs.length) show("dashboard");
  }

  function initContact() {
    var faqList = document.getElementById("faqList");
    if (faqList) {
      faqList.innerHTML = D.FAQS.map(function (f, i) {
        return '<div class="faq-item' + (i === 0 ? ' open' : '') + '"><button type="button" data-faq>' + esc(f[0]) + '<span>+</span></button><div class="ans">' + esc(f[1]) + '</div></div>';
      }).join("");
    }
  }

  function boot() {
    initChrome();
    var page = document.body.dataset.page;
    if (page === "home") initHome();
    if (page === "shop") initShop();
    if (page === "product") initProduct();
    if (page === "catalogue") initCatalogue();
    if (page === "catalogue-product") initCatalogueProduct();
    if (page === "cart") initCart();
    if (page === "checkout") initCheckout();
    if (page === "wishlist") initWishlist();
    if (page === "account") initAccount();
    if (page === "contact") initContact();
  }

  if (window.KHAZANA_COMPONENTS_READY) {
    window.KHAZANA_COMPONENTS_READY.then(boot);
  } else {
    document.addEventListener("DOMContentLoaded", boot);
  }
})();
