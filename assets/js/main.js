/* ============================================================
   Rent a Grandson - shared site script
   Runs on every page. The quote form lives in quote.js.
   ============================================================ */

(function () {
  "use strict";

  /* ---------- Mobile navigation ---------- */
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    // Close the menu when a link is tapped
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });

    // Close on Escape
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("open")) {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
  }

  /* ---------- Before & After: show one type of work at a time ---------- */
  var filter = document.querySelector(".job-filter");

  if (filter) {
    var links = filter.querySelectorAll("a");
    var groups = document.querySelectorAll(".job-group");

    var showGroup = function (id) {
      var i;
      for (i = 0; i < groups.length; i++) {
        groups[i].hidden = id !== "all" && groups[i].id !== id;
      }
      for (i = 0; i < links.length; i++) {
        if (links[i].hash === "#" + id) {
          links[i].setAttribute("aria-current", "true");
        } else {
          links[i].removeAttribute("aria-current");
        }
      }
    };

    // A link such as before-after.html#gutters opens on that type of work
    var showFromAddress = function () {
      for (var i = 0; i < groups.length; i++) {
        if ("#" + groups[i].id === window.location.hash) {
          showGroup(groups[i].id);
          return;
        }
      }
      showGroup("all");
    };

    filter.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        e.preventDefault();
        showGroup(e.target.hash.slice(1));
        window.history.replaceState(null, "", e.target.hash);
      }
    });

    window.addEventListener("hashchange", showFromAddress);
    showFromAddress();
  }

  /* ---------- Current year in the footer ---------- */
  var years = document.querySelectorAll(".js-year");
  for (var i = 0; i < years.length; i++) {
    years[i].textContent = new Date().getFullYear();
  }
})();
