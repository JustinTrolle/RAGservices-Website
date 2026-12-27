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
var SUPA_URL = "https://vzwpdsnxstazpfukdbak.supabase.co";
var SUPA_KEY = "sb_publishable_boHol6--f9_CgCSq1jyaSg_OuI42zyv";

var PHOTO_BUCKET = "rag-photos";
var JOBS_TABLE   = "rag_jobs";

var MAX_PHOTOS = 10;
var MAX_MB     = 8;
var MAX_EDGE   = 1600;  // longest side of a photo after shrinking, in pixels
var PHOTO_TIMEOUT_MS = 45000;

(function () {
  "use strict";

  var form = document.getElementById("quoteForm");
  if (!form) return;

  var fileInput  = document.getElementById("fileInput");
  var dropZone   = document.getElementById("dropZone");
  var thumbs     = document.getElementById("thumbs");
  var statusBox  = document.getElementById("form-status");
  var photoErrorBox = document.getElementById("photo-error");
  var submitBtn  = document.getElementById("submitBtn");
  var successPanel = document.getElementById("successPanel");

  var photos = []; // { file, fileName, mimeType, preview }

  var phone = form.elements.phone;
  var email = form.elements.email;
  var params = new URLSearchParams(window.location.search);
  var teamMode = params.has("team");

  /* ---------------- text, call or email ---------------- */

  // One contact detail is enough. Ask only for the one that matches the choice.
  function contactByEmail() {
    return form.elements.preferredContact.value === "Email";
  }

  function syncContact() {
    var byEmail = contactByEmail();
    email.required = byEmail;
    phone.required = !byEmail;
    document.getElementById("emailField").hidden = !byEmail && !teamMode;
    document.getElementById("phoneField").hidden = byEmail && !teamMode;
    setError(email, "");
    setError(phone, "");
  }

  Array.prototype.forEach.call(form.elements.preferredContact, function (el) {
    el.addEventListener("change", syncContact);
  });

  /* ---------------- "Other" service ---------------- */

  var other = form.elements.otherService;

  function syncOther() {
    var picked = form.elements.serviceType.value === "Other";
    other.required = picked;
    document.getElementById("otherField").hidden = !picked;
    if (!picked) setError(other, "");
  }

  Array.prototype.forEach.call(form.elements.serviceType, function (el) {
    el.addEventListener("change", function () {
      syncOther();
      if (!other.closest("[hidden]")) other.focus();
    });
  });

  /* ---------------- arriving from a service page ---------------- */

  // quote.html?service=gutters picks that service for the customer
  var SERVICE_LINKS = {
    "mowing":   "Mowing",
    "cleanup":  "Yard cleanup / leaf removal",
    "beds":     "Mulching / planting",
    "gutters":  "Gutter cleaning",
    "junk":     "Hauling / junk removal",
    "odd-jobs": "Light repairs / odd jobs"
  };
  if (SERVICE_LINKS[params.get("service")]) {
    form.elements.serviceType.value = SERVICE_LINKS[params.get("service")];
  }

  /* ---------------- full form for the team: quote.html?team ---------------- */

  if (teamMode) {
    form.querySelector(".team-only").hidden = false;
    var more = document.getElementById("moreDetails");
    more.open = true;
    more.querySelector("summary .optional").hidden = true;
    document.getElementById("teamLink").hidden = true;
    ["city", "timeline"].forEach(function (name) {
      form.elements[name].required = true;
    });
  }

  /* ---------------- city from ZIP ---------------- */

  // Post office city for the ZIPs around us, so customers need not type it.
  // An unknown ZIP leaves the city blank.
  var ZIP_CITY = {
    "80106": "Elbert", "80132": "Monument", "80133": "Palmer Lake", "80808": "Calhan",
    "80809": "Cascade", "80817": "Fountain", "80819": "Green Mountain Falls",
    "80829": "Manitou Springs", "80831": "Peyton", "80840": "USAF Academy",
    "80863": "Woodland Park", "80864": "Yoder"
  };
  function cityFromZip(zip) {
    var z = (zip || "").slice(0, 5);
    if (ZIP_CITY[z]) return ZIP_CITY[z];
    return /^809[0-5]\d$/.test(z) ? "Colorado Springs" : null;
  }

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

  function photoError(message) {
    photoErrorBox.textContent = message;
    photoErrorBox.classList.toggle("show", !!message);
  }

  // Shrink phone photos before sending: quicker on a weak signal, and it drops the
  // location data phones store inside the picture. Falls back to the original file
  // when the browser cannot read the format.
  function shrink(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      var done = function (blob) {
        URL.revokeObjectURL(url);
        resolve(blob || file);
      };
      img.onerror = function () { done(null); };
      img.onload = function () {
        try {
          var scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
          var canvas = document.createElement("canvas");
          canvas.width  = Math.round(img.naturalWidth * scale);
          canvas.height = Math.round(img.naturalHeight * scale);
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(done, "image/jpeg", 0.85);
        } catch (err) {
          done(null);
        }
      };
      img.src = url;
    });
  }

  // Photos still being shrunk; sending waits for them
  var preparing = Promise.resolve();

  function handleFiles(fileList) {
    var files = Array.prototype.filter.call(fileList, function (file) {
      return file.type && file.type.indexOf("image/") === 0;
    });
    fileInput.value = "";
    photoError("");

    files.forEach(function (file) {
      preparing = preparing.then(function () {
        if (photos.length >= MAX_PHOTOS) {
          photoError("That is the limit. You can send up to " + MAX_PHOTOS + " photos.");
          return;
        }
        return shrink(file).then(function (blob) {
          if (blob.size > MAX_MB * 1024 * 1024) {
            photoError(file.name + " is too large. Photos need to be under " + MAX_MB + "MB.");
            return;
          }
          photos.push({
            file: blob,
            fileName: blob === file ? file.name : file.name.replace(/\.[^.]*$/, "") + ".jpg",
            mimeType: blob.type,
            preview: URL.createObjectURL(blob)
          });
          renderThumbs();
        });
      });
    });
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

  var MESSAGES = {
    serviceType:    "Pick the closest one. We can sort out the rest later.",
    jobDescription: "Tell us a little about the job so we can price it.",
    otherService:   "Tell us what you need done.",
    street:         "We need the street so we can price the job.",
    zip:            "We need the ZIP code to know where the job is.",
    name:           "Who should we ask for?",
    phone:          "We need a number to reach you, or pick Email above.",
    email:          "We need an email address, or pick Text or Call above."
  };

  // What is wrong with this field, or "" if it is fine
  function problem(el) {
    var value = el.type === "radio" ? form.elements[el.name].value : el.value.trim();
    if (!value) return el.required ? MESSAGES[el.name] || "Please fill this one in." : "";
    if (el === email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      return "That email address does not look quite right.";
    }
    if (el === phone && value.replace(/\D/g, "").length < 10) {
      return "That number looks short. Please include the area code.";
    }
    if (el === form.elements.zip && !/^\d{5}(-\d{4})?$/.test(value)) {
      return "A ZIP code is 5 digits.";
    }
    return "";
  }

  Array.prototype.forEach.call(form.querySelectorAll("input, textarea, select"), function (el) {
    if (el === fileInput) return;
    var clear = function () {
      // For a group of choices the error sits on the first one
      var holder = el.type === "radio" ? form.elements[el.name][0] : el;
      if (holder.getAttribute("aria-invalid") === "true") setError(holder, "");
    };
    el.addEventListener("input", clear);
    el.addEventListener("change", clear);
  });

  // Point out a mistyped answer on leaving the field, but never nag about an empty one
  [phone, email, form.elements.zip].forEach(function (el) {
    el.addEventListener("blur", function () {
      if (el.value.trim()) setError(el, problem(el));
    });
  });

  form.elements.zip.addEventListener("change", function () {
    var city = form.elements.city;
    if (!city.value.trim()) city.value = cityFromZip(form.elements.zip.value.trim()) || "";
  });

  syncContact();
  syncOther();

  function validate() {
    var firstBad = null;

    Array.prototype.forEach.call(form.querySelectorAll("[required], #email, #phone"), function (el) {
      // The contact detail the customer did not choose is hidden and not sent
      if (el.closest("[hidden]")) return;
      var message = problem(el);
      setError(el, message);
      if (message && !firstBad) firstBad = el;
    });

    if (firstBad) {
      var details = firstBad.closest("details");
      if (details) details.open = true;
      firstBad.focus({ preventScroll: true });
      firstBad.closest(".field").scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    return true;
  }

  /* ---------------- sending ---------------- */

  function newQuoteId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    // Older browsers. The database only accepts ids in this format.
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, function (c) {
      return (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16);
    });
  }

  function cleanName(n) {
    return n.replace(/[^a-zA-Z0-9._-]/g, "_");
  }

  function uploadPhoto(quoteId, p, idx) {
    var path = quoteId + "/" + String(idx + 1).padStart(2, "0") + "-" + cleanName(p.fileName);

    var abort = new AbortController();
    var timer = setTimeout(function () { abort.abort(); }, PHOTO_TIMEOUT_MS);

    return fetch(SUPA_URL + "/storage/v1/object/" + PHOTO_BUCKET + "/" + path, {
      method: "POST",
      signal: abort.signal,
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
    }).finally(function () { clearTimeout(timer); });
  }

  function buildRow(quoteId, values, photoUrls) {
    return {
      id: quoteId,
      status: "new",
      client_name:       values.name || null,
      phone:             (teamMode || !contactByEmail()) && values.phone || null,
      email:             (teamMode || contactByEmail()) && values.email || null,
      preferred_contact: values.preferredContact || null,
      best_time:         values.bestTime || null,
      street:            values.street || null,
      city:              values.city || cityFromZip(values.zip),
      state:             /^8[01]/.test(values.zip) ? "CO" : null,
      zip:               values.zip || null,
      service_type:      (values.serviceType === "Other" ? values.otherService : values.serviceType) || null,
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
    if (form.elements.hpCheck.value) return;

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
    // A photo that will not upload must not cost us the request, so carry on without it.
    var missedPhotos = false;

    preparing
      .then(function () {
        return photos.reduce(function (chain, p, i) {
          return chain.then(function (urls) {
            showStatus("success", "Sending photo " + (i + 1) + " of " + photos.length + "…");
            return uploadPhoto(quoteId, p, i).then(function (url) {
              return urls.concat(url);
            }, function (err) {
              console.error(err);
              missedPhotos = true;
              return urls;
            });
          });
        }, Promise.resolve([]));
      })
      .then(function (urls) {
        showStatus("success", "Almost done…");
        return saveRow(buildRow(quoteId, values, urls));
      })
      .then(function () {
        form.hidden = true;
        document.getElementById("teamLink").hidden = true;
        document.getElementById("photoNote").hidden = !missedPhotos;
        hideStatus();
        successPanel.hidden = false;
        successPanel.focus();
        successPanel.scrollIntoView({ behavior: "smooth", block: "center" });
      })
      .catch(function (err) {
        console.error(err);
        showStatus(
          "error",
          "Something went wrong sending your request. Please try again, or call or text us at (719) 367-6637 and we will take care of you."
        );
        submitBtn.disabled = false;
        submitBtn.textContent = "Get my free quote";
      });
  });
})();
