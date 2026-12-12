/*
 * Share panel: load a Hired Hand animal when the ranch allows it, and
 * always offer a photo upload plus editable pedigree when it does not.
 */
(function () {
  var prediction = null;
  var photoImage = null;
  var photoUrl = "";
  var photoGeneration = 0;
  var renderToken = 0;
  var renderTimer = 0;
  var logoImage = new Image();
  logoImage.alt = "";
  logoImage.src = "logo-cream.png";

  var modal = document.getElementById("shareModal");
  var statusEl = document.getElementById("shareStatus");
  var nameInput = document.getElementById("shareName");
  var urlInput = document.getElementById("shareUrl");
  var pasteEl = document.getElementById("sharePaste");
  var measBox = document.getElementById("shareMeasurements");
  var canvas = document.getElementById("shareCanvas");
  var thumb = document.getElementById("sharePhotoThumb");
  var hint = document.getElementById("sharePhotoHint");
  var removeBtn = document.getElementById("sharePhotoRemove");
  var fallback = document.getElementById("shareFallback");
  var nativeBtn = document.getElementById("shareNative");
  var pedFields = {
    sire: document.getElementById("pedSire"),
    dam: document.getElementById("pedDam"),
    pgs: document.getElementById("pedPgs"),
    pgd: document.getElementById("pedPgd"),
    mgs: document.getElementById("pedMgs"),
    mgd: document.getElementById("pedMgd")
  };

  function setStatus(message) {
    statusEl.textContent = message || "";
  }

  function entryText(entry) {
    if (!entry || !entry.name) return "";
    if (entry.horn) return entry.name + "  " + entry.horn + "″";
    return entry.name;
  }

  function measurementLines(rows) {
    var list = (rows || []).filter(function (row) { return /tip to tip/i.test(row.type); });
    if (!list.length) list = rows || [];
    return list.slice(0, 4).map(function (row) {
      var inches = window.HiredHand.formatInches(row.value);
      var kind = /tip to tip/i.test(row.type) ? "TTT" : row.type;
      return inches + "\" " + kind + (row.date ? " · " + row.date : "");
    }).join("\n");
  }

  function clearPhoto() {
    photoGeneration += 1;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = "";
    photoImage = null;
    thumb.hidden = true;
    thumb.removeAttribute("src");
    hint.hidden = false;
    removeBtn.hidden = true;
  }

  function setPhotoBlob(blob) {
    var generation = ++photoGeneration;
    return new Promise(function (resolve, reject) {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      var nextUrl = URL.createObjectURL(blob);
      photoUrl = nextUrl;
      var img = new Image();
      img.onload = function () {
        if (generation !== photoGeneration) {
          URL.revokeObjectURL(nextUrl);
          resolve();
          return;
        }
        photoImage = img;
        thumb.src = nextUrl;
        thumb.hidden = false;
        hint.hidden = true;
        removeBtn.hidden = false;
        render();
        resolve();
      };
      img.onerror = function () {
        if (generation === photoGeneration) URL.revokeObjectURL(nextUrl);
        reject(new Error("That file could not be read as an image."));
      };
      img.src = nextUrl;
    });
  }

  function buildModel() {
    if (!prediction) return null;
    return {
      sexLabel: prediction.sexLabel,
      ageLabel: prediction.ageLabel,
      ageMonths: prediction.ageMonths,
      ttt: prediction.ttt,
      tttLabel: prediction.tttLabel,
      mature: prediction.mature,
      matureLabel: prediction.matureLabel,
      pctLabel: prediction.pctLabel,
      multiplierLabel: prediction.multiplierLabel,
      leftLabel: prediction.leftLabel,
      dobLabel: prediction.dobLabel,
      curve: prediction.curve,
      milestones: prediction.milestones,
      versionLabel: prediction.versionLabel,
      disclaimer: prediction.disclaimer,
      animalName: nameInput.value.trim(),
      pedigree: {
        sire: pedFields.sire.value.trim(),
        dam: pedFields.dam.value.trim(),
        pgs: pedFields.pgs.value.trim(),
        pgd: pedFields.pgd.value.trim(),
        mgs: pedFields.mgs.value.trim(),
        mgd: pedFields.mgd.value.trim()
      },
      recorded: measBox.value.split(/\n/).map(function (line) { return line.trim(); }).filter(Boolean).slice(0, 4),
      logo: logoImage.complete && logoImage.naturalWidth ? logoImage : null,
      photo: photoImage
    };
  }

  function render() {
    if (!prediction || modal.hidden) return Promise.resolve();
    var token = ++renderToken;
    var model = buildModel();
    return window.ShareCard.render(canvas, model).then(function () {
      if (token !== renderToken) return;
    }).catch(function (err) {
      if (token === renderToken) setStatus(err.message || "The card could not be drawn.");
    });
  }

  function scheduleRender() {
    window.clearTimeout(renderTimer);
    renderTimer = window.setTimeout(render, 40);
  }

  function applyAnimal(animal) {
    if (animal.name) nameInput.value = animal.name;
    Object.keys(pedFields).forEach(function (key) {
      var text = entryText(animal.pedigree && animal.pedigree[key]);
      if (text) pedFields[key].value = text;
    });
    if (animal.measurements && animal.measurements.length) {
      measBox.value = measurementLines(animal.measurements);
    }
    scheduleRender();
  }

  function fileBase() {
    var raw = (nameInput.value || (prediction && prediction.sexLabel) || "projection").toLowerCase();
    var slug = raw.normalize ? raw.normalize("NFKD") : raw;
    slug = slug.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 42);
    return "blue-duck-horn-" + (slug || "projection");
  }

  function shareSentence() {
    var who = nameInput.value.trim();
    var mature = prediction ? prediction.matureLabel : "";
    if (who) return who + " — projected mature tip-to-tip " + mature + " in.";
    return "Projected mature tip-to-tip " + mature + " in.";
  }

  function nativeShareAvailable() {
    if (!navigator.share || !navigator.canShare) return false;
    var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    var mobileUa = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (!coarse && !mobileUa) return false;
    try {
      return navigator.canShare({ files: [new File(["x"], "probe.png", { type: "image/png" })] });
    } catch (err) {
      return false;
    }
  }

  function openModal() {
    if (!prediction) return;
    modal.hidden = false;
    document.body.classList.add("share-open");
    nativeBtn.hidden = !nativeShareAvailable();
    render();
    window.setTimeout(function () { urlInput.focus({ preventScroll: true }); }, 0);
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("share-open");
  }

  async function exportPng() {
    await render();
    var blob = await window.ShareCard.toPngBlob(canvas);
    window.ShareCard.downloadBlob(blob, fileBase() + ".png");
  }

  async function exportPdf() {
    await render();
    var blob = await window.ShareCard.toPdfBlob(canvas);
    window.ShareCard.downloadBlob(blob, fileBase() + ".pdf");
  }

  async function nativeShare() {
    await render();
    var blob = await window.ShareCard.toPngBlob(canvas);
    var file = new File([blob], fileBase() + ".png", { type: "image/png" });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) {
      window.ShareCard.downloadBlob(blob, file.name);
      return;
    }
    try {
      await navigator.share({ files: [file], title: shareSentence(), text: shareSentence() });
    } catch (err) {
      if (err && err.name === "AbortError") return;
      setStatus(err.message || "Sharing was not available, so the image was not sent.");
    }
  }

  async function tryFetchPhoto(url) {
    var seen = photoGeneration;
    try {
      var response = await fetch(url, { mode: "cors", credentials: "omit" });
      if (!response.ok) throw new Error("photo");
      var blob = await response.blob();
      if (!blob.size || (blob.type && blob.type.indexOf("image/") !== 0)) throw new Error("photo");
      if (seen !== photoGeneration) return;
      await setPhotoBlob(blob);
      setStatus("Photo added from the animal page.");
    } catch (err) {
      if (photoImage || seen !== photoGeneration) return;
      setStatus("Pedigree is filled in. The photo could not be read from that site — drop one in below.");
      fallback.classList.add("attention");
    }
  }

  async function loadUrl() {
    var url = urlInput.value.trim();
    var button = document.getElementById("shareLoad");
    button.disabled = true;
    setStatus("Loading the animal page…");
    try {
      var animal = await window.HiredHand.loadHiredHandAnimal(url);
      clearPhoto();
      applyAnimal(animal);
      if (animal.photoBlob) {
        try {
          await setPhotoBlob(animal.photoBlob);
        } catch (err) {
          animal.photoBlocked = true;
        }
      }
      var message = "Loaded " + (animal.name || "the animal") + ".";
      if (!animal.photoBlob || animal.photoBlocked) {
        message += " The photo could not be read from that site — add one below.";
        fallback.classList.add("attention");
      } else {
        fallback.classList.remove("attention");
      }
      setStatus(message);
    } catch (err) {
      if (err && err.code === "bad-url") {
        setStatus(err.message);
      } else {
        fallback.classList.add("attention");
        setStatus((err && err.message ? err.message : "The animal page could not be read.") + " Add a photo and pedigree below, or paste the copied page.");
        fallback.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    } finally {
      button.disabled = false;
    }
  }

  function fillFromPaste(source) {
    var text = String(source || pasteEl.value || "");
    if (window.HiredHand.isHiredHandAnimalUrl(text.trim())) {
      urlInput.value = text.trim();
      loadUrl();
      return;
    }
    var animal = window.HiredHand.parseHiredHand(text);
    var useful = animal.name || animal.pedigree.sire.name || animal.pedigree.dam.name ||
      animal.pedigree.pgs.name || animal.measurements.length;
    if (!useful) {
      setStatus("Nothing recognizable was in that paste. Type the sire, dam, and grandparents below.");
      fallback.classList.add("attention");
      return;
    }
    applyAnimal(animal);
    fallback.classList.remove("attention");
    if (/PageHeadingTitle|ctrlPedigree|og:title|AnimalDetail/i.test(pasteEl.value)) {
      pasteEl.value = animal.name ? "Pasted " + animal.name : "Pasted Hired Hand page";
    }
    setStatus("Filled in from the pasted page. Check the names, and add a photo if you want one on the card.");
    if (animal.photoUrl && !photoImage) tryFetchPhoto(animal.photoUrl);
  }

  document.getElementById("shareBtn").addEventListener("click", openModal);
  document.getElementById("shareClose").addEventListener("click", closeModal);
  modal.addEventListener("click", function (event) {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });

  document.getElementById("shareLoad").addEventListener("click", loadUrl);
  urlInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      loadUrl();
    }
  });
  document.getElementById("shareFillPaste").addEventListener("click", function () {
    fillFromPaste(pasteEl.value);
  });
  pasteEl.addEventListener("paste", function (event) {
    var data = event.clipboardData;
    if (!data) return;
    var html = data.getData("text/html") || "";
    var text = data.getData("text/plain") || "";
    var useHtml = /PageHeadingTitle|ctrlPedigree|og:title|AnimalDetail/i.test(html);
    if (!useHtml && !text) return;
    event.preventDefault();
    if (text) pasteEl.value = text;
    fillFromPaste(useHtml ? html : text);
  });

  var photoInput = document.getElementById("sharePhoto");
  photoInput.addEventListener("change", function () {
    var file = photoInput.files && photoInput.files[0];
    if (!file) return;
    setPhotoBlob(file).then(function () {
      fallback.classList.remove("attention");
      setStatus("Photo added.");
    }).catch(function (err) { setStatus(err.message); });
  });
  removeBtn.addEventListener("click", function () {
    photoInput.value = "";
    clearPhoto();
    render();
  });

  var drop = document.getElementById("shareDrop");
  ["dragenter", "dragover"].forEach(function (type) {
    drop.addEventListener(type, function (event) {
      event.preventDefault();
      drop.classList.add("drag");
    });
  });
  ["dragleave", "drop"].forEach(function (type) {
    drop.addEventListener(type, function (event) {
      event.preventDefault();
      drop.classList.remove("drag");
    });
  });
  drop.addEventListener("drop", function (event) {
    var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (!file) return;
    setPhotoBlob(file).then(function () {
      fallback.classList.remove("attention");
      setStatus("Photo added.");
    }).catch(function (err) { setStatus(err.message); });
  });

  [nameInput, measBox, pasteEl].concat(Object.keys(pedFields).map(function (key) { return pedFields[key]; })).forEach(function (field) {
    field.addEventListener("input", scheduleRender);
  });

  document.getElementById("sharePng").addEventListener("click", function () {
    exportPng().catch(function (err) { setStatus(err.message); });
  });
  document.getElementById("sharePdf").addEventListener("click", function () {
    exportPdf().catch(function (err) { setStatus(err.message); });
  });
  nativeBtn.addEventListener("click", function () {
    nativeShare().catch(function (err) { setStatus(err.message); });
  });

  logoImage.onload = function () {
    if (!modal.hidden) render();
  };

  window.ShareUI = {
    onPredicted: function (next) {
      prediction = next;
      if (!modal.hidden) render();
    }
  };
})();
