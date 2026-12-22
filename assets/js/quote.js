/* ============================================================
   Rent a Grandson - quote form
   Sends the request to Supabase (shared with the RAG Business Hub):
     - photos  -> storage bucket "rag-photos", one folder per quote
     - request -> table "rag_jobs", one row, status "new"
   ============================================================ */

/* ------------------------------------------------------------
   SUPABASE CONNECTION

   This is the publishable (anon) key. It is meant to be visible
   in the page - that is how Supabase browser clients work. What
   keeps the data safe is the Row Level Security policy on the
   table, not this key being secret. The anon role should be
   allowed to INSERT into rag_jobs and nothing else.
   ------------------------------------------------------------ */
var SUPA_URL = "https://nyhyczqmmwrjuzbdeaqr.supabase.co";
var SUPA_KEY = "sb_publishable_VR88qFHyBvYF-ISr5k5Hqg_1nvdaJx4";

var PHOTO_BUCKET = "rag-photos";
var JOBS_TABLE   = "rag_jobs";

var MAX_PHOTOS = 10;
var MAX_MB     = 8;

(function () {
  "use strict";

  var form = document.getElementById("quoteForm");
  if (!form) return;

  var fileInput  = document.getElementById("fileInput");
  var dropZone   = document.getElementById("dropZone");
  var thumbs     = document.getElementById("thumbs");
  var statusBox  = document.getElementById("form-status");
  var submitBtn  = document.getElementById("submitBtn");
  var successPanel = document.getElementById("successPanel");

  var photos = []; // { file, fileName, mimeType, preview }

  /* ---------------- status messages ---------------- */

  function showStatus(kind, message) {
    statusBox.className = "form-status " + kind;
    statusBox.textContent = message;
    statusBox.hidden = false;
  }

  function hideStatus() {
    statusBox.hidden = true;
  }

  /* ---------------- photo picking ---------------- */

  dropZone.addEventListener("click", function () { fileInput.click(); });

  // Keyboard access - the drop zone is a button, so it should respond like one
  dropZone.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  // Drag and drop from the desktop
  ["dragenter", "dragover"].forEach(function (evt) {
    dropZone.addEventListener(evt, function (e) {
      e.preventDefault();
      dropZone.classList.add("dragover");
    });
  });
  ["dragleave", "drop"].forEach(function (evt) {
    dropZone.addEventListener(evt, function (e) {
      e.preventDefault();
      dropZone.classList.remove("dragover");
    });
  });
  dropZone.addEventListener("drop", function (e) {
    if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
  });

  fileInput.addEventListener("change", function (e) { handleFiles(e.target.files); });

  function handleFiles(fileList) {
    Array.prototype.forEach.call(fileList, function (file) {
      if (photos.length >= MAX_PHOTOS) return;
      if (!file.type || file.type.indexOf("image/") !== 0) return;

      if (file.size > MAX_MB * 1024 * 1024) {
        showStatus("error", file.name + " is too large. Photos need to be under " + MAX_MB + "MB.");
        return;
      }

      var reader = new FileReader();
      reader.onload = function (ev) {
        photos.push({
          file: file,
          fileName: file.name,
          mimeType: file.type,
          preview: ev.target.result
        });
        renderThumbs();
      };
      reader.readAsDataURL(file);
    });

    if (fileList.length && photos.length >= MAX_PHOTOS) {
      showStatus("error", "That is the limit - you can send up to " + MAX_PHOTOS + " photos.");
    }

    fileInput.value = "";
  }

  function renderThumbs() {
    thumbs.innerHTML = "";

    photos.forEach(function (p, i) {
      var wrap = document.createElement("div");
      wrap.className = "thumb";

      var img = document.createElement("img");
      img.src = p.preview;
      img.alt = "Photo " + (i + 1) + ": " + p.fileName;

      var remove = document.createElement("button");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove photo " + (i + 1));
      remove.textContent = "×";
      remove.onclick = function () {
        photos.splice(i, 1);
        renderThumbs();
      };

      wrap.appendChild(img);
      wrap.appendChild(remove);
      thumbs.appendChild(wrap);
    });
  }

  /* ---------------- validation ---------------- */

  function setError(field, message) {
    var wrap = field.closest(".field");
    var box = wrap ? wrap.querySelector(".field-error") : null;
    field.setAttribute("aria-invalid", message ? "true" : "false");
    if (box) {
      box.textContent = message || "";
      box.classList.toggle("show", !!message);
    }
  }

  Array.prototype.forEach.call(form.querySelectorAll("input, textarea, select"), function (el) {
    var clear = function () {
      if (el.getAttribute("aria-invalid") === "true") setError(el, "");
    };
    el.addEventListener("input", clear);
    el.addEventListener("change", clear);
  });

  function validate() {
    var firstBad = null;

    Array.prototype.forEach.call(form.querySelectorAll("[required]"), function (el) {
      if (!el.value.trim()) {
        setError(el, "We need this one to get you a quote.");
        if (!firstBad) firstBad = el;
      } else {
        setError(el, "");
      }
    });

    var email = form.elements.email;
    if (email && email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
      setError(email, "That email address does not look quite right.");
      if (!firstBad) firstBad = email;
    }

    if (firstBad) {
      firstBad.focus();
      firstBad.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    return true;
  }

  /* ---------------- sending ---------------- */

  function newQuoteId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "q-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
  }

  function cleanName(n) {
    return n.replace(/[^a-zA-Z0-9._-]/g, "_");
  }

  function uploadPhoto(quoteId, p, idx) {
    var path = quoteId + "/" + String(idx + 1).padStart(2, "0") + "-" + cleanName(p.fileName);

    return fetch(SUPA_URL + "/storage/v1/object/" + PHOTO_BUCKET + "/" + path, {
      method: "POST",
      headers: {
        "apikey": SUPA_KEY,
        "Authorization": "Bearer " + SUPA_KEY,
        "Content-Type": p.mimeType,
        "x-upsert": "true"
      },
      body: p.file
    }).then(function (res) {
      if (!res.ok) throw new Error("Photo upload failed: " + p.fileName);
      return SUPA_URL + "/storage/v1/object/public/" + PHOTO_BUCKET + "/" + path;
    });
  }

  function buildRow(quoteId, values, photoUrls) {
    return {
      id: quoteId,
      status: "new",
      client_name:       values.name || null,
      phone:             values.phone || null,
      email:             values.email || null,
      preferred_contact: values.preferredContact || null,
      best_time:         values.bestTime || null,
      street:            values.street || null,
      city:              values.city || null,
      state:             values.state || null,
      zip:               values.zip || null,
      service_type:      values.serviceType || null,
      yard_size:         values.yardSize || null,
      timeline:          values.timeline || null,
      yard_details:      values.yardDetails || null,
      job_description:   values.jobDescription || null,
      referral:          values.referral || null,
      prepared_by:       values.preparedBy || null,
      photo_urls:        photoUrls
    };
  }

  function saveRow(row) {
    return fetch(SUPA_URL + "/rest/v1/" + JOBS_TABLE, {
      method: "POST",
      headers: {
        "apikey": SUPA_KEY,
        "Authorization": "Bearer " + SUPA_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify(row)
    }).then(function (res) {
      if (!res.ok) throw new Error("Could not save request (" + res.status + ")");
    });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();

    // Real people leave the honeypot empty.
    if (form.elements.company && form.elements.company.value) return;

    hideStatus();
    if (!validate()) return;

    var values = {};
    new FormData(form).forEach(function (value, key) {
      values[key] = typeof value === "string" ? value.trim() : value;
    });

    var quoteId = newQuoteId();

    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";
    showStatus("success", "Sending your request…");

    // Upload photos one at a time so we can report progress, then save the row.
    var chain = Promise.resolve([]);

    photos.forEach(function (p, i) {
      chain = chain.then(function (urls) {
        showStatus("success", "Uploading photo " + (i + 1) + " of " + photos.length + "…");
        return uploadPhoto(quoteId, p, i).then(function (url) {
          return urls.concat(url);
        });
      });
    });

    chain
      .then(function (urls) {
        showStatus("success", "Almost done…");
        return saveRow(buildRow(quoteId, values, urls));
      })
      .then(function () {
        form.hidden = true;
        hideStatus();
        successPanel.hidden = false;
        successPanel.focus();
        successPanel.scrollIntoView({ behavior: "smooth", block: "center" });
      })
      .catch(function (err) {
        console.error(err);
        showStatus(
          "error",
          "Something went wrong sending your request. Please try again, or give us a call and we will take care of you."
        );
        submitBtn.disabled = false;
        submitBtn.textContent = "Send my free quote request";
      });
  });
})();
