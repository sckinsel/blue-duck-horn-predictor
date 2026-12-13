/* Share card: prediction, Hired Hand photo and pedigree, ranch logo, Horn Predictor footer.
   Drop the deployed worker origin here after `npx wrangler deploy` from worker/.
   No trailing slash. Example: "https://blue-duck-hiredhand-proxy.example.workers.dev" */
var DEFAULT_PROXY_URL = "https://blue-duck-hiredhand-proxy.skinsel.workers.dev";

(function () {
  var parse = window.HiredHandParse;
  var FARM_URL = "https://www.blueduckfarmtx.com";
  var TOOL_URL = "https://sckinsel.github.io/blue-duck-horn-predictor/";
  var TOOL_HEADLINE = "Longhorn Horn Predictor";
  var TOOL_CTA = "Predict mature tip-to-tip horn growth for your Texas Longhorns — free tool at blueduckfarmtx.com";
  var SCALE = 2;
  var CARD_W = 1200;
  // Top ranch mark: tall enough to lead the card, wide enough to stay uncropped.
  var RANCH_LOGO_MAX_H = 204;
  var RANCH_LOGO_MAX_W = Math.round(CARD_W * 0.62);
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
  var shareSex = "cow";
  var ranchNameText = "";
  var ranchLogoUrl = "";
  var ranchLogoImage = null;
  var currentParsed = null;
  var filled = {};
  var subjectPhoto = null;
  var uploadedUrl = "";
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
    var modal = $("shareModal");
    var el = $(modal && !modal.hidden ? "shareStatus" : "hhStatus");
    if (el) el.textContent = message || "";
  }

  function proxyBase() {
    return String(DEFAULT_PROXY_URL || "").trim().replace(/\/$/, "");
  }

  function proxied(target) {
    return proxyBase() + "/?url=" + encodeURIComponent(target);
  }

  // Navbar alts arrive as "Ranch Name logo". The word is alt text, not the name.
  function cleanRanchName(name) {
    var text = String(name || "").replace(/\s+/g, " ").trim();
    text = text.replace(/\blogo\b\s*$/i, "").replace(/[\s\-–—:|]+$/g, "").trim();
    if (/^logo$/i.test(text)) return "";
    return text;
  }

  function httpsImageUrl(raw) {
    var url;
    try {
      url = new URL(String(raw || ""));
    } catch (err) {
      return "";
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (url.username || url.password) return "";
    if (url.protocol === "http:") url.protocol = "https:";
    return url.toString();
  }

  // Ranch logos are loaded through the worker image route with CORS so the
  // canvas (PNG and PDF) can read the pixels. http logo URLs are upgraded.
  function imageProxyCandidates(raw) {
    var base = proxyBase();
    if (!base) return [];
    var secure = httpsImageUrl(raw);
    var original = "";
    try {
      original = new URL(String(raw || "")).toString();
    } catch (err) {
      original = "";
    }
    var urls = [];
    function add(target, route) {
      if (!target) return;
      var proxiedUrl = base + route + encodeURIComponent(target);
      if (urls.indexOf(proxiedUrl) === -1) urls.push(proxiedUrl);
    }
    add(secure, "/image?url=");
    add(secure, "/?image=");
    add(secure, "/?url=");
    if (original && original !== secure) {
      add(original, "/image?url=");
      add(original, "/?url=");
    }
    return urls;
  }

  function loadProxiedImage(raw) {
    var candidates = imageProxyCandidates(raw);
    function next(index) {
      if (index >= candidates.length) return Promise.resolve(null);
      return loadImage(candidates[index], true)
        .then(function (img) {
          assertClean(img);
          return img;
        })
        .catch(function () {
          return next(index + 1);
        });
    }
    return next(0);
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
      dobDisplay: prettyDate(value("shareDob")) || parsed.dobDisplay || "",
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
      sireTtt: dirty ? null : parsed.sireTtt == null ? null : parsed.sireTtt,
      damTtt: dirty ? null : parsed.damTtt == null ? null : parsed.damTtt,
      measurements: parsed.measurements || [],
      showGreats: !dirty,
    };
  }

  function hasPedigree(animal) {
    return ["sire", "dam", "pgs", "pgd", "mgs", "mgd"].some(function (key) {
      return animal[key];
    });
  }

  function clearUpload() {
    subjectPhoto = null;
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    uploadedUrl = "";
    var input = $("photoFile");
    if (input) input.value = "";
  }

  function resolvePhoto(animal) {
    if (!(proxyBase() && animal.photoUrl)) return Promise.resolve(null);
    return loadImage(proxied(animal.photoUrl), true)
      .then(function (img) {
        assertClean(img);
        return img;
      })
      .catch(function () {
        return null;
      });
  }

  function loadHiredHand() {
    var url = value("hhLink");
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setStatus("Paste a Hired Hand animal link.");
      return Promise.resolve();
    }
    if (!proxyBase()) {
      setStatus("Hired Hand links are not connected yet.");
      return Promise.resolve();
    }
    setStatus("Loading the animal…");
    return fetch(proxyBase() + "/?url=" + encodeURIComponent(url), { mode: "cors" })
      .then(function (res) {
        return res.json().then(function (body) {
          if (!res.ok) throw new Error((body && body.error) || "Could not read that page.");
          return body;
        });
      })
      .then(function (data) {
        var ped = data.pedigree || {};
        $("cardName").value = data.name || "";
        $("pedSire").value = ped.sire || "";
        $("pedDam").value = ped.dam || "";
        $("pedPgs").value = ped.pgs || "";
        $("pedPgd").value = ped.pgd || "";
        $("pedMgs").value = ped.mgs || "";
        $("pedMgd").value = ped.mgd || "";
        filled = {
          sire: ped.sire || "",
          dam: ped.dam || "",
          pgs: ped.pgs || "",
          pgd: ped.pgd || "",
          mgs: ped.mgs || "",
          mgd: ped.mgd || "",
        };
        currentParsed = {
          name: data.name || "",
          sexLabel: data.sex === "bull" ? "Bull" : data.sex === "cow" ? "Cow" : "",
          dobDisplay: prettyDate(data.dob),
          sire: ped.sire || "",
          dam: ped.dam || "",
          pgs: ped.pgs || "",
          pgd: ped.pgd || "",
          mgs: ped.mgs || "",
          mgd: ped.mgd || "",
          horns: {},
          sireTtt: ped.sireTtt == null || ped.sireTtt === "" ? null : ped.sireTtt,
          damTtt: ped.damTtt == null || ped.damTtt === "" ? null : ped.damTtt,
          measurements: data.latestTtt == null ? [] : [{
            type: "Tip to Tip",
            inches: Number(data.latestTtt),
            date: data.latestTttDate || "",
            dateDisplay: prettyDate(data.latestTttDate),
          }],
          showGreats: false,
        };
        var ran = window.BlueDuckPrediction;
        var hasRun = Boolean(ran && ran.dob && ran.measDate && Number(ran.ttt) >= 5);
        if (!hasRun) {
          if (data.dob) $("shareDob").value = data.dob;
          if (data.latestTttDate) $("shareMeas").value = data.latestTttDate;
          if (data.latestTtt != null) $("shareTtt").value = String(data.latestTtt);
          if (data.sex === "cow" || data.sex === "bull") setShareSex(data.sex, true);
        }
        ranchNameText = cleanRanchName(data.ranchName || "");
        ranchLogoUrl = data.ranchLogoUrl || "";
        ranchLogoImage = null;
        var hhInches = data.latestTtt == null ? null : Number(data.latestTtt);
        var apply = $("applyTape");
        if (apply) {
          if (hasRun && hhInches >= 5 && data.latestTttDate) {
            apply.hidden = false;
            apply.textContent = "Use Hired Hand tape: " + inches(hhInches) + "″ on " + prettyDate(data.latestTttDate);
            apply.dataset.inches = String(hhInches);
            apply.dataset.date = data.latestTttDate;
          } else {
            apply.hidden = true;
          }
        }
        return Promise.all([
          resolvePhoto({ photoUrl: data.photoUrl || "" }),
          ranchLogoUrl ? loadProxiedImage(ranchLogoUrl) : Promise.resolve(null),
        ]).then(function (images) {
          if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
          uploadedUrl = "";
          if ($("photoFile")) $("photoFile").value = "";
          subjectPhoto = images[0];
          ranchLogoImage = images[1];
          setStatus(hasRun
            ? "Loaded the animal. The card keeps the measurement you just ran."
            : "Loaded the animal.");
          return redraw();
        });
      })
      .catch(function (err) {
        setStatus(err.message || "Could not load that link.");
      });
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

  function parentMeasure(animal, key) {
    if (!animal || (key !== "sire" && key !== "dam") || !parse.formatParentTtt) return "";
    var raw = key === "sire" ? animal.sireTtt : animal.damTtt;
    return parse.formatParentTtt(raw);
  }

  function ranchLogoMetrics(img) {
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    if (!(iw > 0) || !(ih > 0)) iw = ih = 1;
    var scale = Math.min(RANCH_LOGO_MAX_W / iw, RANCH_LOGO_MAX_H / ih);
    var dw = iw * scale;
    var dh = ih * scale;
    var light = logoIsLight(img);
    var platePadY = light ? 0 : 12;
    return {
      dw: dw,
      dh: dh,
      light: light,
      platePadY: platePadY,
      bandH: dh + platePadY * 2,
    };
  }

  function layoutOf(model) {
    var pad = 48;
    var y = 36;
    var boxes = {};
    if (model.ranchLogo || model.ranchName) {
      var ranchH = model.ranchLogo ? ranchLogoMetrics(model.ranchLogo).bandH : 64;
      boxes.ranch = { y: y, h: ranchH };
      y += ranchH + 18;
    }
    boxes.name = { y: y, h: 104 };
    y += 112;
    boxes.meta = { y: y, h: 26 };
    y += 32;
    boxes.heroLabel = { y: y, h: 20 };
    y += 26;
    boxes.hero = { y: y, h: 96 };
    y += 200;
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
    boxes.footer = { x: 0, y: y, w: CARD_W, h: 228 };
    y += boxes.footer.h;
    return { W: CARD_W, H: y, pad: pad, boxes: boxes };
  }

  function paint(ctx, layout, model, links) {
    var W = layout.W;
    var boxes = layout.boxes;
    ctx.fillStyle = C.navy;
    ctx.fillRect(0, 0, W, layout.H);
    ctx.textBaseline = "top";

    if (boxes.ranch) drawRanch(ctx, boxes.ranch, model);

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

  function ancestorLine(ctx, label, name, horn, measure, width) {
    var labelFont = "700 12px Inter, sans-serif";
    var nameFont = "600 16px Inter, sans-serif";
    var nameStr = name || "—";
    var measureText = measure ? "  ·  " + measure : "";
    var hornSuffix = measure ? "" : horn || "";
    var labelW = 42;
    var gap = 8;
    ctx.font = nameFont;
    var trailing = measureText || hornSuffix;
    var trailingW = trailing ? ctx.measureText(trailing).width : 0;
    var nameBudget = Math.max(72, width - labelW - gap - trailingW);
    var nameLines = wrapLines(ctx, nameStr, nameBudget).slice(0, 2);
    if (!nameLines.length) nameLines = [nameStr];
    var firstW = ctx.measureText(nameLines[0]).width;
    var trailingOnFirst = !trailing || firstW + trailingW <= width - labelW - gap + 0.5;
    return {
      label: label,
      labelFont: labelFont,
      nameFont: nameFont,
      nameLines: nameLines,
      nameX: labelW + gap,
      trailing: trailing,
      trailingW: trailingW,
      measureText: measureText,
      firstW: firstW,
      trailingOnFirst: trailingOnFirst,
      rowW: Math.min(width, labelW + gap + firstW + (trailingOnFirst ? trailingW : 0)),
    };
  }

  function paintAncestor(ctx, x, y, width, row, great) {
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.goldSoft;
    ctx.font = row.labelFont;
    ctx.fillText(row.label, x, y + 3);
    ctx.font = row.nameFont;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(row.nameLines[0], x + row.nameX, y);
    if (row.trailingOnFirst && row.trailing) {
      ctx.fillStyle = row.measureText ? C.goldSoft : "#ffffff";
      ctx.fillText(row.trailing, x + row.nameX + row.firstW, y);
    }
    var used = 20;
    var lineShift = 0;
    if (!row.trailingOnFirst && row.trailing) {
      ctx.fillStyle = row.measureText ? C.goldSoft : "#ffffff";
      ctx.font = row.nameFont;
      ctx.fillText(row.trailing, x + row.nameX, y + 18);
      used = 38;
      lineShift = 1;
    }
    for (var i = 1; i < row.nameLines.length; i += 1) {
      ctx.fillStyle = "#ffffff";
      ctx.font = row.nameFont;
      ctx.fillText(row.nameLines[i], x + row.nameX, y + (i + lineShift) * 18);
      used = (i + lineShift + 1) * 18;
    }
    if (great) {
      ctx.fillStyle = "rgba(250,245,232,0.62)";
      ctx.font = "500 13px Inter, sans-serif";
      var greatBudget = Math.max(80, width - row.nameX);
      var greatLines = wrapLines(ctx, great, greatBudget).slice(0, 2);
      greatLines.forEach(function (line, index) {
        ctx.fillText(line, x + row.nameX, y + used + 2 + index * 16);
      });
      used += 2 + greatLines.length * 16;
    }
    return y + Math.max(used, 20) + 10;
  }

  function drawAncestorColumn(ctx, x, y, width, entries) {
    function rowsFor(budget) {
      return entries.map(function (entry) {
        return ancestorLine(ctx, entry.label, entry.name, entry.horn, entry.measure, budget);
      });
    }
    function widest(rows) {
      return rows.reduce(function (max, row) {
        return Math.max(max, row.rowW);
      }, 0);
    }
    var natural = rowsFor(width);
    var inset = Math.max(0, (width - widest(natural)) / 2);
    var rows = inset ? rowsFor(width - inset) : natural;
    var start = x + Math.max(0, (width - widest(rows)) / 2);
    var cursor = y;
    rows.forEach(function (row, index) {
      cursor = paintAncestor(ctx, start, cursor, x + width - start, row, entries[index].great);
    });
    return cursor;
  }

  function cross(left, right) {
    return [left, right].filter(Boolean).join(" × ");
  }

  function drawPedigree(ctx, box, animal) {
    var center = box.x + box.w / 2;
    ctx.fillStyle = C.goldSoft;
    ctx.font = "700 13px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("PEDIGREE", center, box.y);
    ctx.textAlign = "left";

    var y = box.y + 28;
    var gap = 80;
    var colW = Math.min(400, (box.w - gap) / 2);
    var leftX = center - (colW * 2 + gap) / 2;
    var rightX = leftX + colW + gap;
    var sireMeasure = parentMeasure(animal, "sire");
    var damMeasure = parentMeasure(animal, "dam");
    drawAncestorColumn(ctx, leftX, y, colW, [
      { label: "SIRE", name: animal.sire, horn: hornText(animal, "sire"), measure: sireMeasure, great: "" },
      {
        label: "PGS",
        name: animal.pgs,
        horn: hornText(animal, "pgs"),
        measure: "",
        great: animal.showGreats ? cross(animal.pgsSire, animal.pgsDam) : "",
      },
      {
        label: "PGD",
        name: animal.pgd,
        horn: hornText(animal, "pgd"),
        measure: "",
        great: animal.showGreats ? cross(animal.pgdSire, animal.pgdDam) : "",
      },
    ]);
    drawAncestorColumn(ctx, rightX, y, colW, [
      { label: "DAM", name: animal.dam, horn: hornText(animal, "dam"), measure: damMeasure, great: "" },
      {
        label: "MGS",
        name: animal.mgs,
        horn: hornText(animal, "mgs"),
        measure: "",
        great: animal.showGreats ? cross(animal.mgsSire, animal.mgsDam) : "",
      },
      {
        label: "MGD",
        name: animal.mgd,
        horn: hornText(animal, "mgd"),
        measure: "",
        great: animal.showGreats ? cross(animal.mgdSire, animal.mgdDam) : "",
      },
    ]);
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

  function footerLogoSize(img) {
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    if (!(iw > 0) || !(ih > 0)) return { logoW: 0, logoH: 0 };
    var logoH = 72;
    var logoW = logoH * (iw / ih);
    if (logoW > 220) {
      logoW = 220;
      logoH = logoW * (ih / iw);
    }
    return { logoW: logoW, logoH: logoH };
  }

  // Center the logo and lines on the card when they clear the QR.
  // Otherwise center them in the open space to the right of the QR.
  function footerColumn(ctx, box, qrRight, logoW) {
    var clearance = 40;
    var sidePad = 48;
    var fullCenter = box.x + box.w / 2;
    ctx.font = '700 26px "Playfair Display", Georgia, serif';
    var headlineW = ctx.measureText(TOOL_HEADLINE).width;
    var leftLimit = qrRight + clearance;
    var rightLimit = box.x + box.w - sidePad;
    var fullHalf = Math.min(fullCenter - leftLimit, rightLimit - fullCenter);
    var fullTextW = Math.max(280, fullHalf * 2);
    var markW = Math.max(logoW, headlineW);
    if (markW <= fullTextW && fullHalf > 0) {
      return { centerX: fullCenter, maxTextW: fullTextW };
    }
    var centerX = (leftLimit + rightLimit) / 2;
    return { centerX: centerX, maxTextW: Math.max(280, rightLimit - leftLimit) };
  }

  function drawFooter(ctx, box, model, links) {
    ctx.fillStyle = C.spot;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = C.gold;
    ctx.fillRect(box.x, box.y, box.w, 3);

    var qrSize = 124;
    var qrX = box.x + 44;
    var qrY = box.y + 3 + (box.h - 3 - qrSize) / 2;
    roundRect(ctx, qrX, qrY, qrSize, qrSize, 10);
    ctx.fillStyle = C.cream;
    ctx.fill();
    if (model.qr) {
      ctx.drawImage(model.qr, qrX + 8, qrY + 8, qrSize - 16, qrSize - 16);
    }
    links.push({ href: TOOL_URL, x: qrX, y: qrY, w: qrSize, h: qrSize });

    var logo = model.logo ? footerLogoSize(model.logo) : { logoW: 0, logoH: 0 };
    var column = footerColumn(ctx, box, qrX + qrSize, logo.logoW);
    ctx.font = '700 26px "Playfair Display", Georgia, serif';
    var headline = wrapLines(ctx, TOOL_HEADLINE, column.maxTextW).slice(0, 2);
    var headlineH = Math.max(32, headline.length * 32);
    ctx.font = "500 16px Inter, sans-serif";
    var cta = wrapLines(ctx, TOOL_CTA, column.maxTextW).slice(0, 3);
    var ctaH = cta.length * 22;
    var logoGap = logo.logoH ? 14 : 0;
    var stackH = logo.logoH + logoGap + headlineH + 6 + ctaH;
    var textY = box.y + 3 + Math.max(12, (box.h - 3 - stackH) / 2);

    if (model.logo && logo.logoW) {
      ctx.drawImage(model.logo, column.centerX - logo.logoW / 2, textY, logo.logoW, logo.logoH);
      textY += logo.logoH + logoGap;
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 26px "Playfair Display", Georgia, serif';
    var headlineW = 0;
    headline.forEach(function (line, index) {
      headlineW = Math.max(headlineW, ctx.measureText(line).width);
      ctx.fillText(line, column.centerX, textY + index * 32);
    });
    links.push({
      href: TOOL_URL,
      x: column.centerX - headlineW / 2,
      y: textY,
      w: headlineW,
      h: headlineH,
    });
    textY += headlineH + 6;
    ctx.fillStyle = "rgba(250,245,232,0.82)";
    ctx.font = "500 16px Inter, sans-serif";
    cta.forEach(function (line, index) {
      ctx.fillText(line, column.centerX, textY + index * 22);
    });
    ctx.textAlign = "left";
  }

  function logoIsLight(img) {
    var sample = document.createElement("canvas");
    sample.width = 16;
    sample.height = 16;
    var g = sample.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, 16, 16);
    var data = g.getImageData(0, 0, 16, 16).data;
    var light = 0;
    var opaque = 0;
    for (var i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 20) continue;
      opaque += 1;
      if ((data[i] + data[i + 1] + data[i + 2]) / 3 > 180) light += 1;
    }
    return opaque > 0 && light / opaque > 0.6;
  }

  function drawRanch(ctx, box, model) {
    var name = cleanRanchName(model.ranchName);
    if (model.ranchLogo) {
      var metrics = ranchLogoMetrics(model.ranchLogo);
      var x = (CARD_W - metrics.dw) / 2;
      var y = box.y + Math.max(0, (box.h - metrics.bandH) / 2);
      if (!metrics.light) {
        var platePadX = 18;
        roundRect(ctx, x - platePadX, y, metrics.dw + platePadX * 2, metrics.bandH, 14);
        ctx.fillStyle = C.cream;
        ctx.fill();
        ctx.drawImage(model.ranchLogo, x, y + metrics.platePadY, metrics.dw, metrics.dh);
      } else {
        ctx.drawImage(model.ranchLogo, x, y, metrics.dw, metrics.dh);
      }
      return;
    }
    if (name) {
      drawCenterText(
        ctx,
        name,
        CARD_W / 2,
        box.y + 8,
        CARD_W - 120,
        36,
        22,
        "700",
        '"Playfair Display", Georgia, serif',
        "#ffffff",
        2
      );
    }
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
      ranchLogo: ranchLogoImage,
      ranchName: cleanRanchName(ranchNameText),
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
        href: link.href || TOOL_URL,
        x: link.x * SCALE,
        y: link.y * SCALE,
        w: link.w * SCALE,
        h: link.h * SCALE,
      };
    });
    canvas.dataset.animal = model.name || "";
    canvas.dataset.mature = model.matureText;
    canvas.dataset.sire = model.animal.sire || "";
    canvas.dataset.ranch = model.ranchName || "";
    return layout;
  }

  function setShareSex(sex, silent) {
    shareSex = sex === "bull" ? "bull" : "cow";
    var cow = $("shareBtnCow");
    var bull = $("shareBtnBull");
    if (cow) cow.classList.toggle("active", shareSex === "cow");
    if (bull) bull.classList.toggle("active", shareSex === "bull");
    if (!silent) redraw();
  }

  function modalPrediction() {
    var horn = window.BlueDuckHorn;
    var dobStr = value("shareDob");
    var measStr = value("shareMeas");
    var tttRaw = value("shareTtt");
    var ttt = parseFloat(tttRaw);
    var dob = new Date(dobStr + "T12:00:00");
    var meas = new Date(measStr + "T12:00:00");
    if (!(ttt >= 5) || !dobStr || !measStr || isNaN(dob.getTime()) || isNaN(meas.getTime()) || meas < dob) {
      return window.BlueDuckPrediction;
    }
    var ageMo = horn.monthsBetween(dob, meas);
    var pct = horn.getPercentAtAge(shareSex, ageMo);
    return {
      sex: shareSex,
      sexLabel: horn.GROWTH_MODELS[shareSex].label,
      dob: dobStr,
      measDate: measStr,
      ageMonths: ageMo,
      ageLabel: horn.formatAge(ageMo),
      ttt: ttt,
      tttDisplay: tttRaw,
      pct: pct,
      multiplier: 1 / pct,
      mature: ttt / pct,
    };
  }

  function redraw() {
    var token = ++drawToken;
    var prediction = modalPrediction();
    if (!prediction) return Promise.resolve();
    return Promise.all([
      logoImage ? Promise.resolve(logoImage) : loadImage("logo-cream.png", false),
      qrImage ? Promise.resolve(qrImage) : loadImage("herd/qr-horn-predictor.png", false),
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
    ]).then(function (images) {
      if (token !== drawToken) return;
      logoImage = images[0];
      qrImage = images[1];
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

  function pdfEscape(value) {
    return String(value || "").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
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
          pdfEscape(link.href || TOOL_URL) +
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
        setStatus("PDF saved. The Horn Predictor link and QR code are clickable.");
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
    if (!value("cardName") && window.BlueDuckPrediction) {
      var seeded = window.BlueDuckPrediction;
      $("shareDob").value = seeded.dob || "";
      $("shareMeas").value = seeded.measDate || "";
      $("shareTtt").value = seeded.tttDisplay || String(seeded.ttt || "");
      setShareSex(seeded.sex, true);
    }
    redraw();
  }

  function closeShare() {
    $("shareModal").hidden = true;
    document.body.style.overflow = "";
  }

  function usePhotoFile(file) {
    if (!file || file.type.indexOf("image/") !== 0) {
      setStatus("Choose a photo file.");
      return;
    }
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    uploadedUrl = URL.createObjectURL(file);
    loadImage(uploadedUrl, false).then(function (img) {
      subjectPhoto = img;
      setStatus("Using the photo you added.");
      redraw();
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
    var applyTape = $("applyTape");
    if (applyTape) {
      applyTape.addEventListener("click", function () {
        if (applyTape.dataset.date) $("shareMeas").value = applyTape.dataset.date;
        if (applyTape.dataset.inches) $("shareTtt").value = applyTape.dataset.inches;
        setStatus("Using the Hired Hand tape. The card updated.");
        redraw();
      });
    }
    $("hhLoad").addEventListener("click", loadHiredHand);
    $("hhLink").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        loadHiredHand();
      }
    });
    $("downloadPng").addEventListener("click", downloadPng);
    $("downloadPdf").addEventListener("click", downloadPdf);
    $("nativeShare").addEventListener("click", nativeShare);
    ["cardName", "pedSire", "pedDam", "pedPgs", "pedPgd", "pedMgs", "pedMgd", "shareDob", "shareMeas", "shareTtt"].forEach(function (id) {
      $(id).addEventListener("input", function () {
        redraw();
      });
    });
    $("shareBtnCow").addEventListener("click", function () { setShareSex("cow"); });
    $("shareBtnBull").addEventListener("click", function () { setShareSex("bull"); });
    $("photoFile").addEventListener("change", function () {
      var file = $("photoFile").files && $("photoFile").files[0];
      if (file) usePhotoFile(file);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire);
  } else {
    wire();
  }
})();
