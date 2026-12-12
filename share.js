/* Share card: prediction, Hired Hand photo and pedigree, Blue Duck branding. */
(function () {
  var parse = window.HiredHandParse;
  var FARM_URL = "https://www.blueduckfarmtx.com";
  var SCALE = 2;
  var CARD_W = 1200;
  var PROXY_KEY = "bdf-hiredhand-proxy";
  var C = {
    navy: "#0e1f38",
    navyDeep: "#0b182c",
    spot: "#122743",
    gold: "#c89b3c",
    goldSoft: "#e6cf94",
    cream: "#faf5e8",
    creamDim: "rgba(250,245,232,0.72)",
    ink: "#0e1f38",
    muted: "#6b6a66",
  };
  var LISTINGS = [
    ["Cows", "cow"],
    ["Heifers", "heifer"],
    ["bulls", "bull"],
    ["Herd-Sires", "herd-sire"],
    ["Prospects", "prospect"],
    ["calves", "calf"],
    ["forsale", "forsale"],
  ];
  var GROUP_LABEL = {
    cow: "Cow",
    heifer: "Heifer",
    bull: "Bull",
    "herd-sire": "Herd sire",
    prospect: "Prospect",
    calf: "Calf",
    forsale: "For sale",
  };

  var catalog = { animals: [] };
  var catalogReady = null;
  var proxyFromFile = "";
  var currentParsed = null;
  var filled = {};
  var subjectPhoto = null;
  var uploadedUrl = "";
  var spotlightPick = null;
  var spotlightImage = null;
  var logoImage = null;
  var qrImage = null;
  var lastLinks = [];
  var drawToken = 0;
  var imageCache = new Map();

  function $(id) {
    return document.getElementById(id);
  }

  function value(id) {
    var el = $(id);
    return el ? el.value.trim() : "";
  }

  function setStatus(message) {
    var el = $("shareStatus");
    if (el) el.textContent = message || "";
  }

  function proxyBase() {
    var field = $("proxyEndpoint");
    return (field && field.value ? field.value : proxyFromFile || "").trim().replace(/\/$/, "");
  }

  function proxied(target) {
    return proxyBase() + "/?url=" + encodeURIComponent(target);
  }

  function isBlueDuckSite(site) {
    try {
      return new URL(site).hostname.replace(/^www\./, "") === "blueduckfarmtx.com";
    } catch (err) {
      return !site;
    }
  }

  function prettyDate(iso) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!match) return iso || "";
    return Number(match[2]) + "/" + Number(match[3]) + "/" + match[1];
  }

  function inches(value) {
    var number = Number(value);
    if (!isFinite(number)) return "";
    return number.toFixed(1).replace(/\.0$/, "");
  }

  function groupLabel(groups) {
    var order = ["cow", "heifer", "bull", "herd-sire", "prospect", "calf", "forsale"];
    var found = order.filter(function (group) {
      return (groups || []).indexOf(group) !== -1;
    })[0];
    return found ? GROUP_LABEL[found] : "";
  }

  function loadCatalog() {
    if (!catalogReady) {
      catalogReady = fetch("herd/catalog.json")
        .then(function (res) {
          if (!res.ok) throw new Error("status " + res.status);
          return res.json();
        })
        .then(function (data) {
          catalog = data || { animals: [] };
          return catalog;
        });
    }
    return catalogReady;
  }

  function loadProxyConfig() {
    var saved = "";
    try {
      saved = localStorage.getItem(PROXY_KEY) || "";
    } catch (err) {
      saved = "";
    }
    return fetch("hiredhand-proxy.json")
      .then(function (res) {
        return res.ok ? res.json() : {};
      })
      .catch(function () {
        return {};
      })
      .then(function (data) {
        proxyFromFile = (data.endpoint || "").trim();
        var field = $("proxyEndpoint");
        if (field && !field.value) field.value = saved || proxyFromFile;
      });
  }

  function loadImage(src, cors) {
    var key = (cors ? "c:" : "s:") + src;
    if (imageCache.has(key)) return imageCache.get(key);
    var pending = new Promise(function (resolve, reject) {
      var img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        reject(new Error("Could not load image"));
      };
      img.src = src;
    });
    imageCache.set(key, pending);
    pending.catch(function () {
      imageCache.delete(key);
    });
    return pending;
  }

  function assertClean(img) {
    var canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 8;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 8, 8);
    ctx.getImageData(0, 0, 1, 1);
  }

  function fetchText(target) {
    if (proxyBase()) {
      return fetch(proxied(target), { mode: "cors" }).then(function (res) {
        var type = res.headers.get("content-type") || "";
        if (!res.ok) {
          if (type.indexOf("json") !== -1) {
            return res.json().then(function (body) {
              throw new Error((body && body.error) || "Proxy returned " + res.status);
            });
          }
          throw new Error("Proxy returned " + res.status);
        }
        return res.text();
      });
    }
    return fetch(target, { mode: "cors" })
      .then(function (res) {
        if (!res.ok) throw new Error("Hired Hand returned " + res.status);
        return res.text();
      })
      .catch(function () {
        var error = new Error(
          "This browser can't read Hired Hand from here. The ranch site does not send Access-Control-Allow-Origin, so a direct fetch can't supply a photo the card is allowed to export. Paste the page, upload a photo, or save the Cloudflare Worker proxy URL."
        );
        error.cors = true;
        throw error;
      });
  }

  function findBundled(animalId) {
    if (!animalId) return null;
    var key = String(animalId).toLowerCase();
    var animals = catalog.animals || [];
    for (var i = 0; i < animals.length; i += 1) {
      if (String(animals[i].animalId).toLowerCase() === key) return animals[i];
    }
    return null;
  }

  function animalFromBundled(row) {
    return {
      name: row.name || "",
      animalId: row.animalId || "",
      url: row.url || "",
      photoUrl: row.photoUrl || "",
      photo: row.photo || "",
      sexLabel: row.sexLabel || "",
      predictorSex: row.predictorSex || "",
      dob: row.dob || "",
      dobDisplay: row.dobDisplay || "",
      sire: row.sire || "",
      dam: row.dam || "",
      pgs: row.pgs || "",
      pgd: row.pgd || "",
      mgs: row.mgs || "",
      mgd: row.mgd || "",
      pgsSire: row.pgsSire || "",
      pgsDam: row.pgsDam || "",
      pgdSire: row.pgdSire || "",
      pgdDam: row.pgdDam || "",
      mgsSire: row.mgsSire || "",
      mgsDam: row.mgsDam || "",
      mgdSire: row.mgdSire || "",
      mgdDam: row.mgdDam || "",
      horns: row.horns || {},
      measurements: row.measurements || [],
      latestTtt: row.latestTtt || null,
    };
  }

  function emptyAnimal() {
    return animalFromBundled({});
  }

  function setPedigreeFields(animal) {
    $("cardName").value = animal.name || "";
    $("pedSire").value = animal.sire || "";
    $("pedDam").value = animal.dam || "";
    $("pedPgs").value = animal.pgs || "";
    $("pedPgd").value = animal.pgd || "";
    $("pedMgs").value = animal.mgs || "";
    $("pedMgd").value = animal.mgd || "";
    filled = {
      sire: animal.sire || "",
      dam: animal.dam || "",
      pgs: animal.pgs || "",
      pgd: animal.pgd || "",
      mgs: animal.mgs || "",
      mgd: animal.mgd || "",
    };
  }

  function pedigreeDirty() {
    return ["sire", "dam", "pgs", "pgd", "mgs", "mgd"].some(function (key) {
      return value("ped" + key.charAt(0).toUpperCase() + key.slice(1)) !== (filled[key] || "");
    });
  }

  function viewAnimal() {
    var parsed = currentParsed || emptyAnimal();
    var dirty = pedigreeDirty();
    return {
      name: value("cardName") || parsed.name || "",
      sexLabel: parsed.sexLabel || "",
      dobDisplay: parsed.dobDisplay || "",
      sire: value("pedSire"),
      dam: value("pedDam"),
      pgs: value("pedPgs"),
      pgd: value("pedPgd"),
      mgs: value("pedMgs"),
      mgd: value("pedMgd"),
      pgsSire: dirty ? "" : parsed.pgsSire || "",
      pgsDam: dirty ? "" : parsed.pgsDam || "",
      pgdSire: dirty ? "" : parsed.pgdSire || "",
      pgdDam: dirty ? "" : parsed.pgdDam || "",
      mgsSire: dirty ? "" : parsed.mgsSire || "",
      mgsDam: dirty ? "" : parsed.mgsDam || "",
      mgdSire: dirty ? "" : parsed.mgdSire || "",
      mgdDam: dirty ? "" : parsed.mgdDam || "",
      horns: dirty ? {} : parsed.horns || {},
      measurements: parsed.measurements || [],
      showGreats: !dirty,
    };
  }

  function hasPedigree(animal) {
    return ["sire", "dam", "pgs", "pgd", "mgs", "mgd"].some(function (key) {
      return animal[key];
    });
  }

  function refreshApplyButton() {
    var button = $("applyHerd");
    var parsed = currentParsed;
    var ready = parsed && (parsed.dob || (parsed.latestTtt && parsed.latestTtt.date));
    button.hidden = !ready;
  }

  function clearUpload() {
    subjectPhoto = null;
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    uploadedUrl = "";
    var input = $("photoFile");
    if (input) input.value = "";
  }

  function resolvePhoto(animal) {
    var local = animal.photo && !/^https?:/i.test(animal.photo) ? loadImage(animal.photo, false) : Promise.reject();
    if (proxyBase() && animal.photoUrl) {
      return loadImage(proxied(animal.photoUrl), true)
        .then(function (img) {
          assertClean(img);
          return img;
        })
        .catch(function () {
          return local.catch(function () {
            return null;
          });
        });
    }
    return local.catch(function () {
      return null;
    });
  }

  function applyAnimal(animal, message) {
    currentParsed = animal;
    clearUpload();
    setPedigreeFields(animal);
    if (animal.url) $("animalUrl").value = animal.url;
    refreshApplyButton();
    setStatus(message || "");
    return resolvePhoto(animal).then(function (img) {
      subjectPhoto = img;
      if (!img && animal.photoUrl) {
        setStatus(
          (message ? message + " " : "") +
            "The photo is on Hired Hand, but this page can't export it until you upload it or set the proxy."
        );
      }
      return redraw();
    });
  }

  function renderResults(animals) {
    var box = $("searchResults");
    box.replaceChildren();
    if (!animals.length) return;
    animals.slice(0, 12).forEach(function (animal) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "share-result";
      var strong = document.createElement("strong");
      strong.textContent = animal.name;
      var span = document.createElement("span");
      var bits = [];
      var label = groupLabel(animal.groups);
      if (label) bits.push(label);
      if (animal.dobDisplay) bits.push("DOB " + animal.dobDisplay);
      span.textContent = bits.join(" · ");
      button.append(strong, span);
      button.addEventListener("click", function () {
        selectAnimal(animal);
      });
      box.appendChild(button);
    });
  }

  function savedMatches(query, site) {
    if (site && !isBlueDuckSite(site)) return [];
    return (catalog.animals || []).filter(function (animal) {
      return parse.matchesQuery(animal.name, query);
    });
  }

  function searchLive(site, query) {
    var origin;
    try {
      origin = new URL(site).origin;
    } catch (err) {
      return Promise.reject(new Error("Enter a ranch site, such as https://www.blueduckfarmtx.com"));
    }
    var jobs = [["sitemap.xml", ""]].concat(LISTINGS).map(function (entry) {
      var path = entry[0];
      var group = entry[1];
      var url = origin + "/" + path;
      return fetchText(url)
        .then(function (text) {
          if (!group) return parse.parseSitemapXml(text, origin);
          var animals = parse.parseListingHtml(text, url);
          animals.forEach(function (animal) {
            animal.groups = [group];
          });
          return animals;
        })
        .catch(function () {
          return [];
        });
    });
    return Promise.all(jobs).then(function (lists) {
      return parse.mergeAnimals(lists).filter(function (animal) {
        return parse.matchesQuery(animal.name, query);
      });
    });
  }

  function selectAnimal(hit) {
    setStatus("Loading " + hit.name + "…");
    var bundled = findBundled(hit.animalId);
    return fetchText(hit.url)
      .then(function (html) {
        var animal = parse.parseHiredHandHtml(html, hit.url);
        if (bundled && bundled.photo) animal.photo = bundled.photo;
        if (!animal.name) animal.name = hit.name;
        return applyAnimal(animal, "Loaded the live Hired Hand page.");
      })
      .catch(function (err) {
        if (bundled) {
          return applyAnimal(
            animalFromBundled(bundled),
            "Showing the saved Blue Duck record for " +
              bundled.name +
              ". A live fetch needs the proxy — GitHub Pages can't read Hired Hand directly."
          );
        }
        $("cardName").value = hit.name || "";
        setStatus(err.message);
        refreshApplyButton();
        return redraw();
      });
  }

  function lookupUrl(raw) {
    var text = (raw || "").trim();
    var url = text;
    if (!/^https?:\/\//i.test(text)) {
      if (/^[0-9a-f-]{8,}$/i.test(text) || /^\d{3,}$/.test(text)) {
        url = FARM_URL + "/Default.aspx?AnimalID=" + encodeURIComponent(text);
      } else {
        setStatus("Paste a full Hired Hand animal URL, or an AnimalID.");
        return Promise.resolve();
      }
    }
    $("animalUrl").value = url;
    var animalId = "";
    try {
      animalId = new URL(url).searchParams.get("AnimalID") || "";
    } catch (err) {
      animalId = "";
    }
    return selectAnimal({ name: "that animal", url: url, animalId: animalId, groups: [] });
  }

  function readPaste() {
    var text = $("pagePaste").value;
    if (!text.trim()) {
      setStatus("Paste the Hired Hand page first.");
      return;
    }
    var animal = parse.parseAny(text, value("animalUrl"));
    if (!animal.name && !animal.sire && !(animal.measurements || []).length) {
      setStatus("No name, pedigree, or tip-to-tip row was in that paste. You can type the six names below.");
      return;
    }
    var bundled = findBundled(animal.animalId);
    if (bundled && bundled.photo && !animal.photo) animal.photo = bundled.photo;
    applyAnimal(animal, "Read the pasted Hired Hand page.");
  }

  function applyToPredictor() {
    var animal = currentParsed;
    if (!animal) return;
    if (animal.dob) $("dob").value = animal.dob;
    if (animal.latestTtt && animal.latestTtt.date) {
      $("measDate").value = animal.latestTtt.date;
      $("ttt").value = String(animal.latestTtt.inches);
    }
    if (animal.predictorSex === "cow" || animal.predictorSex === "bull") {
      $(animal.predictorSex === "bull" ? "btnBull" : "btnCow").click();
    }
    $("predictBtn").click();
    setStatus("Predictor updated from the Hired Hand date of birth, sex, and latest tip-to-tip.");
    redraw();
  }

  function pickSpotlight(excludeName) {
    var animals = (catalog.animals || []).filter(function (animal) {
      return animal.spotlight && animal.photo;
    });
    var banned = {};
    banned[parse.searchKey(excludeName || "")] = true;
    if (spotlightPick) banned[parse.searchKey(spotlightPick.name)] = true;
    var pool = animals.filter(function (animal) {
      return !banned[parse.searchKey(animal.name)];
    });
    if (!pool.length) {
      pool = animals.filter(function (animal) {
        return parse.searchKey(animal.name) !== parse.searchKey(excludeName || "");
      });
    }
    if (!pool.length) pool = animals;
    spotlightPick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    spotlightImage = null;
    return spotlightPick;
  }

  function ensureSpotlight(name) {
    if (!spotlightPick || (name && parse.searchKey(spotlightPick.name) === parse.searchKey(name))) {
      pickSpotlight(name);
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    var lines = [];
    var line = "";
    words.forEach(function (word) {
      var test = line ? line + " " + word : word;
      if (line && ctx.measureText(test).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function drawCenterText(ctx, text, cx, y, maxWidth, size, minSize, weight, family, color, maxLines) {
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    var current = size;
    var lines = [text];
    while (current >= minSize) {
      ctx.font = weight + " " + current + "px " + family;
      lines = wrapLines(ctx, text, maxWidth);
      var tooWide = lines.some(function (line) {
        return ctx.measureText(line).width > maxWidth;
      });
      if (lines.length <= maxLines && !tooWide) break;
      current -= 2;
    }
    lines = lines.slice(0, maxLines);
    var step = current + 6;
    lines.forEach(function (line, index) {
      ctx.fillText(line, cx, y + index * step);
    });
    return Math.max(step, lines.length * step);
  }

  function hornText(animal, key) {
    var horn = animal.horns && animal.horns[key];
    return horn ? "  " + horn + "″" : "";
  }

  function layoutOf(model) {
    var pad = 48;
    var y = 32;
    var boxes = {};
    boxes.logo = { y: y, h: 210 };
    y += 218;
    boxes.kicker = { y: y, h: 48 };
    y += 56;
    boxes.name = { y: y, h: 104 };
    y += 112;
    boxes.meta = { y: y, h: 26 };
    y += 32;
    boxes.heroLabel = { y: y, h: 20 };
    y += 26;
    boxes.hero = { y: y, h: 96 };
    y += 104;
    boxes.sub = { y: y, h: 26 };
    y += 40;
    boxes.stats = { x: pad, y: y, w: CARD_W - pad * 2, h: 88 };
    y += 108;
    boxes.chart = { x: pad, y: y, w: 680, h: 348 };
    boxes.miles = { x: pad + 696, y: y, w: CARD_W - pad * 2 - 696, h: 348 };
    y += 368;
    if (model.photo) {
      boxes.photo = { x: pad, y: y, w: CARD_W - pad * 2, h: 420 };
      y += 436;
    }
    if (model.hasPedigree) {
      boxes.ped = { x: pad, y: y, w: CARD_W - pad * 2, h: model.showGreats ? 228 : 176 };
      y += boxes.ped.h + 16;
    }
    if (model.tapes.length) {
      boxes.tapes = { x: pad, y: y, w: CARD_W - pad * 2, h: 22 + model.tapes.length * 22 };
      y += boxes.tapes.h + 8;
    }
    boxes.footer = { x: pad, y: y, w: CARD_W - pad * 2, h: 176 };
    y += 176;
    boxes.spot = { x: 0, y: y, w: CARD_W, h: 188 };
    y += 188;
    return { W: CARD_W, H: y, pad: pad, boxes: boxes };
  }

  function paint(ctx, layout, model, links) {
    var W = layout.W;
    var boxes = layout.boxes;
    ctx.fillStyle = C.navy;
    ctx.fillRect(0, 0, W, layout.H);
    ctx.textBaseline = "top";

    if (model.logo) {
      var maxW = 340;
      var maxH = 200;
      var ratio = model.logo.naturalWidth / model.logo.naturalHeight;
      var logoW = maxW;
      var logoH = logoW / ratio;
      if (logoH > maxH) {
        logoH = maxH;
        logoW = logoH * ratio;
      }
      ctx.drawImage(model.logo, (W - logoW) / 2, boxes.logo.y + (boxes.logo.h - logoH) / 2, logoW, logoH);
    }

    brassRule(ctx, W / 2, boxes.kicker.y + 8, 240);
    ctx.fillStyle = C.goldSoft;
    ctx.font = "700 15px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("HORN PREDICTION", W / 2, boxes.kicker.y + 22);

    drawCenterText(
      ctx,
      model.name || "Horn Projection",
      W / 2,
      boxes.name.y,
      W - 120,
      42,
      26,
      "700",
      '"Playfair Display", Georgia, serif',
      "#ffffff",
      2
    );

    ctx.fillStyle = C.creamDim;
    ctx.font = "600 18px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(model.meta, W / 2, boxes.meta.y);

    ctx.fillStyle = C.goldSoft;
    ctx.font = "700 14px Inter, sans-serif";
    ctx.fillText("PROJECTED MATURE TIP-TO-TIP", W / 2, boxes.heroLabel.y);

    ctx.textAlign = "left";
    ctx.font = '800 92px "Playfair Display", Georgia, serif';
    var number = model.matureText;
    var numberWidth = ctx.measureText(number).width;
    ctx.font = "700 28px Inter, sans-serif";
    var unitWidth = ctx.measureText("in").width;
    var start = (W - numberWidth - unitWidth - 10) / 2;
    ctx.font = '800 92px "Playfair Display", Georgia, serif';
    ctx.fillStyle = "#ffffff";
    ctx.fillText(number, start, boxes.hero.y);
    ctx.font = "700 28px Inter, sans-serif";
    ctx.fillStyle = C.goldSoft;
    ctx.fillText("in", start + numberWidth + 10, boxes.hero.y + 52);

    ctx.fillStyle = C.creamDim;
    ctx.font = "500 18px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(model.measured, W / 2, boxes.sub.y);

    var gap = 12;
    var pillW = (boxes.stats.w - gap * 2) / 3;
    model.stats.forEach(function (stat, index) {
      var x = boxes.stats.x + index * (pillW + gap);
      roundRect(ctx, x, boxes.stats.y, pillW, boxes.stats.h, 14);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 26px Inter, sans-serif";
      ctx.fillText(stat.value, x + pillW / 2, boxes.stats.y + 16);
      ctx.fillStyle = C.goldSoft;
      ctx.font = "700 12px Inter, sans-serif";
      ctx.fillText(stat.label, x + pillW / 2, boxes.stats.y + 52);
    });

    drawChart(ctx, boxes.chart, model);
    drawMilestones(ctx, boxes.miles, model);

    if (boxes.photo && model.photo) {
      drawContain(ctx, model.photo, boxes.photo.x, boxes.photo.y, boxes.photo.w, boxes.photo.h, 16);
    }
    if (boxes.ped) drawPedigree(ctx, boxes.ped, model.animal);
    if (boxes.tapes) drawTapes(ctx, boxes.tapes, model.tapes);

    drawFooter(ctx, boxes.footer, model, links);
    drawSpotlight(ctx, boxes.spot, model, links);
  }

  function brassRule(ctx, cx, y, width) {
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - width / 2, y);
    ctx.lineTo(cx - 12, y);
    ctx.moveTo(cx + 12, y);
    ctx.lineTo(cx + width / 2, y);
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = C.gold;
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }

  function drawChart(ctx, box, model) {
    var horn = window.BlueDuckHorn;
    roundRect(ctx, box.x, box.y, box.w, box.h, 16);
    ctx.fillStyle = C.cream;
    ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.font = "700 13px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("GROWTH CURVE", box.x + 16, box.y + 12);
    ctx.font = "500 12px Inter, sans-serif";
    ctx.fillStyle = C.muted;
    ctx.fillText(model.prediction.sexLabel + " average", box.x + 150, box.y + 13);

    var plot = { x: box.x + 46, y: box.y + 42, w: box.w - 64, h: box.h - 74 };
    var maxY = model.prediction.mature * 1.08;
    function xOf(months) {
      return plot.x + (Math.max(0, Math.min(180, months)) / 180) * plot.w;
    }
    function yOf(amount) {
      return plot.y + plot.h - (Math.max(0, amount) / maxY) * plot.h;
    }

    ctx.strokeStyle = "rgba(14,31,56,0.12)";
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75, 1].forEach(function (fraction) {
      var y = yOf(model.prediction.mature * fraction);
      ctx.beginPath();
      ctx.moveTo(plot.x, y);
      ctx.lineTo(plot.x + plot.w, y);
      ctx.stroke();
    });

    ctx.beginPath();
    for (var month = 0; month <= 180; month += 1) {
      var amount = model.prediction.mature * horn.getPercentAtAge(model.prediction.sex, month);
      var x = xOf(month);
      var y = yOf(amount);
      if (month === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = C.navy;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.stroke();

    var cx = xOf(model.prediction.ageMonths);
    var cy = yOf(model.prediction.ttt);
    ctx.beginPath();
    ctx.fillStyle = C.gold;
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = C.navy;
    ctx.stroke();
    ctx.font = "700 12px Inter, sans-serif";
    ctx.fillStyle = C.ink;
    var tapeLabel = model.tttText + '"';
    if (cx > plot.x + plot.w - 48) {
      ctx.textAlign = "right";
      ctx.fillText(tapeLabel, cx - 10, cy - 16);
    } else {
      ctx.textAlign = "left";
      ctx.fillText(tapeLabel, cx + 10, cy - 16);
    }

    ctx.fillStyle = C.muted;
    ctx.font = "600 11px Inter, sans-serif";
    ctx.textAlign = "center";
    [
      [12, "1y"],
      [36, "3y"],
      [60, "5y"],
      [84, "7y"],
      [120, "10y"],
      [180, "15y"],
    ].forEach(function (tick) {
      ctx.fillText(tick[1], xOf(tick[0]), plot.y + plot.h + 8);
    });
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(Math.round(model.prediction.mature) + '"', plot.x - 6, yOf(model.prediction.mature));
    ctx.fillText("0", plot.x - 6, yOf(0));
    ctx.textBaseline = "top";
  }

  function drawMilestones(ctx, box, model) {
    var horn = window.BlueDuckHorn;
    roundRect(ctx, box.x, box.y, box.w, box.h, 16);
    ctx.fillStyle = C.cream;
    ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.font = "700 13px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("MILESTONES", box.x + 14, box.y + 12);
    var ages = [6, 12, 18, 24, 36, 48, 60, 84, 120, 180];
    var closest = ages.reduce(function (best, months) {
      return Math.abs(months - model.prediction.ageMonths) < Math.abs(best - model.prediction.ageMonths) ? months : best;
    }, ages[0]);
    var top = box.y + 40;
    var rowH = 28;
    ages.forEach(function (months, index) {
      var y = top + index * rowH;
      var current = months === closest;
      if (current) {
        roundRect(ctx, box.x + 8, y - 4, box.w - 16, rowH - 2, 8);
        ctx.fillStyle = "rgba(200,155,60,0.18)";
        ctx.fill();
      }
      var pct = horn.getPercentAtAge(model.prediction.sex, months);
      var predicted = model.prediction.mature * pct;
      var left = Math.max(0, model.prediction.mature - predicted);
      ctx.font = "600 13px Inter, sans-serif";
      ctx.fillStyle = C.ink;
      ctx.textAlign = "left";
      ctx.fillText(horn.formatAge(months), box.x + 14, y);
      ctx.textAlign = "right";
      ctx.fillText(predicted.toFixed(1) + '"', box.x + box.w - 78, y);
      ctx.fillStyle = C.muted;
      ctx.fillText(left < 0.3 ? "—" : "+" + left.toFixed(1) + '"', box.x + box.w - 14, y);
    });
  }

  function drawContain(ctx, img, x, y, w, h, radius) {
    ctx.save();
    roundRect(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.fillStyle = C.navyDeep;
    ctx.fillRect(x, y, w, h);
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    var scale = Math.min(w / iw, h / ih);
    var dw = iw * scale;
    var dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(200,155,60,0.9)";
    roundRect(ctx, x, y, w, h, radius);
    ctx.stroke();
  }

  function drawAncestor(ctx, x, y, width, label, name, horn, great) {
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.goldSoft;
    ctx.font = "700 12px Inter, sans-serif";
    ctx.fillText(label, x, y);
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 16px Inter, sans-serif";
    var lines = wrapLines(ctx, (name || "—") + (horn || ""), width);
    lines.slice(0, 2).forEach(function (line, index) {
      ctx.fillText(line, x + 42, y + index * 18);
    });
    var used = Math.max(20, lines.slice(0, 2).length * 18);
    if (great) {
      ctx.fillStyle = "rgba(250,245,232,0.62)";
      ctx.font = "500 13px Inter, sans-serif";
      var greatLines = wrapLines(ctx, great, width - 42);
      greatLines.slice(0, 2).forEach(function (line, index) {
        ctx.fillText(line, x + 42, y + used + index * 16);
      });
      used += greatLines.slice(0, 2).length * 16;
    }
    return y + used + 8;
  }

  function cross(left, right) {
    return [left, right].filter(Boolean).join(" × ");
  }

  function drawPedigree(ctx, box, animal) {
    ctx.fillStyle = C.goldSoft;
    ctx.font = "700 13px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("PEDIGREE", box.x, box.y);
    var y = box.y + 24;
    var colW = (box.w - 24) / 2;
    var leftGreat = animal.showGreats ? cross(animal.pgsSire, animal.pgsDam) : "";
    var leftGreat2 = animal.showGreats ? cross(animal.pgdSire, animal.pgdDam) : "";
    var rightGreat = animal.showGreats ? cross(animal.mgsSire, animal.mgsDam) : "";
    var rightGreat2 = animal.showGreats ? cross(animal.mgdSire, animal.mgdDam) : "";
    var yLeft = drawAncestor(ctx, box.x, y, colW, "SIRE", animal.sire, hornText(animal, "sire"), "");
    yLeft = drawAncestor(ctx, box.x, yLeft, colW, "PGS", animal.pgs, hornText(animal, "pgs"), leftGreat);
    drawAncestor(ctx, box.x, yLeft, colW, "PGD", animal.pgd, hornText(animal, "pgd"), leftGreat2);
    var yRight = drawAncestor(ctx, box.x + colW + 24, y, colW, "DAM", animal.dam, hornText(animal, "dam"), "");
    yRight = drawAncestor(ctx, box.x + colW + 24, yRight, colW, "MGS", animal.mgs, hornText(animal, "mgs"), rightGreat);
    drawAncestor(ctx, box.x + colW + 24, yRight, colW, "MGD", animal.mgd, hornText(animal, "mgd"), rightGreat2);
  }

  function drawTapes(ctx, box, tapes) {
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.goldSoft;
    ctx.font = "700 13px Inter, sans-serif";
    ctx.fillText("HIRED HAND TIP-TO-TIP", box.x, box.y);
    ctx.font = "500 15px Inter, sans-serif";
    ctx.fillStyle = C.cream;
    tapes.forEach(function (tape, index) {
      ctx.fillText(tape, box.x, box.y + 22 + index * 22);
    });
  }

  function drawFooter(ctx, box, model, links) {
    var qrSize = 132;
    var qrX = box.x;
    var qrY = box.y + 8;
    roundRect(ctx, qrX, qrY, qrSize, qrSize, 10);
    ctx.fillStyle = C.cream;
    ctx.fill();
    if (model.qr) {
      ctx.drawImage(model.qr, qrX + 8, qrY + 8, qrSize - 16, qrSize - 16);
    }
    links.push({ x: qrX, y: qrY, w: qrSize, h: qrSize });

    var textX = qrX + qrSize + 22;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 36px "Playfair Display", Georgia, serif';
    ctx.fillText("blueduckfarmtx.com", textX, box.y + 16);
    var urlWidth = ctx.measureText("blueduckfarmtx.com").width;
    links.push({ x: textX, y: box.y + 12, w: Math.min(urlWidth, box.w - qrSize - 30), h: 46 });
    ctx.fillStyle = C.goldSoft;
    ctx.font = "600 16px Inter, sans-serif";
    ctx.fillText(FARM_URL, textX, box.y + 62);
    ctx.fillStyle = "rgba(250,245,232,0.62)";
    ctx.font = "500 14px Inter, sans-serif";
    ctx.fillText("Horn Prediction Tool · v6 · 703 cows / 100 bulls", textX, box.y + 92);
    var note = wrapLines(ctx, "Average curve. Individual animals can exceed or fall short of it.", box.w - qrSize - 40);
    note.slice(0, 2).forEach(function (line, index) {
      ctx.fillText(line, textX, box.y + 116 + index * 18);
    });
  }

  function drawSpotlight(ctx, box, model, links) {
    ctx.fillStyle = C.spot;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = C.gold;
    ctx.fillRect(box.x, box.y, box.w, 3);
    var photoX = 28;
    var photoY = box.y + 28;
    var photoW = 230;
    var photoH = 136;
    if (model.spotlightImage) {
      drawContain(ctx, model.spotlightImage, photoX, photoY, photoW, photoH, 12);
    }
    var textX = photoX + photoW + 24;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.goldSoft;
    ctx.font = "600 16px Inter, sans-serif";
    var kicker = "From the Herd at Blue Duck Farm · blueduckfarmtx.com";
    ctx.fillText(kicker, textX, box.y + 34);
    links.push({ x: textX, y: box.y + 30, w: Math.min(ctx.measureText(kicker).width, box.w - textX - 28), h: 24 });
    var nameMax = box.w - textX - 36;
    var nameSize = 34;
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 ' + nameSize + 'px "Playfair Display", Georgia, serif';
    var nameLines = wrapLines(ctx, model.spotlightName || "", nameMax);
    while (nameLines.length > 2 && nameSize > 22) {
      nameSize -= 2;
      ctx.font = '700 ' + nameSize + 'px "Playfair Display", Georgia, serif';
      nameLines = wrapLines(ctx, model.spotlightName || "", nameMax);
    }
    nameLines.slice(0, 2).forEach(function (line, index) {
      ctx.fillText(line, textX, box.y + 66 + index * (nameSize + 4));
    });
  }

  function buildModel(prediction) {
    var animal = viewAnimal();
    var tapes = (animal.measurements || [])
      .filter(function (row) {
        return /tip\s*to\s*tip/i.test(row.type);
      })
      .slice()
      .sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      })
      .slice(0, 3)
      .map(function (row) {
        return inches(row.inches) + '″ on ' + (row.dateDisplay || prettyDate(row.date));
      });
    var meta = [prediction.sexLabel, prediction.ageLabel];
    if (animal.dobDisplay) meta.push("Born " + animal.dobDisplay);
    return {
      name: animal.name,
      meta: meta.filter(Boolean).join("  ·  "),
      measured: "Measured " + (prediction.tttDisplay || inches(prediction.ttt)) + '" on ' + prettyDate(prediction.measDate),
      matureText: prediction.mature.toFixed(1),
      tttText: prediction.tttDisplay || inches(prediction.ttt),
      prediction: prediction,
      stats: [
        { value: (prediction.pct * 100).toFixed(1) + "%", label: "OF MATURE" },
        { value: prediction.multiplier.toFixed(3) + "x", label: "MULTIPLIER" },
        { value: prediction.ageLabel, label: "AT TAPE" },
      ],
      photo: subjectPhoto,
      animal: animal,
      hasPedigree: hasPedigree(animal),
      showGreats: animal.showGreats && (animal.pgsSire || animal.pgdSire || animal.mgsSire || animal.mgdSire),
      tapes: tapes,
      logo: logoImage,
      qr: qrImage,
      spotlightImage: spotlightImage,
      spotlightName: spotlightPick ? spotlightPick.name : "",
    };
  }

  function renderShareCard(canvas, model) {
    var layout = layoutOf(model);
    canvas.width = layout.W * SCALE;
    canvas.height = layout.H * SCALE;
    var ctx = canvas.getContext("2d");
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    var logicalLinks = [];
    paint(ctx, layout, model, logicalLinks);
    lastLinks = logicalLinks.map(function (link) {
      return {
        href: FARM_URL,
        x: link.x * SCALE,
        y: link.y * SCALE,
        w: link.w * SCALE,
        h: link.h * SCALE,
      };
    });
    canvas.dataset.animal = model.name || "";
    canvas.dataset.spotlight = model.spotlightName || "";
    canvas.dataset.mature = model.matureText;
    canvas.dataset.sire = model.animal.sire || "";
    return layout;
  }

  function redraw() {
    var token = ++drawToken;
    var prediction = window.BlueDuckPrediction;
    if (!prediction) return Promise.resolve();
    ensureSpotlight(value("cardName"));
    var spotPromise = spotlightPick
      ? loadImage(spotlightPick.photo, false).catch(function () {
          return null;
        })
      : Promise.resolve(null);
    return Promise.all([
      logoImage ? Promise.resolve(logoImage) : loadImage("logo-cream.png", false),
      qrImage ? Promise.resolve(qrImage) : loadImage("herd/qr-blueduckfarmtx.png", false),
      spotPromise,
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
    ]).then(function (images) {
      if (token !== drawToken) return;
      logoImage = images[0];
      qrImage = images[1];
      spotlightImage = images[2];
      renderShareCard($("shareCanvas"), buildModel(prediction));
    });
  }

  function filename(ext) {
    var key = parse.searchKey(value("cardName") || "horn") || "horn";
    return "blue-duck-" + key + "-card." + ext;
  }

  function saveBlob(blob, name) {
    var link = document.createElement("a");
    var url = URL.createObjectURL(blob);
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 2500);
  }

  function canvasBlob(type, quality) {
    return new Promise(function (resolve, reject) {
      $("shareCanvas").toBlob(
        function (blob) {
          if (blob) resolve(blob);
          else reject(new Error("Could not export the card. A cross-origin photo may have blocked it."));
        },
        type,
        quality
      );
    });
  }

  function jpegSize(bytes) {
    var i = 2;
    while (i < bytes.length - 8) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      var marker = bytes[i + 1];
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { h: (bytes[i + 5] << 8) | bytes[i + 6], w: (bytes[i + 7] << 8) | bytes[i + 8] };
      }
      var length = (bytes[i + 2] << 8) | bytes[i + 3];
      i += 2 + length;
    }
    throw new Error("Could not read the card image.");
  }

  function buildPdf(jpegBytes, pixelW, pixelH, links) {
    var pageW = 612;
    var pageH = 612 * (pixelH / pixelW);
    var content = "q " + pageW.toFixed(2) + " 0 0 " + pageH.toFixed(2) + " 0 0 cm /Im0 Do Q\n";
    var encoder = new TextEncoder();
    var chunks = [];
    var offset = 0;
    function add(data) {
      var bytes = typeof data === "string" ? encoder.encode(data) : data;
      chunks.push(bytes);
      var start = offset;
      offset += bytes.length;
      return start;
    }
    var offsets = [0];
    function addObject(number, body) {
      offsets[number] = add(number + " 0 obj\n" + body + "\nendobj\n");
    }
    add("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
    var annots = links
      .map(function (_, index) {
        return 6 + index + " 0 R";
      })
      .join(" ");
    addObject(1, "<< /Type /Catalog /Pages 2 0 R >>");
    addObject(2, "<< /Type /Pages /Count 1 /Kids [3 0 R] >>");
    addObject(
      3,
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
        pageW.toFixed(2) +
        " " +
        pageH.toFixed(2) +
        "] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> /Annots [" +
        annots +
        "] >>"
    );
    addObject(4, "<< /Length " + encoder.encode(content).length + " >>\nstream\n" + content + "endstream");
    offsets[5] = add("5 0 obj\n");
    add(
      "<< /Type /XObject /Subtype /Image /Width " +
        pixelW +
        " /Height " +
        pixelH +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
        jpegBytes.length +
        " >>\nstream\n"
    );
    add(jpegBytes);
    add("\nendstream\nendobj\n");
    jpegSize(jpegBytes);
    links.forEach(function (link, index) {
      var x1 = (link.x / pixelW) * pageW;
      var x2 = ((link.x + link.w) / pixelW) * pageW;
      var y1 = pageH - ((link.y + link.h) / pixelH) * pageH;
      var y2 = pageH - (link.y / pixelH) * pageH;
      var rect = [x1, y1, x2, y2]
        .map(function (n) {
          return n.toFixed(2);
        })
        .join(" ");
      addObject(
        6 + index,
        "<< /Type /Annot /Subtype /Link /Rect [" +
          rect +
          "] /Border [0 0 0] /F 4 /A << /Type /Action /S /URI /URI (" +
          FARM_URL +
          ") >> >>"
      );
    });
    var xref = offset;
    var size = 6 + links.length;
    var xrefBody = "xref\n0 " + size + "\n0000000000 65535 f \n";
    for (var n = 1; n < size; n += 1) {
      xrefBody += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
    }
    add(xrefBody);
    add("trailer\n<< /Size " + size + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF");
    var total = chunks.reduce(function (sum, chunk) {
      return sum + chunk.length;
    }, 0);
    var out = new Uint8Array(total);
    var cursor = 0;
    chunks.forEach(function (chunk) {
      out.set(chunk, cursor);
      cursor += chunk.length;
    });
    return out;
  }

  function downloadPng() {
    return redraw()
      .then(function () {
        return canvasBlob("image/png");
      })
      .then(function (blob) {
        saveBlob(blob, filename("png"));
        setStatus("PNG saved.");
      })
      .catch(function (err) {
        setStatus(err.message);
      });
  }

  function downloadPdf() {
    return redraw()
      .then(function () {
        return canvasBlob("image/jpeg", 0.92);
      })
      .then(function (blob) {
        return blob.arrayBuffer();
      })
      .then(function (buffer) {
        var jpeg = new Uint8Array(buffer);
        var canvas = $("shareCanvas");
        var pdf = buildPdf(jpeg, canvas.width, canvas.height, lastLinks);
        saveBlob(new Blob([pdf], { type: "application/pdf" }), filename("pdf"));
        setStatus("PDF saved. The farm URL and QR code are clickable.");
      })
      .catch(function (err) {
        setStatus(err.message);
      });
  }

  function nativeShare() {
    return redraw()
      .then(function () {
        return canvasBlob("image/png");
      })
      .then(function (blob) {
        var file = new File([blob], filename("png"), { type: "image/png" });
        var title = (value("cardName") || "Horn projection") + " · Blue Duck Farm";
        var text = "Projected mature tip-to-tip from Blue Duck Farm. " + FARM_URL;
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], title: title, text: text });
        }
        if (navigator.share) return navigator.share({ title: title, text: text, url: FARM_URL });
        setStatus("This browser has no share sheet. Download the PNG instead.");
      })
      .catch(function (err) {
        if (err && err.name === "AbortError") return;
        setStatus(err.message || "Couldn't open the share sheet.");
      });
  }

  function openShare() {
    if (!window.BlueDuckPrediction) {
      window.alert("Run a prediction first.");
      return;
    }
    var modal = $("shareModal");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    $("nativeShare").hidden = !navigator.share;
    loadProxyConfig()
      .then(loadCatalog)
      .then(function () {
        var note = $("shareHerdNote");
        if (note) {
          note.textContent =
            "Saved Blue Duck herd from blueduckfarmtx.com" +
            (catalog.retrieved ? " · " + catalog.retrieved : "") +
            ". Name search uses that list" +
            (proxyBase() ? " and a live ranch lookup through the proxy." : ". Add the proxy to search other Hired Hand ranches live.");
        }
        ensureSpotlight(value("cardName"));
        return redraw();
      })
      .catch(function () {
        setStatus("The saved herd list didn't load. Paste a Hired Hand page or upload a photo — the card will still export.");
        return redraw();
      })
      .then(function () {
        $("animalSearch").focus();
      });
  }

  function closeShare() {
    $("shareModal").hidden = true;
    document.body.style.overflow = "";
  }

  function onSearch() {
    var query = value("animalSearch");
    if (!query) {
      setStatus("Type an animal name or paste a Hired Hand URL.");
      return;
    }
    if (/^https?:\/\//i.test(query) || /^[0-9a-f-]{8,}$/i.test(query) || /^\d{4,}$/.test(query)) {
      lookupUrl(query);
      return;
    }
    var site = value("ranchSite") || FARM_URL;
    var saved = savedMatches(query, site);
    renderResults(saved);
    if (!proxyBase()) {
      setStatus(
        saved.length
          ? "Showing the saved Blue Duck herd. Live pages on other ranches need the proxy."
          : "No saved Blue Duck animal matches that name. Paste the Hired Hand URL or page."
      );
      return;
    }
    setStatus("Searching " + site + "…");
    searchLive(site, query)
      .then(function (live) {
        var merged = parse.mergeAnimals([saved, live]).filter(function (animal) {
          return parse.matchesQuery(animal.name, query);
        });
        renderResults(merged);
        setStatus(merged.length ? "Live Hired Hand results." : "No public Hired Hand animal matched that name on this ranch.");
      })
      .catch(function (err) {
        setStatus(err.message);
      });
  }

  function wire() {
    $("shareOpen").addEventListener("click", openShare);
    $("shareClose").addEventListener("click", closeShare);
    $("shareModal").addEventListener("click", function (event) {
      if (event.target === $("shareModal")) closeShare();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !$("shareModal").hidden) closeShare();
    });
    $("searchBtn").addEventListener("click", onSearch);
    $("animalSearch").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        onSearch();
      }
    });
    $("animalSearch").addEventListener("input", function () {
      var query = value("animalSearch");
      if (!query || /^https?:/i.test(query)) {
        $("searchResults").replaceChildren();
        return;
      }
      renderResults(savedMatches(query, value("ranchSite") || FARM_URL));
    });
    $("lookupUrl").addEventListener("click", function () {
      lookupUrl(value("animalUrl"));
    });
    $("readPaste").addEventListener("click", readPaste);
    $("applyHerd").addEventListener("click", applyToPredictor);
    $("downloadPng").addEventListener("click", downloadPng);
    $("downloadPdf").addEventListener("click", downloadPdf);
    $("nativeShare").addEventListener("click", nativeShare);
    $("shuffleSpot").addEventListener("click", function () {
      pickSpotlight(value("cardName"));
      redraw();
    });
    ["cardName", "pedSire", "pedDam", "pedPgs", "pedPgd", "pedMgs", "pedMgd"].forEach(function (id) {
      $(id).addEventListener("input", function () {
        redraw();
      });
    });
    $("photoFile").addEventListener("change", function () {
      var file = $("photoFile").files && $("photoFile").files[0];
      if (!file) return;
      if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
      uploadedUrl = URL.createObjectURL(file);
      loadImage(uploadedUrl, false).then(function (img) {
        subjectPhoto = img;
        setStatus("Using the photo you uploaded.");
        redraw();
      });
    });
    $("clearPhoto").addEventListener("click", function () {
      clearUpload();
      if (currentParsed) {
        resolvePhoto(currentParsed).then(function (img) {
          subjectPhoto = img;
          redraw();
        });
      } else {
        redraw();
      }
    });
    $("saveProxy").addEventListener("click", function () {
      try {
        localStorage.setItem(PROXY_KEY, proxyBase());
      } catch (err) {
        /* private mode */
      }
      setStatus(proxyBase() ? "Proxy saved in this browser." : "Proxy cleared. Saved herd search still works.");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire);
  } else {
    wire();
  }
})();
