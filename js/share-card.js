/*
 * Draw the horn-projection share card on a canvas and export it as a
 * PNG or a single-page PDF. Photos are drawn only from same-origin
 * images (the farm logo, or a blob the page fetched/uploaded) so the
 * canvas stays exportable.
 */
(function (factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  var root = typeof globalThis !== "undefined" ? globalThis : window;
  root.ShareCard = api;
})(function () {
  var WIDTH = 1080;
  var MARGIN = 40;
  var PANEL_W = WIDTH - MARGIN * 2;
  var C = {
    navy: "#0e1f38",
    navyLight: "#1b3557",
    gold: "#c89b3c",
    goldSoft: "#e6cf94",
    cream: "#faf5e8",
    white: "#ffffff",
    ink: "#2f3a4a",
    muted: "#6b6a66",
    line: "#e5dfd0",
    wash: "#f4e7c4"
  };
  var SERIF = '"Playfair Display", Georgia, "Times New Roman", serif';
  var SANS = 'Inter, "Segoe UI", system-ui, sans-serif';

  function setFont(ctx, weight, size, family) {
    ctx.font = weight + " " + size + "px " + family;
  }

  function ellipsize(ctx, text, maxWidth) {
    var value = String(text || "");
    if (ctx.measureText(value).width <= maxWidth) return value;
    var cut = value;
    while (cut.length > 1 && ctx.measureText(cut + "…").width > maxWidth) {
      cut = cut.slice(0, -1);
    }
    return cut + "…";
  }

  function wrapText(ctx, text, maxWidth, maxLines) {
    var words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    var lines = [];
    var current = words[0];
    for (var i = 1; i < words.length; i++) {
      var trial = current + " " + words[i];
      if (ctx.measureText(trial).width <= maxWidth) {
        current = trial;
        continue;
      }
      lines.push(ellipsize(ctx, current, maxWidth));
      current = words[i];
      if (lines.length === maxLines - 1) {
        lines.push(ellipsize(ctx, words.slice(i).join(" "), maxWidth));
        return lines;
      }
    }
    lines.push(ellipsize(ctx, current, maxWidth));
    return lines.slice(0, maxLines);
  }

  function fillTracked(ctx, text, x, y, tracking) {
    var chars = Array.from(String(text || ""));
    if (!chars.length) return 0;
    var widths = chars.map(function (ch) { return ctx.measureText(ch).width; });
    var total = widths.reduce(function (sum, w) { return sum + w; }, 0) + tracking * Math.max(0, chars.length - 1);
    var cursor = x - total / 2;
    chars.forEach(function (ch, i) {
      ctx.fillText(ch, cursor, y);
      cursor += widths[i] + tracking;
    });
    return total;
  }

  function fillCenter(ctx, text, cx, y) {
    ctx.fillText(text, cx - ctx.measureText(text).width / 2, y);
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

  function creamPanel(ctx, x, y, w, h) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 18);
    ctx.fillStyle = C.cream;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = C.gold;
    ctx.fillRect(x, y, w, 5);
    ctx.restore();
  }

  function drawRule(ctx, cx, y) {
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx - 120, y);
    ctx.lineTo(cx - 12, y);
    ctx.moveTo(cx + 12, y);
    ctx.lineTo(cx + 120, y);
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = C.gold;
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.restore();
  }

  function drawCover(ctx, img, x, y, w, h, radius) {
    var scale = Math.max(w / img.width, h / img.height);
    var dw = img.width * scale;
    var dh = img.height * scale;
    ctx.save();
    roundRect(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
    ctx.save();
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.gold;
    roundRect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, radius);
    ctx.stroke();
    ctx.restore();
  }

  function pedigreeBlocks(model) {
    var ped = model.pedigree || {};
    var blocks = [];
    [
      ["Sire", ped.sire, [["PGS", ped.pgs], ["PGD", ped.pgd]]],
      ["Dam", ped.dam, [["MGS", ped.mgs], ["MGD", ped.mgd]]]
    ].forEach(function (spec) {
      var grands = spec[2].filter(function (row) { return row[1]; });
      if (!spec[1] && !grands.length) return;
      blocks.push({ role: spec[0], name: spec[1] || "", grands: grands });
    });
    return blocks;
  }

  function recordedLines(model) {
    return (model.recorded || []).map(function (line) { return String(line || "").trim(); }).filter(Boolean).slice(0, 4);
  }

  function niceMax(value) {
    var step = value > 80 ? 20 : 10;
    return Math.max(step, Math.ceil((value * 1.08) / step) * step);
  }

  function layoutCard(ctx, model) {
    var title = model.animalName || model.sexLabel || "Horn projection";
    var metaParts = [];
    if (model.animalName) metaParts.push(model.sexLabel);
    if (model.ageLabel) metaParts.push(model.ageLabel);
    if (model.dobLabel) metaParts.push("Born " + model.dobLabel);
    var meta = metaParts.filter(Boolean).join("   ·   ");

    setFont(ctx, 700, 46, SERIF);
    var nameLines = wrapText(ctx, title, 960, 2);
    setFont(ctx, 600, 18, SANS);
    var metaLines = meta ? wrapText(ctx, meta, 960, 2) : [];
    var logoH = model.logo ? 148 : 0;
    var headerH = 34 + logoH + (logoH ? 10 : 0) + 20 + 18 + nameLines.length * 54 + (metaLines.length ? 10 + metaLines.length * 26 : 0) + 26;

    var photoSize = model.photo ? 268 : 0;
    var textW = PANEL_W - 56 - (photoSize ? photoSize + 28 : 0);
    var numberSize = model.photo ? 78 : 92;
    setFont(ctx, 700, numberSize, SERIF);
    while (numberSize > 52 && ctx.measureText(model.matureLabel || "0").width > textW - 64) {
      numberSize -= 4;
      setFont(ctx, 700, numberSize, SERIF);
    }
    var textBlock = 18 + 10 + numberSize + 8 + 28 + 16 + 74;
    var heroInner = Math.max(textBlock, photoSize);
    var heroH = 24 + heroInner + 24;

    var chartH = model.curve && model.curve.length ? 318 : 0;
    var milestones = model.milestones || [];
    var half = milestones.length ? Math.ceil(milestones.length / 2) : 0;
    var mileH = milestones.length ? 22 + 26 + 12 + half * 36 + 28 : 0;

    setFont(ctx, 700, 24, SERIF);
    var blocks = pedigreeBlocks(model);
    var pedH = 0;
    var pedLayout = [];
    if (blocks.length) {
      pedH = 22 + 28 + 8;
      blocks.forEach(function (block, index) {
        var nameLinesForBlock = wrapText(ctx, block.name, PANEL_W - 96, 2);
        var h = 18 + nameLinesForBlock.length * 30 + block.grands.length * 26 + (index < blocks.length - 1 ? 16 : 0);
        pedLayout.push({ block: block, nameLines: nameLinesForBlock, height: h });
        pedH += h;
      });
      pedH += 20;
    }

    setFont(ctx, 600, 18, SANS);
    var recorded = recordedLines(model).map(function (line) {
      return ellipsize(ctx, line, PANEL_W - 96);
    });
    var recordedH = recorded.length ? 22 + 26 + 8 + recorded.length * 28 + 18 : 0;

    setFont(ctx, 500, 15, SANS);
    var disclaimerLines = wrapText(ctx, model.disclaimer || "", 880, 2);
    var footerH = 22 + 16 + 24 + 22 + 20 + disclaimerLines.length * 22 + 26;

    var gap = 16;
    var y = 0;
    var header = { y: y, h: headerH, nameLines: nameLines, metaLines: metaLines };
    y += headerH;
    var hero = { y: y + gap, h: heroH, photoSize: photoSize, textW: textW, numberSize: numberSize };
    y = hero.y + hero.h;
    var chart = { y: chartH ? y + gap : y, h: chartH };
    y = chart.y + chart.h;
    var miles = { y: mileH ? y + gap : y, h: mileH, half: half };
    y = miles.y + miles.h;
    var pedigree = { y: pedH ? y + gap : y, h: pedH, blocks: pedLayout };
    y = pedigree.y + pedigree.h;
    var ranch = { y: recordedH ? y + gap : y, h: recordedH, lines: recorded };
    y = ranch.y + ranch.h;
    var footer = { y: y, h: footerH, lines: disclaimerLines };

    var photo = null;
    if (photoSize) {
      photo = {
        x: MARGIN + 28,
        y: hero.y + 24 + Math.max(0, (heroInner - photoSize) / 2),
        w: photoSize,
        h: photoSize
      };
    }

    return {
      width: WIDTH,
      height: footer.y + footer.h,
      header: header,
      hero: hero,
      chart: chart,
      miles: miles,
      pedigree: pedigree,
      ranch: ranch,
      footer: footer,
      photo: photo
    };
  }

  function paintHeader(ctx, model, layout) {
    var header = layout.header;
    var cx = WIDTH / 2;
    var y = header.y + 34;
    if (model.logo) {
      var logoW = 214;
      var logoH = 148;
      ctx.drawImage(model.logo, cx - logoW / 2, y, logoW, logoH);
      y += logoH + 10;
    }
    drawRule(ctx, cx, y + 6);
    y += 20 + 12;
    setFont(ctx, 700, 46, SERIF);
    ctx.fillStyle = C.white;
    ctx.textBaseline = "top";
    header.nameLines.forEach(function (line) {
      fillCenter(ctx, line, cx, y);
      y += 54;
    });
    if (header.metaLines.length) {
      y += 10;
      setFont(ctx, 600, 18, SANS);
      ctx.fillStyle = C.goldSoft;
      header.metaLines.forEach(function (line) {
        fillCenter(ctx, line, cx, y);
        y += 26;
      });
    }
  }

  function paintHero(ctx, model, layout) {
    var hero = layout.hero;
    creamPanel(ctx, MARGIN, hero.y, PANEL_W, hero.h);
    var innerTop = hero.y + 24;
    var textX = MARGIN + 28 + (hero.photoSize ? hero.photoSize + 28 : 0);
    var textW = hero.textW;
    var cx = textX + textW / 2;
    if (layout.photo && model.photo) {
      drawCover(ctx, model.photo, layout.photo.x, layout.photo.y, layout.photo.w, layout.photo.h, 16);
    }
    var y = innerTop + Math.max(0, (Math.max(hero.photoSize, 0) - (18 + 10 + hero.numberSize + 8 + 28 + 16 + 74)) / 2);
    if (!layout.photo) y = innerTop;
    ctx.textBaseline = "top";
    setFont(ctx, 700, 13, SANS);
    ctx.fillStyle = C.gold;
    fillTracked(ctx, "PROJECTED MATURE TIP-TO-TIP", cx, y, 1.6);
    y += 18 + 10;
    setFont(ctx, 700, hero.numberSize, SERIF);
    ctx.fillStyle = C.navy;
    var numberW = ctx.measureText(model.matureLabel).width;
    setFont(ctx, 600, 22, SANS);
    var unitW = ctx.measureText("in").width;
    var start = cx - (numberW + 10 + unitW) / 2;
    setFont(ctx, 700, hero.numberSize, SERIF);
    ctx.fillStyle = C.navy;
    ctx.fillText(model.matureLabel, start, y);
    setFont(ctx, 600, 22, SANS);
    ctx.fillStyle = C.muted;
    ctx.fillText("in", start + numberW + 10, y + hero.numberSize - 32);
    y += hero.numberSize + 8;
    setFont(ctx, 600, 16, SANS);
    ctx.fillStyle = C.ink;
    var measured = "Measured " + model.tttLabel + "\" at " + model.ageLabel;
    fillCenter(ctx, ellipsize(ctx, measured, textW), cx, y);
    y += 28 + 16;
    var stats = [
      [model.pctLabel, "of mature"],
      [model.multiplierLabel, "multiplier"],
      [model.leftLabel, "still to grow"]
    ];
    var gap = 8;
    var boxW = (textW - gap * 2) / 3;
    stats.forEach(function (stat, i) {
      var x = textX + i * (boxW + gap);
      roundRect(ctx, x, y, boxW, 74, 12);
      ctx.fillStyle = "#f4f1ea";
      ctx.fill();
      setFont(ctx, 700, 20, SERIF);
      ctx.fillStyle = C.navy;
      fillCenter(ctx, ellipsize(ctx, stat[0], boxW - 12), x + boxW / 2, y + 12);
      setFont(ctx, 700, 11, SANS);
      ctx.fillStyle = C.muted;
      fillTracked(ctx, stat[1].toUpperCase(), x + boxW / 2, y + 44, 0.6);
    });
  }

  function paintChart(ctx, model, layout) {
    if (!layout.chart.h) return;
    var box = layout.chart;
    creamPanel(ctx, MARGIN, box.y, PANEL_W, box.h);
    ctx.textBaseline = "top";
    setFont(ctx, 700, 22, SERIF);
    ctx.fillStyle = C.navy;
    ctx.fillText("Growth curve", MARGIN + 28, box.y + 22);
    setFont(ctx, 600, 13, SANS);
    ctx.fillStyle = C.muted;
    ctx.fillText("Predicted tip-to-tip", MARGIN + 28, box.y + 50);

    var plot = { x: MARGIN + 78, y: box.y + 84, w: PANEL_W - 78 - 36, h: 176 };
    var maxIn = niceMax(Math.max(model.mature || 0, model.ttt || 0, 10));
    var maxAge = 180;
    function xAt(months) { return plot.x + (months / maxAge) * plot.w; }
    function yAt(inches) { return plot.y + plot.h - (Math.max(0, inches) / maxIn) * plot.h; }

    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.w, plot.h);
    ctx.clip();
    ctx.strokeStyle = "#efe8d6";
    ctx.lineWidth = 1;
    ctx.fillStyle = C.muted;
    setFont(ctx, 600, 12, SANS);
    for (var tick = 0; tick <= maxIn; tick += (maxIn > 80 ? 20 : 10)) {
      var gy = yAt(tick);
      ctx.beginPath();
      ctx.moveTo(plot.x, gy);
      ctx.lineTo(plot.x + plot.w, gy);
      ctx.stroke();
    }
    var curve = model.curve || [];
    if (curve.length) {
      ctx.beginPath();
      curve.forEach(function (point, index) {
        var px = xAt(point.months);
        var py = yAt(point.inches);
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.lineTo(xAt(curve[curve.length - 1].months), plot.y + plot.h);
      ctx.lineTo(xAt(curve[0].months), plot.y + plot.h);
      ctx.closePath();
      ctx.fillStyle = "rgba(200, 155, 60, 0.20)";
      ctx.fill();

      ctx.beginPath();
      curve.forEach(function (point, index) {
        var px = xAt(point.months);
        var py = yAt(point.inches);
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = C.navy;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = C.muted;
    setFont(ctx, 600, 12, SANS);
    ctx.textBaseline = "middle";
    for (var label = 0; label <= maxIn; label += (maxIn > 80 ? 20 : 10)) {
      ctx.fillText(String(label), MARGIN + 28, yAt(label));
    }
    ctx.textBaseline = "top";
    [["0", 0], ["5y", 60], ["10y", 120], ["15y", 180]].forEach(function (mark) {
      var lx = xAt(mark[1]);
      var tw = ctx.measureText(mark[0]).width;
      ctx.fillText(mark[0], Math.min(plot.x + plot.w - tw, Math.max(plot.x, lx - tw / 2)), plot.y + plot.h + 8);
    });

    var age = Math.max(0, Math.min(maxAge, model.ageMonths || 0));
    var dotX = xAt(age);
    var dotY = yAt(model.ttt || 0);
    ctx.beginPath();
    ctx.arc(dotX, dotY, 7, 0, Math.PI * 2);
    ctx.fillStyle = C.white;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.gold;
    ctx.stroke();
    setFont(ctx, 700, 13, SANS);
    var now = (model.tttLabel || "") + "\" now";
    var nowW = ctx.measureText(now).width;
    var pillW = nowW + 16;
    var pillH = 22;
    var pillX = dotX - pillW / 2;
    var pillY = dotY - 18 - pillH;
    if (pillX < plot.x + 4) pillX = plot.x + 4;
    if (pillX + pillW > plot.x + plot.w - 4) pillX = plot.x + plot.w - 4 - pillW;
    if (pillY < plot.y + 4) pillY = dotY + 14;
    roundRect(ctx, pillX, pillY, pillW, pillH, 11);
    ctx.fillStyle = "#fffdf8";
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = C.gold;
    ctx.stroke();
    ctx.fillStyle = C.navy;
    ctx.textBaseline = "middle";
    ctx.fillText(now, pillX + 8, pillY + pillH / 2);
    ctx.textBaseline = "top";
  }

  function paintMilestones(ctx, model, layout) {
    if (!layout.miles.h) return;
    var box = layout.miles;
    creamPanel(ctx, MARGIN, box.y, PANEL_W, box.h);
    ctx.textBaseline = "top";
    setFont(ctx, 700, 22, SERIF);
    ctx.fillStyle = C.navy;
    ctx.fillText("Milestones", MARGIN + 28, box.y + 20);

    var rows = model.milestones || [];
    var left = rows.slice(0, box.half);
    var right = rows.slice(box.half);
    var colGap = 18;
    var colW = (PANEL_W - 56 - colGap) / 2;
    var top = box.y + 58;

    function paintColumn(items, x) {
      ctx.textBaseline = "middle";
      setFont(ctx, 700, 11, SANS);
      ctx.fillStyle = C.muted;
      var headerY = top + 8;
      ctx.fillText("AGE", x, headerY);
      ctx.fillText("%", x + 118, headerY);
      ctx.fillText("HORN", x + 210, headerY);
      ctx.fillText("LEFT", x + 330, headerY);
      items.forEach(function (row, index) {
        var ry = top + 22 + index * 36;
        if (row.closest) {
          roundRect(ctx, x - 8, ry, colW - 8, 32, 8);
          ctx.fillStyle = C.wash;
          ctx.fill();
        }
        setFont(ctx, row.closest ? 700 : 600, 15, SANS);
        ctx.fillStyle = C.navy;
        var ty = ry + 16;
        ctx.fillText(row.label, x, ty);
        ctx.fillText(row.pctLabel, x + 118, ty);
        ctx.fillText(row.hornLabel, x + 210, ty);
        ctx.fillStyle = row.closest ? "#8a6a16" : C.muted;
        ctx.fillText(row.leftLabel, x + 330, ty);
      });
    }

    paintColumn(left, MARGIN + 28);
    paintColumn(right, MARGIN + 28 + colW + colGap);
  }

  function paintPedigree(ctx, model, layout) {
    if (!layout.pedigree.h) return;
    var box = layout.pedigree;
    roundRect(ctx, MARGIN, box.y, PANEL_W, box.h, 18);
    ctx.fillStyle = C.navyLight;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = C.gold;
    ctx.stroke();
    ctx.textBaseline = "top";
    setFont(ctx, 700, 13, SANS);
    ctx.fillStyle = C.goldSoft;
    fillTracked(ctx, "PEDIGREE", WIDTH / 2, box.y + 20, 2.2);
    var y = box.y + 52;
    box.blocks.forEach(function (item) {
      setFont(ctx, 700, 12, SANS);
      ctx.fillStyle = C.gold;
      ctx.fillText(item.block.role.toUpperCase(), MARGIN + 28, y);
      y += 18;
      setFont(ctx, 700, 24, SERIF);
      ctx.fillStyle = C.white;
      item.nameLines.forEach(function (line) {
        ctx.fillText(line, MARGIN + 28, y);
        y += 30;
      });
      item.block.grands.forEach(function (grand) {
        setFont(ctx, 700, 12, SANS);
        ctx.fillStyle = C.goldSoft;
        ctx.fillText(grand[0], MARGIN + 28, y + 3);
        setFont(ctx, 600, 16, SANS);
        ctx.fillStyle = C.cream;
        ctx.fillText(ellipsize(ctx, grand[1], PANEL_W - 140), MARGIN + 78, y);
        y += 26;
      });
      y += 16;
    });
  }

  function paintRanch(ctx, model, layout) {
    if (!layout.ranch.h) return;
    var box = layout.ranch;
    creamPanel(ctx, MARGIN, box.y, PANEL_W, box.h);
    ctx.textBaseline = "top";
    setFont(ctx, 700, 22, SERIF);
    ctx.fillStyle = C.navy;
    ctx.fillText("Ranch measurements", MARGIN + 28, box.y + 20);
    setFont(ctx, 600, 18, SANS);
    ctx.fillStyle = C.ink;
    box.lines.forEach(function (line, index) {
      ctx.fillText(line, MARGIN + 28, box.y + 58 + index * 28);
    });
  }

  function paintFooter(ctx, model, layout) {
    var box = layout.footer;
    var cx = WIDTH / 2;
    var y = box.y + 22;
    drawRule(ctx, cx, y);
    y += 20;
    ctx.textBaseline = "top";
    setFont(ctx, 700, 18, SERIF);
    ctx.fillStyle = C.cream;
    fillCenter(ctx, "Blue Duck Farm", cx, y);
    y += 26;
    setFont(ctx, 600, 14, SANS);
    ctx.fillStyle = C.goldSoft;
    fillCenter(ctx, "blueduckfarmtx.com", cx, y);
    y += 22;
    if (model.versionLabel) {
      fillCenter(ctx, model.versionLabel, cx, y);
      y += 22;
    }
    setFont(ctx, 500, 15, SANS);
    ctx.fillStyle = "rgba(250, 245, 232, 0.72)";
    box.lines.forEach(function (line) {
      fillCenter(ctx, line, cx, y);
      y += 20;
    });
  }

  function paintCard(ctx, model, layout) {
    ctx.clearRect(0, 0, layout.width, layout.height);
    ctx.fillStyle = C.navy;
    ctx.fillRect(0, 0, layout.width, layout.height);
    paintHeader(ctx, model, layout);
    paintHero(ctx, model, layout);
    paintChart(ctx, model, layout);
    paintMilestones(ctx, model, layout);
    paintPedigree(ctx, model, layout);
    paintRanch(ctx, model, layout);
    paintFooter(ctx, model, layout);
  }

  async function ensureFonts() {
    if (!document.fonts || !document.fonts.load) return;
    try {
      await Promise.all([
        document.fonts.load('700 46px "Playfair Display"'),
        document.fonts.load('700 78px "Playfair Display"'),
        document.fonts.load('600 18px Inter'),
        document.fonts.load('700 13px Inter'),
        document.fonts.ready
      ]);
    } catch (err) {
      /* Fall back to Georgia and system sans if the webfonts are blocked. */
    }
  }

  async function render(canvas, model) {
    await ensureFonts();
    var measureCtx = canvas.getContext("2d", { willReadFrequently: true });
    measureCtx.setTransform(1, 0, 0, 1, 0, 0);
    var layout = layoutCard(measureCtx, model || {});
    var scale = 2;
    canvas.width = Math.round(layout.width * scale);
    canvas.height = Math.round(layout.height * scale);
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    paintCard(ctx, model || {}, layout);
    canvas.dataset.photoDrawn = model && model.photo ? "1" : "0";
    canvas.dataset.photoRect = layout.photo ? JSON.stringify(layout.photo) : "";
    canvas.dataset.mature = model && model.matureLabel ? model.matureLabel : "";
    canvas.dataset.sex = model && model.sexLabel ? model.sexLabel : "";
    canvas.dataset.animalName = model && model.animalName ? model.animalName : "";
    canvas.dataset.cardWidth = String(layout.width);
    canvas.dataset.cardHeight = String(layout.height);
    return layout;
  }

  function toPngBlob(canvas) {
    return new Promise(function (resolve, reject) {
      try {
        canvas.toBlob(function (blob) {
          if (!blob) {
            reject(new Error("The image could not be exported. Upload the photo in the share panel instead of linking it."));
            return;
          }
          resolve(blob);
        }, "image/png");
      } catch (err) {
        reject(new Error("The image could not be exported. Upload the photo in the share panel instead of linking it."));
      }
    });
  }

  async function zlibDeflate(bytes) {
    var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function concat(chunks) {
    var total = chunks.reduce(function (sum, chunk) { return sum + chunk.length; }, 0);
    var out = new Uint8Array(total);
    var offset = 0;
    chunks.forEach(function (chunk) {
      out.set(chunk, offset);
      offset += chunk.length;
    });
    return out;
  }

  async function toPdfBlob(canvas) {
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    var w = canvas.width;
    var h = canvas.height;
    var image = ctx.getImageData(0, 0, w, h);
    var rgb = new Uint8Array(w * h * 3);
    var src = image.data;
    for (var i = 0, j = 0; i < src.length; i += 4, j += 3) {
      var alpha = src[i + 3] / 255;
      rgb[j] = Math.round(src[i] * alpha + 14 * (1 - alpha));
      rgb[j + 1] = Math.round(src[i + 1] * alpha + 31 * (1 - alpha));
      rgb[j + 2] = Math.round(src[i + 2] * alpha + 56 * (1 - alpha));
    }
    var filter = "";
    var data = rgb;
    if (typeof CompressionStream === "function") {
      data = await zlibDeflate(rgb);
      filter = "/Filter /FlateDecode ";
    }
    var pageW = 612;
    var pageH = Math.round((612 * h / w) * 100) / 100;
    var content = "q\n" + pageW + " 0 0 " + pageH + " 0 0 cm\n/Im Do\nQ\n";
    var encoder = new TextEncoder();
    var chunks = [];
    function push(part) {
      chunks.push(typeof part === "string" ? encoder.encode(part) : part);
    }
    function size() {
      return chunks.reduce(function (sum, chunk) { return sum + chunk.length; }, 0);
    }
    var offsets = [0];
    push("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
    function begin(id) {
      offsets[id] = size();
      push(id + " 0 obj\n");
    }
    begin(1);
    push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    begin(2);
    push("<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n");
    begin(3);
    push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageW + " " + pageH + "] /Contents 4 0 R /Resources << /XObject << /Im 5 0 R >> >> >>\nendobj\n");
    var contentBytes = encoder.encode(content);
    begin(4);
    push("<< /Length " + contentBytes.length + " >>\nstream\n");
    push(contentBytes);
    push("\nendstream\nendobj\n");
    begin(5);
    push("<< /Type /XObject /Subtype /Image /Width " + w + " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 " + filter + "/Length " + data.length + " >>\nstream\n");
    push(data);
    push("\nendstream\nendobj\n");
    begin(6);
    push("<< /Title (Horn projection) /Producer (Blue Duck Farm Horn Prediction Tool) >>\nendobj\n");
    var xrefAt = size();
    var xref = "xref\n0 7\n0000000000 65535 f \n";
    for (var id = 1; id <= 6; id++) {
      xref += String(offsets[id]).padStart(10, "0") + " 00000 n \n";
    }
    xref += "trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n" + xrefAt + "\n%%EOF\n";
    push(xref);
    return new Blob([concat(chunks)], { type: "application/pdf" });
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  return {
    render: render,
    toPngBlob: toPngBlob,
    toPdfBlob: toPdfBlob,
    downloadBlob: downloadBlob
  };
});
