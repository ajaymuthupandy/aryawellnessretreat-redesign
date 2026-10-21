(function () {
  // Mobile menu
  var toggle = document.querySelector(".menu-toggle");
  var nav = document.getElementById("site-nav");
  var setMenu = function (open) {
    toggle.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
  };
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      setMenu(toggle.getAttribute("aria-expanded") !== "true");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        setMenu(false);
        toggle.focus();
      }
    });
    // Tapping outside the open menu closes it
    document.addEventListener("click", function (e) {
      if (nav.classList.contains("is-open") && !nav.contains(e.target) && !toggle.contains(e.target)) setMenu(false);
    });
    // Coming back with the browser's back button should never show a stale open menu
    window.addEventListener("pageshow", function () { setMenu(false); });
  }

  // Page transitions. Browsers that support cross-document View Transitions
  // handle this in CSS; everything else gets a short fade out before leaving.
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!("CSSViewTransitionRule" in window) && !reduceMotion) {
    var root = document.documentElement;
    root.classList.add("fallback-transitions");
    window.addEventListener("pageshow", function () { root.classList.remove("is-leaving"); });
    document.addEventListener("click", function (e) {
      var link = e.target.closest && e.target.closest("a[href]");
      if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (link.target === "_blank" || link.hasAttribute("download")) return;
      var url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;                                  // external, mailto:, tel:
      if (url.pathname === location.pathname && url.search === location.search) return; // same-page anchors
      if (/\.(jpe?g|png|webp|pdf)$/i.test(url.pathname)) return;                  // gallery images
      e.preventDefault();
      if (toggle && nav) setMenu(false);
      root.classList.add("is-leaving");
      setTimeout(function () { location.href = url.href; }, 190);
    });
  }

  // Hairline under the header once the page scrolls
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () { header.classList.toggle("is-scrolled", window.scrollY > 8); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Forms are sent through /api/contact. If that endpoint isn't available
  // (not configured, or the site is opened locally), the guest's email app
  // opens with the message filled in instead.
  document.querySelectorAll("form[data-mailto]").forEach(function (form) {
    var button = form.querySelector('button[type="submit"]');
    var status = document.createElement("p");
    status.className = "form__status";
    status.setAttribute("role", "status");
    status.hidden = true;
    form.insertBefore(status, form.querySelector(".form__foot"));

    var showStatus = function (text, isError) {
      status.textContent = text;
      status.classList.toggle("is-error", !!isError);
      status.hidden = false;
    };

    var fields = function () {
      var out = [];
      form.querySelectorAll("input, select, textarea").forEach(function (el) {
        if (!el.name || el.name === "website" || !el.value.trim()) return;
        var label = form.querySelector('label[for="' + el.id + '"]');
        out.push({ name: el.name, label: label ? label.textContent.trim() : el.name, value: el.value.trim() });
      });
      return out;
    };

    var openEmailApp = function (list) {
      var subject = form.getAttribute("data-subject") || "Website enquiry";
      var nameField = form.querySelector('[name="name"]');
      if (nameField && nameField.value.trim()) subject += " — " + nameField.value.trim();
      window.location.href = "mailto:" + form.getAttribute("data-mailto") +
        "?subject=" + encodeURIComponent(subject) +
        "&body=" + encodeURIComponent(list.map(function (f) { return f.label + ": " + f.value; }).join("\n\n"));
      showStatus("Your email app should open with the message ready to send. If it doesn't, write to " +
        form.getAttribute("data-mailto") + ".");
    };

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      var list = fields();
      var trap = form.querySelector('[name="website"]');
      button.disabled = true;
      var label = button.textContent;
      button.textContent = "Sending…";

      fetch("/api/contact/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form: form.getAttribute("data-form"), fields: list, website: trap ? trap.value : "" })
      }).then(function (res) {
        if (res.ok) {
          form.reset();
          showStatus("Thank you, your message has been sent. We'll reply to the email address you gave.");
        } else if (res.status === 404 || res.status === 405 || res.status === 501 || res.status === 503) {
          openEmailApp(list);
        } else {
          showStatus("Sorry, something went wrong. Please try again or email " + form.getAttribute("data-mailto") + ".", true);
        }
      }).catch(function () {
        openEmailApp(list);
      }).then(function () {
        button.disabled = false;
        button.textContent = label;
      });
    });
  });

  // Gallery viewer: photos open inside the page instead of as a bare file
  var gallery = document.querySelector(".gallery");
  if (gallery && typeof HTMLDialogElement === "function") {
    var links = Array.prototype.slice.call(gallery.querySelectorAll("a"));
    var box = document.createElement("dialog");
    box.className = "lightbox";
    box.setAttribute("aria-label", "Photo viewer");
    box.innerHTML = '<div class="lightbox__inner"><img alt=""><button type="button" class="lightbox__close" aria-label="Close">×</button>' +
      '<button type="button" class="lightbox__prev" aria-label="Previous photo">←</button>' +
      '<button type="button" class="lightbox__next" aria-label="Next photo">→</button><p class="lightbox__count"></p></div>';
    document.body.appendChild(box);
    var big = box.querySelector("img"), count = box.querySelector(".lightbox__count"), index = 0;
    var show = function (i) {
      index = (i + links.length) % links.length;
      var thumb = links[index].querySelector("img");
      big.src = links[index].href;
      big.alt = thumb ? thumb.alt : "";
      count.textContent = (index + 1) + " / " + links.length;
    };
    links.forEach(function (a, i) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        show(i);
        box.showModal();
      });
    });
    box.querySelector(".lightbox__close").addEventListener("click", function () { box.close(); });
    box.querySelector(".lightbox__prev").addEventListener("click", function () { show(index - 1); });
    box.querySelector(".lightbox__next").addEventListener("click", function () { show(index + 1); });
    box.addEventListener("click", function (e) { if (e.target === box || e.target.classList.contains("lightbox__inner")) box.close(); });
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") show(index - 1);
      if (e.key === "ArrowRight") show(index + 1);
    });
    box.addEventListener("close", function () { links[index].focus(); });
  }

  // Swipe dots under the "Life at Arya" row when it scrolls sideways
  var row = document.querySelector(".features");
  if (row) {
    var cards = row.querySelectorAll(".feature");
    var dots = document.createElement("div");
    dots.className = "swipe-dots";
    dots.setAttribute("aria-hidden", "true");
    cards.forEach(function () { dots.appendChild(document.createElement("span")); });
    row.parentNode.insertBefore(dots, row.nextSibling);
    var mark = function () {
      var step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 1;
      var max = row.scrollWidth - row.clientWidth;
      var i = row.scrollLeft >= max - 2 ? cards.length - 1 : Math.round(row.scrollLeft / step);
      dots.querySelectorAll("span").forEach(function (d, n) { d.classList.toggle("is-active", n === i); });
    };
    row.addEventListener("scroll", mark, { passive: true });
    mark();
  }

  var year = document.querySelector("[data-year]");
  if (year) year.textContent = new Date().getFullYear();
})();
