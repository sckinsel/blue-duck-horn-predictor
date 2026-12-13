/* Hired Hand public animal pages (AMS).
   Turns animal HTML, a ranch sitemap, or a herd listing into names,
   photos, dates, tip-to-tip rows, and a 2- or 3-generation pedigree.
   No network calls — the page and the optional worker both use this. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HiredHandParse = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var FARM = "https://www.blueduckfarmtx.com";

  function decodeEntities(value) {
    return String(value || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&#(\d+);/g, function (_, n) {
        var code = Number(n);
        return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
      })
      .replace(/&#x([0-9a-f]+);/gi, function (_, n) {
        var code = parseInt(n, 16);
        return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
      });
  }

  function stripTags(html) {
    return decodeEntities(String(html || "").replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
  }

  function absUrl(value, base) {
    if (!value) return "";
    try {
      return new URL(value, base || FARM).toString();
    } catch (err) {
      return value;
    }
  }

  function searchKey(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "")
      .toLowerCase();
  }

  function matchesQuery(name, query) {
    var q = String(query || "").trim();
    if (!q) return false;
    var nameKey = searchKey(name);
    var words = q.split(/\s+/).map(searchKey).filter(Boolean);
    if (!words.length) return false;
    return words.every(function (word) {
      return nameKey.indexOf(word) !== -1;
    });
  }

  function parseUsDate(value) {
    var match = String(value || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!match) return "";
    return match[3] + "-" + match[1].padStart(2, "0") + "-" + match[2].padStart(2, "0");
  }

  function predictorSex(label) {
    var text = String(label || "").trim().toLowerCase();
    if (!text) return "";
    if (text.charAt(0) === "f" || text.indexOf("cow") !== -1 || text.indexOf("heifer") !== -1) return "cow";
    if (text.charAt(0) === "m" || text.indexOf("bull") !== -1) return "bull";
    return "";
  }

  function splitHorn(text) {
    var cleaned = String(text || "").replace(/\s+/g, " ").trim();
    var match = cleaned.match(/^(.*?)(?:\s*[|(]?\s*)(\d{2,3}(?:\.\d+)?)\s*(?:″|"|''|in\b)\s*(?:ttt|t2t|tip(?:\s*to\s*tip)?)?\s*$/i);
    if (!match) return { name: cleaned, horn: "" };
    var name = match[1].replace(/[\s,(|]+$/g, "").trim();
    if (!name) return { name: cleaned, horn: "" };
    return { name: name, horn: match[2] };
  }

  function valueForLabel(html, label) {
    var re = new RegExp("fieldLabel[^>]*>\\s*" + label + "\\s*:?\\s*</span>([\\s\\S]{0,900})", "i");
    var match = html.match(re);
    if (!match) return "";
    var column = match[1].match(/<div class="t-col[^"]*">\s*([\s\S]*?)<\/div>/i);
    return stripTags(column ? column[1] : match[1]).slice(0, 400);
  }

  function tableGrid(tableHtml) {
    var rows = [];
    var trMatch = tableHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
    var pending = [];
    trMatch.forEach(function (tr) {
      var cells = [];
      var tds = tr.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) || [];
      var col = 0;
      function occupy() {
        while (pending[col] && pending[col].left > 0) {
          cells[col] = pending[col].text;
          pending[col].left -= 1;
          col += 1;
        }
      }
      tds.forEach(function (td) {
        occupy();
        var attrs = (td.match(/^<td\b([^>]*)>/i) || ["", ""])[1];
        var rowspan = Number((attrs.match(/rowspan\s*=\s*"?(\d+)/i) || [])[1] || 1);
        var inner = td.replace(/^<td\b[^>]*>/i, "").replace(/<\/td>$/i, "");
        var text = stripTags(inner);
        cells[col] = text;
        if (rowspan > 1) pending[col] = { text: text, left: rowspan - 1 };
        col += 1;
      });
      occupy();
      rows.push(cells);
    });
    return rows;
  }

  function nameColumns(grid) {
    var width = 0;
    grid.forEach(function (row) {
      width = Math.max(width, row.length);
    });
    var cols = [];
    for (var c = 0; c < width; c += 1) {
      var any = grid.some(function (row) {
        return row[c] && /[A-Za-z0-9]/.test(row[c]);
      });
      if (any) cols.push(c);
    }
    return cols;
  }

  function cell(grid, row, col) {
    if (!grid[row] || col == null) return "";
    return grid[row][col] || "";
  }

  function pedigreeFromTable(html) {
    var table = html.match(/<table\b[^>]*\bid=["']pedigree["'][^>]*>[\s\S]*?<\/table>/i);
    var empty = {
      animal: "",
      sire: "",
      dam: "",
      pgs: "",
      pgd: "",
      mgs: "",
      mgd: "",
      pgsSire: "",
      pgsDam: "",
      pgdSire: "",
      pgdDam: "",
      mgsSire: "",
      mgsDam: "",
      mgdSire: "",
      mgdDam: "",
    };
    if (!table) return empty;
    var grid = tableGrid(table[0]);
    if (!grid.length) return empty;
    var cols = nameColumns(grid);
    var rows = grid.length;
    var mid = Math.floor(rows / 2);
    var quarter = Math.floor(rows / 4) || 1;
    var animalCol = cols[0];
    var parentCol = cols[1];
    var grandCol = cols[2];
    var greatCol = cols[3];
    return {
      animal: cell(grid, 0, animalCol),
      sire: cell(grid, 0, parentCol),
      dam: cell(grid, mid, parentCol),
      pgs: cell(grid, 0, grandCol),
      pgd: cell(grid, quarter, grandCol),
      mgs: cell(grid, mid, grandCol),
      mgd: cell(grid, mid + quarter, grandCol),
      pgsSire: cell(grid, 0, greatCol),
      pgsDam: cell(grid, 1, greatCol),
      pgdSire: cell(grid, quarter, greatCol),
      pgdDam: cell(grid, quarter + 1, greatCol),
      mgsSire: cell(grid, mid, greatCol),
      mgsDam: cell(grid, mid + 1, greatCol),
      mgdSire: cell(grid, mid + quarter, greatCol),
      mgdDam: cell(grid, mid + quarter + 1, greatCol),
    };
  }

  function parentsFromSireDam(html) {
    var block = html.match(/id="[^"]*tcolSireDam"[^>]*>([\s\S]*?)<\/div>/i);
    if (!block) return { sire: "", dam: "" };
    var names = [];
    var re = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
    var match;
    while ((match = re.exec(block[1]))) {
      var name = stripTags(match[1]);
      if (name) names.push(name);
    }
    return { sire: names[0] || "", dam: names[1] || "" };
  }

  function measurementsFrom(html) {
    var rows = [];
    var re = /<td>\s*([^<]+?)\s*<\/td>\s*<td>\s*([\d.]+)\s*<\/td>\s*<td>\s*([^<]+?)\s*<\/td>/gi;
    var match;
    while ((match = re.exec(html))) {
      var type = stripTags(match[1]);
      var inches = Number(match[2]);
      var dateDisplay = stripTags(match[3]);
      if (!type || !isFinite(inches)) continue;
      rows.push({
        type: type,
        inches: inches,
        dateDisplay: dateDisplay,
        date: parseUsDate(dateDisplay),
      });
    }
    return rows;
  }

  function latestTip(measurements) {
    var tips = measurements.filter(function (row) {
      return /tip\s*to\s*tip/i.test(row.type);
    });
    tips.sort(function (a, b) {
      return String(b.date).localeCompare(String(a.date));
    });
    return tips[0] || null;
  }

  function photoFrom(html, pageUrl) {
    var patterns = [
      /\bsrc="([^"]+)"[^>]*id="[^"]*AnimalDetail_imgAnimal"/i,
      /id="[^"]*AnimalDetail_imgAnimal"[^>]*\bsrc="([^"]+)"/i,
      /\bsrc='([^']+)'[^>]*id='[^']*AnimalDetail_imgAnimal'/i,
    ];
    for (var i = 0; i < patterns.length; i += 1) {
      var match = html.match(patterns[i]);
      if (match) return absUrl(decodeEntities(match[1]), pageUrl);
    }
    return "";
  }

  function nameFrom(html) {
    var heading = html.match(/<h2\b[^>]*class="[^"]*PageHeadingTitle[^"]*"[^>]*>([\s\S]*?)<\/h2>/i);
    if (heading) {
      var text = stripTags(heading[1]);
      if (text) return text;
    }
    var title = html.match(/<title>([\s\S]*?)<\/title>/i);
    return title ? stripTags(title[1]) : "";
  }

  function animalIdFrom(pageUrl) {
    try {
      return new URL(pageUrl, FARM).searchParams.get("AnimalID") || "";
    } catch (err) {
      return "";
    }
  }

  function assignAncestor(target, horns, key, raw) {
    var parts = splitHorn(raw);
    target[key] = parts.name;
    if (parts.horn) horns[key] = parts.horn;
  }

  function roundInches(value) {
    var n = Number(value);
    if (!isFinite(n)) return null;
    return Math.round(n * 10000) / 10000;
  }

  function tableRichGrid(tableHtml) {
    var rows = [];
    var trMatch = tableHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
    var pending = [];
    trMatch.forEach(function (tr) {
      var cells = [];
      var tds = tr.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) || [];
      var col = 0;
      function occupy() {
        while (pending[col] && pending[col].left > 0) {
          cells[col] = { text: pending[col].text, html: pending[col].html };
          pending[col].left -= 1;
          col += 1;
        }
      }
      tds.forEach(function (td) {
        occupy();
        var attrs = (td.match(/^<td\b([^>]*)>/i) || ["", ""])[1];
        var rowspan = Number((attrs.match(/rowspan\s*=\s*"?(\d+)/i) || [])[1] || 1);
        var inner = td.replace(/^<td\b[^>]*>/i, "").replace(/<\/td>$/i, "");
        var text = stripTags(inner);
        cells[col] = { text: text, html: inner };
        if (rowspan > 1) pending[col] = { text: text, html: inner, left: rowspan - 1 };
        col += 1;
      });
      occupy();
      rows.push(cells);
    });
    return rows;
  }

  function animalHref(inner, base) {
    var re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    var fallback = "";
    var match;
    while ((match = re.exec(String(inner || "")))) {
      var href = attr(match[1], "href");
      if (!href || !/animalid=/i.test(href)) continue;
      var absolute;
      try {
        absolute = new URL(href, base || FARM).toString();
      } catch (err) {
        continue;
      }
      if (!fallback) fallback = absolute;
      if (stripTags(match[2])) return absolute;
    }
    return fallback;
  }

  function inlineTip(text) {
    var parts = splitHorn(text);
    if (!parts.horn) return null;
    var n = roundInches(parts.horn);
    if (n == null || n <= 0) return null;
    return { ttt: n, date: null };
  }

  function parentLinkPair(html, pageUrl) {
    var block = String(html || "").match(/id="[^"]*tcolSireDam"[^>]*>([\s\S]*?)<\/div>/i);
    var urls = [];
    if (!block) return { sireUrl: "", damUrl: "" };
    var re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    var match;
    while ((match = re.exec(block[1]))) {
      var href = attr(match[1], "href");
      if (!href || !/animalid=/i.test(href)) continue;
      try {
        urls.push(new URL(href, pageUrl || FARM).toString());
      } catch (err) {
        continue;
      }
    }
    return { sireUrl: urls[0] || "", damUrl: urls[1] || "" };
  }

  // Sire and dam page links, plus a tip-to-tip written in the pedigree cell.
  function parentSources(html, pageUrl) {
    var result = {
      sire: { url: "", inline: null },
      dam: { url: "", inline: null },
    };
    var source = String(html || "");
    var table = source.match(/<table\b[^>]*\bid=["']pedigree["'][^>]*>[\s\S]*?<\/table>/i);
    if (table) {
      var grid = tableRichGrid(table[0]);
      var texts = grid.map(function (row) {
        return row.map(function (cell) {
          return cell ? cell.text : "";
        });
      });
      var cols = nameColumns(texts);
      var parentCol = cols[1];
      var mid = Math.floor(grid.length / 2);
      function read(cell) {
        if (!cell) return { url: "", inline: null };
        return {
          url: animalHref(cell.html, pageUrl),
          inline: inlineTip(cell.text),
        };
      }
      if (parentCol != null) {
        result.sire = read(grid[0] && grid[0][parentCol]);
        result.dam = read(grid[mid] && grid[mid][parentCol]);
      }
    }
    if (!result.sire.url || !result.dam.url) {
      var linked = parentLinkPair(source, pageUrl);
      if (!result.sire.url) result.sire.url = linked.sireUrl;
      if (!result.dam.url) result.dam.url = linked.damUrl;
    }
    return result;
  }

  // Latest dated tip-to-tip, then the larger tape when dates tie or are missing.
  function tipRecord(measurements) {
    var tips = (measurements || []).filter(function (row) {
      return row && /tip\s*to\s*tip/i.test(row.type || "") && isFinite(row.inches) && row.inches > 0;
    });
    if (!tips.length) return null;
    tips.sort(function (a, b) {
      var dateCmp = String(b.date || "").localeCompare(String(a.date || ""));
      if (dateCmp) return dateCmp;
      return b.inches - a.inches;
    });
    var best = tips[0];
    return { ttt: roundInches(best.inches), date: best.date || null };
  }

  function parseTttNumber(value) {
    if (typeof value === "number") return isFinite(value) ? roundInches(value) : null;
    if (value == null) return null;
    var match = String(value).trim().match(/(\d{1,3}(?:\.\d+)?)/);
    if (!match) return null;
    return roundInches(match[1]);
  }

  function validTip(tip) {
    if (tip == null || tip === "") return null;
    var n = parseTttNumber(typeof tip === "object" ? tip.ttt : tip);
    if (n == null || n <= 0 || n > 200) return null;
    var date = tip && typeof tip === "object" && tip.date ? String(tip.date) : null;
    return { ttt: n, date: date };
  }

  // Page tape when it is the larger (or only) measurement; otherwise the pedigree-cell tape.
  function combineParentTtt(pageTip, inlineTip) {
    var page = validTip(pageTip);
    var inline = validTip(inlineTip);
    if (!page) return inline;
    if (!inline) return page;
    if (inline.ttt > page.ttt) return { ttt: inline.ttt, date: inline.date };
    return { ttt: page.ttt, date: page.date };
  }

  // Share card accepts a number, a string such as 88.5", or { ttt, date }.
  function formatParentTtt(value) {
    var tip = validTip(value);
    return tip ? String(tip.ttt) + '"' : "";
  }

  function parseHiredHandHtml(html, pageUrl) {
    var source = String(html || "");
    var pedigree = pedigreeFromTable(source);
    var linkedParents = parentsFromSireDam(source);
    var horns = {};
    var animal = {
      name: "",
      animalId: animalIdFrom(pageUrl || ""),
      url: pageUrl || "",
      photoUrl: photoFrom(source, pageUrl || FARM),
      sexLabel: valueForLabel(source, "Sex"),
      predictorSex: "",
      dob: "",
      dobDisplay: "",
      sire: "",
      dam: "",
      pgs: "",
      pgd: "",
      mgs: "",
      mgd: "",
      pgsSire: "",
      pgsDam: "",
      pgdSire: "",
      pgdDam: "",
      mgsSire: "",
      mgsDam: "",
      mgdSire: "",
      mgdDam: "",
      horns: horns,
      measurements: measurementsFrom(source),
      latestTtt: null,
    };
    animal.predictorSex = predictorSex(animal.sexLabel);
    var dobDisplay = valueForLabel(source, "Date of Birth");
    var dobMatch = dobDisplay.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
    animal.dobDisplay = dobMatch ? dobMatch[1] : "";
    animal.dob = parseUsDate(animal.dobDisplay);
    animal.name = nameFrom(source) || splitHorn(pedigree.animal).name;
    var keys = ["sire", "dam", "pgs", "pgd", "mgs", "mgd", "pgsSire", "pgsDam", "pgdSire", "pgdDam", "mgsSire", "mgsDam", "mgdSire", "mgdDam"];
    keys.forEach(function (key) {
      assignAncestor(animal, horns, key, pedigree[key]);
    });
    if (!animal.sire) animal.sire = splitHorn(linkedParents.sire).name;
    if (!animal.dam) animal.dam = splitHorn(linkedParents.dam).name;
    animal.latestTtt = latestTip(animal.measurements);
    return animal;
  }

  function parsePlainHiredHand(text) {
    var source = String(text || "").replace(/\u00a0/g, " ");
    var animal = parseHiredHandHtml(source, "");
    if (animal.name || animal.sire) return animal;
    var dob = source.match(/Date of Birth:\s*(\d{1,2}\/\d{1,2}\/\d{4})/i);
    var sex = source.match(/Sex:\s*([A-Za-z]+)/i);
    var name = source.match(/^\s*(.{2,80})\s*$/m);
    animal.dobDisplay = dob ? dob[1] : "";
    animal.dob = parseUsDate(animal.dobDisplay);
    animal.sexLabel = sex ? sex[1] : "";
    animal.predictorSex = predictorSex(animal.sexLabel);
    if (!animal.name && name) animal.name = name[1].trim();
    var tips = [];
    var tipRe = /Tip to Tip\s+([\d.]+)\s+(\d{1,2}\/\d{1,2}\/\d{4})/gi;
    var tip;
    while ((tip = tipRe.exec(source))) {
      tips.push({
        type: "Tip to Tip",
        inches: Number(tip[1]),
        dateDisplay: tip[2],
        date: parseUsDate(tip[2]),
      });
    }
    if (tips.length) {
      animal.measurements = tips;
      animal.latestTtt = latestTip(tips);
    }
    return animal;
  }

  function parseAny(text, pageUrl) {
    var source = String(text || "");
    if (/<html|<table|<h2|<img/i.test(source)) return parseHiredHandHtml(source, pageUrl || "");
    var plain = parsePlainHiredHand(source);
    if (pageUrl) plain.url = pageUrl;
    return plain;
  }

  function parseSitemapXml(xml, base) {
    var animals = [];
    var re = /<loc>([^<]*AnimalID=[^<]+)<\/loc>/gi;
    var match;
    while ((match = re.exec(String(xml || "")))) {
      var loc = decodeEntities(match[1].trim());
      var url;
      try {
        url = new URL(loc, base || FARM);
      } catch (err) {
        continue;
      }
      var animalId = url.searchParams.get("AnimalID") || "";
      var rawName = url.searchParams.get("Name") || "";
      var name = "";
      try {
        name = decodeURIComponent(rawName.replace(/\+/g, " "));
      } catch (err) {
        name = rawName;
      }
      if (!animalId) continue;
      animals.push({
        animalId: animalId,
        name: name.trim(),
        url: url.toString(),
        groups: [],
      });
    }
    return animals;
  }

  function parseListingHtml(html, pageUrl) {
    var source = String(html || "");
    var origin;
    try {
      origin = new URL(pageUrl || FARM).origin;
    } catch (err) {
      origin = FARM;
    }
    var animals = [];
    var blocks = source.split(/class="animal-list-item/i).slice(1);
    blocks.forEach(function (block) {
      var href = block.match(/href="(Default\.aspx\?AnimalID=[^"]+)"/i);
      if (!href) return;
      var url = absUrl(decodeEntities(href[1]), origin + "/");
      var animalId = "";
      try {
        animalId = new URL(url).searchParams.get("AnimalID") || "";
      } catch (err) {
        return;
      }
      var named = block.match(/class="animalName"[^>]*>([\s\S]*?)<\/a>/i);
      var alt = block.match(/<img\b[^>]*\balt="([^"]*)"/i);
      var src = block.match(/<img\b[^>]*\bsrc="([^"]+)"/i);
      var dob = block.match(/DOB:\s*([^<]+)/i);
      var name = stripTags(named ? named[1] : "") || (alt ? decodeEntities(alt[1]) : "");
      if (!animalId || !name) return;
      animals.push({
        animalId: animalId,
        name: name,
        url: url,
        photoUrl: src ? absUrl(decodeEntities(src[1]), origin + "/") : "",
        dobDisplay: dob ? stripTags(dob[1]) : "",
        dob: parseUsDate(dob ? stripTags(dob[1]) : ""),
        groups: [],
      });
    });
    return animals;
  }

  function nameScore(name) {
    var text = String(name || "");
    var spaces = (text.match(/ /g) || []).length;
    return spaces * 20 + text.length;
  }

  function mergeAnimals(lists) {
    var byId = new Map();
    lists.forEach(function (list) {
      (list || []).forEach(function (animal) {
        if (!animal || !animal.animalId) return;
        var id = String(animal.animalId).toLowerCase();
        var prev = byId.get(id);
        if (!prev) {
          byId.set(id, {
            animalId: animal.animalId,
            name: animal.name || "",
            url: animal.url || "",
            photoUrl: animal.photoUrl || "",
            dob: animal.dob || "",
            dobDisplay: animal.dobDisplay || "",
            groups: (animal.groups || []).slice(),
          });
          return;
        }
        if (nameScore(animal.name) > nameScore(prev.name)) prev.name = animal.name;
        if (animal.url && animal.url.length > prev.url.length) prev.url = animal.url;
        if (animal.photoUrl && !prev.photoUrl) prev.photoUrl = animal.photoUrl;
        if (animal.dob && !prev.dob) {
          prev.dob = animal.dob;
          prev.dobDisplay = animal.dobDisplay;
        }
        (animal.groups || []).forEach(function (group) {
          if (prev.groups.indexOf(group) === -1) prev.groups.push(group);
        });
      });
    });
    return Array.from(byId.values());
  }

  function attr(tag, name) {
    var match = String(tag || "").match(new RegExp("\\b" + name + "\\s*=\\s*\"([^\"]*)\"", "i"));
    if (!match) match = String(tag || "").match(new RegExp("\\b" + name + "\\s*=\\s*'([^']*)'", "i"));
    return match ? decodeEntities(match[1]) : "";
  }

  function isRanchLogoPath(pathname) {
    var path = String(pathname || "").toLowerCase();
    if (path.indexOf("apple-touch-icon") !== -1) return true;
    if (path.indexOf("/sites/") === -1 || path.indexOf("/images/") === -1) return false;
    return /logo|brand/.test(path);
  }

  // Navbar alts are often "Ranch Name logo". That word is alt text, not the name.
  function cleanRanchName(name) {
    var text = stripTags(name).replace(/\s+/g, " ").trim();
    text = text.replace(/\blogo\b\s*$/i, "").replace(/[\s\-–—:|]+$/g, "").trim();
    if (/^logo$/i.test(text)) return "";
    return text;
  }

  function secureAssetUrl(absolute) {
    if (absolute.protocol === "http:") {
      var copy = new URL(absolute.toString());
      copy.protocol = "https:";
      return copy.toString();
    }
    return absolute.toString();
  }

  function ranchBrand(html, pageUrl) {
    var source = String(html || "");
    var base = pageUrl || FARM;
    var tags = source.match(/<img\b[^>]*>/gi) || [];
    var icons = source.match(/<link\b[^>]*apple-touch-icon[^>]*>/gi) || [];
    var chosen = "";
    var ranchName = "";
    function consider(tag, preferName) {
      var src = attr(tag, "href") || attr(tag, "src");
      if (!src) return false;
      var absolute;
      try {
        absolute = new URL(src, base);
      } catch (err) {
        return false;
      }
      if (!isRanchLogoPath(absolute.pathname)) return false;
      if (!chosen) chosen = secureAssetUrl(absolute);
      if (preferName && !ranchName) ranchName = cleanRanchName(attr(tag, "alt"));
      return true;
    }
    var nav = source.match(/<a\b[^>]*class="[^"]*navbar-brand[^"]*"[^>]*>[\s\S]*?<img\b[^>]*>/i);
    if (nav) consider((nav[0].match(/<img\b[^>]*>/i) || [""])[0], true);
    if (!chosen) {
      for (var i = 0; i < tags.length; i += 1) {
        if (consider(tags[i], true)) break;
      }
    }
    if (!chosen) {
      for (var j = 0; j < icons.length; j += 1) {
        if (consider(icons[j], false)) break;
      }
    }
    if (!ranchName) {
      var title = source.match(/<title>([^<|]*)/i);
      ranchName = title ? cleanRanchName(title[1]) : "";
    }
    return { ranchName: ranchName, ranchLogoUrl: chosen };
  }

  function animalPayload(html, pageUrl) {
    var animal = parseHiredHandHtml(html, pageUrl);
    var tip = animal.latestTtt;
    var brand = ranchBrand(html, pageUrl);
    return {
      name: animal.name || "",
      dob: animal.dob || "",
      sex: animal.predictorSex || "",
      latestTtt: tip ? tip.inches : null,
      latestTttDate: tip && tip.date ? tip.date : "",
      photoUrl: animal.photoUrl || "",
      ranchName: brand.ranchName || "",
      ranchLogoUrl: brand.ranchLogoUrl || "",
      pedigree: {
        sire: animal.sire || "",
        dam: animal.dam || "",
        pgs: animal.pgs || "",
        pgd: animal.pgd || "",
        mgs: animal.mgs || "",
        mgd: animal.mgd || "",
      },
    };
  }

  return {
    FARM: FARM,
    searchKey: searchKey,
    matchesQuery: matchesQuery,
    parseUsDate: parseUsDate,
    predictorSex: predictorSex,
    parseHiredHandHtml: parseHiredHandHtml,
    parsePlainHiredHand: parsePlainHiredHand,
    parentSources: parentSources,
    tipRecord: tipRecord,
    combineParentTtt: combineParentTtt,
    formatParentTtt: formatParentTtt,
    parseAny: parseAny,
    parseSitemapXml: parseSitemapXml,
    parseListingHtml: parseListingHtml,
    mergeAnimals: mergeAnimals,
    animalPayload: animalPayload,
  };
});
