/*
 * Parse Hired Hand AMS animal pages (ranch Default.aspx?AnimalID=…
 * and hiredhandlive.com listings) into a name, photo URL, DOB, sex,
 * pedigree, and horn measurements.
 *
 * The same function accepts raw HTML or text copied off the page, so a
 * static GitHub Pages site can still build a share card when the ranch
 * blocks cross-origin fetches.
 */
(function (factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  var root = typeof globalThis !== "undefined" ? globalThis : window;
  root.HiredHand = api;
})(function () {
  var PEDIGREE_ROLES = [
    ["sire", "Sire"],
    ["dam", "Dam"],
    ["pgs", "SireSire"],
    ["pgd", "SireDam"],
    ["mgs", "DamSire"],
    ["mgd", "DamDam"]
  ];

  function emptyEntry() {
    return { name: "", horn: "" };
  }

  function emptyAnimal() {
    return {
      name: "",
      dob: "",
      sex: "",
      photoUrl: "",
      photoBlocked: false,
      measurements: [],
      pedigree: {
        sire: emptyEntry(),
        dam: emptyEntry(),
        pgs: emptyEntry(),
        pgd: emptyEntry(),
        mgs: emptyEntry(),
        mgd: emptyEntry()
      },
      pageUrl: "",
      source: ""
    };
  }

  function safeCodePoint(cp) {
    if (!isFinite(cp) || cp < 0 || cp > 0x10ffff) return "";
    try {
      return String.fromCodePoint(cp);
    } catch (err) {
      return "";
    }
  }

  function decodeEntities(value) {
    var text = String(value || "").replace(/&amp;/gi, "&");
    text = text
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
        return safeCodePoint(parseInt(hex, 16));
      })
      .replace(/&#(\d+);/g, function (_, dec) {
        return safeCodePoint(parseInt(dec, 10));
      })
      .replace(/&nbsp;/gi, " ")
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">");
    return text;
  }

  function stripTags(value) {
    return decodeEntities(String(value || "").replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
  }

  function attr(tag, name) {
    var re = new RegExp("\\b" + name + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)')", "i");
    var match = String(tag || "").match(re);
    if (!match) return "";
    return decodeEntities(match[2] != null ? match[2] : match[3] || "");
  }

  function metaContent(html, key) {
    var patterns = [
      new RegExp("<meta\\b[^>]*(?:property|name)=[\"']" + key + "[\"'][^>]*content=[\"']([^\"']*)[\"'][^>]*>", "i"),
      new RegExp("<meta\\b[^>]*content=[\"']([^\"']*)[\"'][^>]*(?:property|name)=[\"']" + key + "[\"'][^>]*>", "i")
    ];
    for (var i = 0; i < patterns.length; i++) {
      var match = html.match(patterns[i]);
      if (match) return decodeEntities(match[1]).trim();
    }
    return "";
  }

  function formatInches(value) {
    var num = typeof value === "number" ? value : parseFloat(String(value).replace(/[^\d.]/g, ""));
    if (!isFinite(num)) return "";
    var rounded = Math.round(num * 1000) / 1000;
    return String(rounded);
  }

  function splitHorn(text) {
    var trimmed = String(text || "").replace(/\s+/g, " ").trim();
    var match = trimmed.match(/^(.*\S)\s+(\d{1,3}(?:\.\d+)?)(?:\s*)(?:″|"|”|''|\bin\b|\bTTT\b)\s*$/i);
    if (!match) return { name: trimmed, horn: "" };
    return { name: match[1].trim(), horn: formatInches(match[2]) };
  }

  function resolveUrl(src, pageUrl) {
    var raw = decodeEntities(String(src || "").trim());
    if (!raw || raw.indexOf("data:") === 0) return raw;
    try {
      return new URL(raw, pageUrl || undefined).href;
    } catch (err) {
      return raw;
    }
  }

  function looksLikeHtml(input) {
    return /<(?:html|meta|h2|table|div|a|img)\b/i.test(input) &&
      /PageHeadingTitle|ctrlPedigree|og:title|AnimalDetail|fieldLabel/i.test(input);
  }

  function parseName(html) {
    var heading = html.match(/<h2\b[^>]*PageHeadingTitle[^>]*>([\s\S]*?)<\/h2>/i);
    if (heading) {
      var fromHeading = stripTags(heading[1]);
      if (fromHeading) return fromHeading;
    }
    return metaContent(html, "og:title") || metaContent(html, "twitter:title");
  }

  function parsePhoto(html, pageUrl) {
    var tag = html.match(/<img\b[^>]*\bid=["']amsweb_pagemodule_AnimalDetail_imgAnimal["'][^>]*>/i);
    var src = tag ? attr(tag[0], "src") : "";
    if (!src) src = metaContent(html, "og:image") || metaContent(html, "twitter:image");
    if (!src || /_thumb\./i.test(src)) {
      var og = metaContent(html, "og:image");
      if (og && !/_thumb\./i.test(og)) src = og;
    }
    return resolveUrl(src, pageUrl);
  }

  function parseDob(html) {
    var match = html.match(/Date of Birth\s*:?[\s\S]{0,700}?(\d{1,2}\/\d{1,2}\/\d{2,4})/i);
    return match ? match[1] : "";
  }

  function parseSex(html) {
    var block = html.match(/Sex\s*:[\s\S]{0,500}?animal-detail-comments[^>]*>\s*([^<]+)/i);
    if (block) return stripTags(block[1]);
    var plain = html.match(/\bSex\s*:?\s*(Male|Female|Bull|Cow|Steer|Heifer)\b/i);
    return plain ? plain[1] : "";
  }

  function parseParentLinks(html) {
    var block = html.match(/id=["']amsweb_pagemodule_AnimalDetail_tcolSireDam["'][\s\S]{0,1800}?<\/div>\s*<\/div>/i);
    if (!block) return { sire: "", dam: "" };
    var links = [];
    var re = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
    var match;
    while ((match = re.exec(block[0]))) {
      var name = stripTags(match[1]);
      if (name) links.push(splitHorn(name).name);
    }
    return { sire: links[0] || "", dam: links[1] || "" };
  }

  function pedigreeEntry(html, role) {
    var marker = new RegExp("ctrlPedigree_img" + role + "(?![A-Za-z])", "i");
    var found = marker.exec(html);
    if (!found) return emptyEntry();
    var tagStart = html.lastIndexOf("<a", found.index);
    var tagEnd = html.indexOf(">", found.index);
    if (tagStart < 0 || tagEnd < 0) return emptyEntry();
    var tag = html.slice(tagStart, tagEnd + 1);
    var title = attr(tag, "title");
    var back = html.slice(Math.max(0, tagStart - 700), tagStart);
    var link = back.match(/class=["']pedigreeLink["'][\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i);
    var linkText = link ? stripTags(link[1]) : "";
    var chosen = title || linkText;
    var split = splitHorn(chosen);
    if (!split.horn && linkText && linkText !== chosen) {
      var fromLink = splitHorn(linkText);
      if (fromLink.horn) split = fromLink;
    }
    return { name: split.name, horn: split.horn };
  }

  function parseMeasurements(html) {
    var start = html.search(/id=["'][^"']*gridMeasurements[^"']*["']/i);
    var table = html;
    if (start >= 0) {
      var slice = html.slice(start);
      var end = slice.search(/<\/table>/i);
      table = end >= 0 ? slice.slice(0, end) : slice.slice(0, 30000);
    } else if (!/<td>\s*Tip to Tip/i.test(html)) {
      return [];
    }
    var rows = [];
    var rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    var row;
    while ((row = rowRe.exec(table))) {
      var cells = [];
      var cellRe = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
      var cell;
      while ((cell = cellRe.exec(row[1]))) cells.push(stripTags(cell[1]));
      if (cells.length < 3) continue;
      if (!/^[\d.]+$/.test(cells[1].replace(/,/g, ""))) continue;
      rows.push({
        type: cells[0],
        value: cells[1].replace(/,/g, ""),
        date: cells[2],
        comments: cells[3] && cells[3] !== "\u00a0" ? cells[3] : ""
      });
    }
    return rows;
  }

  function parseHtml(html, pageUrl) {
    var animal = emptyAnimal();
    animal.source = "html";
    animal.pageUrl = pageUrl || "";
    animal.name = parseName(html);
    animal.dob = parseDob(html);
    animal.sex = parseSex(html);
    animal.photoUrl = parsePhoto(html, pageUrl);
    animal.measurements = parseMeasurements(html);
    var parents = parseParentLinks(html);
    PEDIGREE_ROLES.forEach(function (pair) {
      animal.pedigree[pair[0]] = pedigreeEntry(html, pair[1]);
    });
    if (!animal.pedigree.sire.name && parents.sire) animal.pedigree.sire.name = parents.sire;
    if (!animal.pedigree.dam.name && parents.dam) animal.pedigree.dam.name = parents.dam;
    return animal;
  }

  function cleanLine(line) {
    return String(line || "").replace(/[|\t]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function looksLikeParentLine(line) {
    var match = cleanLine(line).match(/^(.*?)\s[x×]\s(.*)$/i);
    if (!match) return null;
    if (/[()″"”]/.test(line)) return null;
    function ok(side) {
      var text = side.trim();
      return text.length >= 2 && text.length <= 48 && !/[,:;.]/.test(text);
    }
    if (!ok(match[1]) || !ok(match[2])) return null;
    return { sire: splitHorn(match[1].trim()).name, dam: splitHorn(match[2].trim()).name };
  }

  function isNoiseLine(line) {
    return /^(lot\s*#|date of birth|sex\b|description|pedigree|measurement|courtesy of|for sale|owner|breeder|reg\s*#|ph\s*#|ocv|https?:)/i.test(line);
  }

  function parsePlain(text) {
    var animal = emptyAnimal();
    animal.source = "text";
    var dob = text.match(/Date of Birth\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i);
    if (dob) animal.dob = dob[1];
    var sex = text.match(/\bSex\s*:?\s*(Male|Female|Bull|Cow|Steer|Heifer)\b/i);
    if (sex) animal.sex = sex[1];

    var lines = String(text || "").split(/\r?\n/).map(cleanLine).filter(Boolean);
    var parentIndex = -1;
    for (var i = 0; i < lines.length; i++) {
      var parents = looksLikeParentLine(lines[i]);
      if (parents) {
        animal.pedigree.sire.name = parents.sire;
        animal.pedigree.dam.name = parents.dam;
        parentIndex = i;
        break;
      }
    }
    if (parentIndex > 0) {
      for (var n = parentIndex - 1; n >= 0; n--) {
        if (!isNoiseLine(lines[n]) && lines[n].length <= 80) {
          animal.name = lines[n];
          break;
        }
      }
    }
    if (!animal.name) {
      for (var k = 0; k < lines.length; k++) {
        if (!isNoiseLine(lines[k]) && !looksLikeParentLine(lines[k]) && lines[k].length <= 80) {
          animal.name = lines[k];
          break;
        }
      }
    }

    var labeled = {
      sire: /(?:^|\n)\s*Sire\s*[:\-]\s*(.+)/i,
      dam: /(?:^|\n)\s*Dam\s*[:\-]\s*(.+)/i,
      pgs: /(?:^|\n)\s*(?:PGS|Paternal grandsire)\s*[:\-]\s*(.+)/i,
      pgd: /(?:^|\n)\s*(?:PGD|Paternal granddam)\s*[:\-]\s*(.+)/i,
      mgs: /(?:^|\n)\s*(?:MGS|Maternal grandsire)\s*[:\-]\s*(.+)/i,
      mgd: /(?:^|\n)\s*(?:MGD|Maternal granddam)\s*[:\-]\s*(.+)/i
    };
    Object.keys(labeled).forEach(function (key) {
      var match = text.match(labeled[key]);
      if (!match) return;
      var split = splitHorn(cleanLine(match[1]));
      animal.pedigree[key].name = split.name;
      if (split.horn) animal.pedigree[key].horn = split.horn;
    });

    var inline = text.matchAll(/\b(Tip to Tip|Total Horn|Composite|Base Measurement|Base)\s+([\d.,]+)\s+(\d{1,2}\/\d{1,2}\/\d{2,4})/gi);
    Array.from(inline).forEach(function (match) {
      animal.measurements.push({
        type: match[1],
        value: match[2].replace(/,/g, ""),
        date: match[3],
        comments: ""
      });
    });
    if (!animal.measurements.length) {
      for (var r = 0; r < lines.length; r++) {
        if (!/^(Tip to Tip|Total Horn|Composite|Base Measurement|Base)$/i.test(lines[r])) continue;
        if (r + 2 >= lines.length) continue;
        if (!/^[\d.,]+$/.test(lines[r + 1])) continue;
        if (!/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(lines[r + 2])) continue;
        animal.measurements.push({
          type: lines[r],
          value: lines[r + 1].replace(/,/g, ""),
          date: lines[r + 2],
          comments: ""
        });
      }
    }
    return animal;
  }

  function parseHiredHand(input, pageUrl) {
    var raw = String(input || "");
    if (!raw.trim()) return emptyAnimal();
    if (/^\s*%PDF/.test(raw)) {
      var pdfAnimal = emptyAnimal();
      pdfAnimal.source = "pdf";
      return pdfAnimal;
    }
    if (looksLikeHtml(raw)) {
      var parsed = parseHtml(raw, pageUrl);
      if (parsed.name || parsed.pedigree.sire.name || parsed.pedigree.dam.name || parsed.measurements.length) {
        return parsed;
      }
      return parsePlain(stripTags(raw));
    }
    return parsePlain(raw);
  }

  function isHiredHandAnimalUrl(value) {
    var url;
    try {
      url = new URL(String(value || "").trim());
    } catch (err) {
      return false;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    var animalId = url.searchParams.get("AnimalID") || url.searchParams.get("animalid") || url.searchParams.get("animalId");
    if (!animalId) return false;
    var host = url.hostname.toLowerCase();
    var path = url.pathname.toLowerCase();
    var hiredHandHost = host === "hiredhandlive.com" || host.slice(-18) === ".hiredhandlive.com" ||
      host === "hiredhandams.com" || host.slice(-17) === ".hiredhandams.com" ||
      host.slice(-22) === ".hiredhandsoftware.com";
    var animalPath = /default\.aspx$/.test(path) || /printerfriendlyanimaldetails\.aspx$/.test(path) || /\.aspx$/.test(path);
    return hiredHandHost || animalPath;
  }

  function fail(code, message) {
    var err = new Error(message);
    err.code = code;
    return err;
  }

  async function loadHiredHandAnimal(url, fetchImpl) {
    var pageUrl = String(url || "").trim();
    if (!isHiredHandAnimalUrl(pageUrl)) {
      throw fail("bad-url", "That link does not look like a Hired Hand animal page.");
    }
    var doFetch = fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    if (!doFetch) throw fail("cors", "This browser cannot read the ranch page from here.");
    var response;
    try {
      response = await doFetch(pageUrl, { mode: "cors", credentials: "omit", redirect: "follow" });
    } catch (err) {
      throw fail("cors", "This site blocked the cross-origin request, so the page could not be read from here.");
    }
    if (!response || !response.ok) {
      throw fail("http", "The animal page returned an error" + (response && response.status ? " (" + response.status + ")." : "."));
    }
    var html = "";
    try {
      html = await response.text();
    } catch (err) {
      throw fail("http", "The animal page could not be read.");
    }
    if (/^\s*%PDF/.test(html)) {
      throw fail("pdf", "That link is a print file, not the animal page. Use the Default.aspx?AnimalID= link.");
    }
    var finalUrl = response.url || pageUrl;
    var animal = parseHiredHand(html, finalUrl);
    animal.pageUrl = finalUrl;
    if (!animal.name && !animal.pedigree.sire.name) {
      throw fail("parse", "The page loaded, but it did not look like a Hired Hand animal.");
    }
    if (animal.photoUrl) {
      try {
        var photoRes = await doFetch(animal.photoUrl, { mode: "cors", credentials: "omit" });
        if (!photoRes || !photoRes.ok) {
          animal.photoBlocked = true;
        } else {
          var blob = await photoRes.blob();
          if (blob && blob.size) animal.photoBlob = blob;
          else animal.photoBlocked = true;
        }
      } catch (err) {
        animal.photoBlocked = true;
      }
    }
    return animal;
  }

  return {
    emptyAnimal: emptyAnimal,
    parseHiredHand: parseHiredHand,
    isHiredHandAnimalUrl: isHiredHandAnimalUrl,
    loadHiredHandAnimal: loadHiredHandAnimal,
    formatInches: formatInches,
    splitHorn: splitHorn
  };
});
