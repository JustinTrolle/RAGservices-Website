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

  /* ---------- Before & After: photo groups that open and close ---------- */
  var groups = document.querySelectorAll(".job-group");

  if (groups.length) {
    var header = document.querySelector(".site-header");

    var setHeaderHeight = function () {
      document.documentElement.style.setProperty("--header-h", header.offsetHeight + "px");
    };

    // A link such as before-after.html#gutters opens that group
    var openFromAddress = function () {
      var group = document.getElementById(window.location.hash.slice(1));
      if (group && group.classList.contains("job-group")) {
        group.open = true;
        group.scrollIntoView();
      }
    };

    for (var g = 0; g < groups.length; g++) {
      var count = groups[g].querySelectorAll(".job").length;
      groups[g].querySelector(".job-count").textContent = count + (count === 1 ? " job" : " jobs");

      // Closing a long group from partway down returns to its button
      groups[g].addEventListener("toggle", function () {
        if (!this.open && this.getBoundingClientRect().top < header.offsetHeight) {
          this.scrollIntoView();
        }
      });
    }

    setHeaderHeight();
    window.addEventListener("resize", setHeaderHeight);
    window.addEventListener("hashchange", openFromAddress);
    openFromAddress();
  }

  /* ---------- Current year in the footer ---------- */
  var years = document.querySelectorAll(".js-year");
  for (var i = 0; i < years.length; i++) {
    years[i].textContent = new Date().getFullYear();
  }
})();
