"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const parse = require("../hiredhand-parse.js");

const SAMPLE = `
<h2 class="PageHeadingTitle">🥃 DH WHISKEY GIRL</h2>
<img src="https://media.hiredhandsoftware.com/photos/Untitleddesign-3.jpeg" id="amsweb_pagemodule_AnimalDetail_imgAnimal" />
<div id="amsweb_pagemodule_AnimalDetail_tRowDOB">
  <span class="fieldLabel">Date of Birth:</span>
  <div class="t-col t-col-4">4/23/2021</div>
</div>
<div>
  <span class="fieldLabel">Sex:</span>
  <div class="t-col t-col-8"><div class="animal-detail-comments">Female</div></div>
</div>
<table id="pedigree">
  <tr>
    <td rowspan="8">🥃 DH WHISKEY GIRL</td>
    <td rowspan="8"><div class="line"></div></td>
    <td rowspan="4"><a>WHISKEY BENT BCB</a></td>
    <td rowspan="4"><div class="line"></div></td>
    <td rowspan="2">FIFTY-FIFTY BCB</td>
    <td rowspan="2"><div class="line"></div></td>
    <td>BANDERA CHEX 88″</td>
  </tr>
  <tr><td>RINGALING BCB</td></tr>
  <tr>
    <td rowspan="2">QUEEN BEE BCB</td>
    <td rowspan="2"><div class="line"></div></td>
    <td>WORKING MAN CHEX</td>
  </tr>
  <tr><td>585 Yellow Jacket</td></tr>
  <tr>
    <td rowspan="4"><a>Reds Rangerette HCL</a></td>
    <td rowspan="4"><div class="line"></div></td>
    <td rowspan="2">BIG RED HR</td>
    <td rowspan="2"><div class="line"></div></td>
    <td>J.R. GRAND SLAM</td>
  </tr>
  <tr><td>LLL ROSEMARY</td></tr>
  <tr>
    <td rowspan="2">HL RIO'S RANGERETTE</td>
    <td rowspan="2"><div class="line"></div></td>
    <td>JP RIO GRANDE</td>
  </tr>
  <tr><td>EOT OUTBACK RANGERETTE</td></tr>
</table>
<table>
  <tr class="rgRow"><td>Tip to Tip</td><td>85.5000</td><td>11/30/2026</td></tr>
  <tr class="rgAltRow"><td>Tip to Tip</td><td>42.0000</td><td>10/29/2022</td></tr>
</table>
<img id="amsweb_pagemodule_AnimalDetail_dlAnimalProgeny_ctrl0_ctl00_imgAnimal" src="https://media.hiredhandsoftware.com/photos/not-the-animal.jpg" />
`;

test("parses a Hired Hand animal page", () => {
  const animal = parse.parseHiredHandHtml(
    SAMPLE,
    "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=7ed1f1d1-0c93-4095-9519-f621d1ff7504"
  );
  assert.equal(animal.name, "🥃 DH WHISKEY GIRL");
  assert.equal(animal.sexLabel, "Female");
  assert.equal(animal.predictorSex, "cow");
  assert.equal(animal.dob, "2021-04-23");
  assert.equal(animal.photoUrl, "https://media.hiredhandsoftware.com/photos/Untitleddesign-3.jpeg");
  assert.equal(animal.sire, "WHISKEY BENT BCB");
  assert.equal(animal.dam, "Reds Rangerette HCL");
  assert.equal(animal.pgs, "FIFTY-FIFTY BCB");
  assert.equal(animal.pgd, "QUEEN BEE BCB");
  assert.equal(animal.mgs, "BIG RED HR");
  assert.equal(animal.mgd, "HL RIO'S RANGERETTE");
  assert.equal(animal.pgsSire, "BANDERA CHEX");
  assert.equal(animal.horns.pgsSire, "88");
  assert.equal(animal.pgsDam, "RINGALING BCB");
  assert.equal(animal.pgdDam, "585 Yellow Jacket");
  assert.equal(animal.latestTtt.inches, 85.5);
  assert.equal(animal.latestTtt.date, "2026-11-30");
});

test("ranch logo alt text is not used as the ranch name", () => {
  const html = `
    <title>3J Texas Longhorns</title>
    <a class="navbar-brand logo" href="/">
      <img src="/Sites/883/Skins/images/logo.png" alt="3J Texas Longhorns logo" width="220" height="57">
    </a>
    <h2 class="PageHeadingTitle">3J Hello Foxy Roxy</h2>
  `;
  const page = "http://www.3jtexaslonghorns.com/Default.aspx?AnimalID=1&Name=HelloFoxyRoxy";
  const payload = parse.animalPayload(html, page);
  assert.equal(payload.name, "3J Hello Foxy Roxy");
  assert.equal(payload.ranchName, "3J Texas Longhorns");
  assert.equal(payload.ranchLogoUrl, "https://www.3jtexaslonghorns.com/Sites/883/Skins/images/logo.png");
  assert.equal(payload.ranchName.toLowerCase().includes("logo"), false);
});

const PARENT_PAGE = "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=child";

const LINKED_PEDIGREE = `
<table id="pedigree">
  <tr>
    <td rowspan="4">JEST A JUNGLE CAT</td>
    <td rowspan="4"><div class="line"></div></td>
    <td rowspan="2">
      <div class="pedigreeLink">
        <span><a href='Default.aspx?AnimalID=sire-id&amp;Name=JESTIRON'>JEST IRON 88.5″</a></span>
      </div>
    </td>
    <td rowspan="2"><div class="line"></div></td>
    <td>IRON MAN</td>
  </tr>
  <tr><td>JEST BELLE</td></tr>
  <tr>
    <td rowspan="2">
      <div class="pedigreeLink">
        <span><a href="Default.aspx?AnimalID=dam-id&amp;Name=JUNGLEQUEEN">JUNGLE QUEEN</a></span>
      </div>
    </td>
    <td rowspan="2"><div class="line"></div></td>
    <td>JUNGLE KING</td>
  </tr>
  <tr><td>QUEEN BEE</td></tr>
</table>
<div id="amsweb_pagemodule_AnimalDetail_tcolSireDam">
  <a href="/Default.aspx?AnimalID=sire-id">JEST IRON</a>
  x
  <a href="/Default.aspx?AnimalID=dam-id">JUNGLE QUEEN</a>
</div>
`;

test("sire and dam links and an inline tip come from the pedigree table", () => {
  const animal = parse.parseHiredHandHtml(LINKED_PEDIGREE, PARENT_PAGE);
  assert.equal(animal.sire, "JEST IRON");
  assert.equal(animal.dam, "JUNGLE QUEEN");
  assert.equal(animal.horns.sire, "88.5");
  assert.equal(animal.pgs, "IRON MAN");
  assert.equal(animal.mgd, "QUEEN BEE");

  const sources = parse.parentSources(LINKED_PEDIGREE, PARENT_PAGE);
  assert.equal(
    sources.sire.url,
    "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=sire-id&Name=JESTIRON"
  );
  assert.deepEqual(sources.sire.inline, { ttt: 88.5, date: null });
  assert.equal(sources.dam.url, "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=dam-id&Name=JUNGLEQUEEN");
  assert.equal(sources.dam.inline, null);
});

test("parent tip prefers the latest page tape, then the larger inline tape", () => {
  const latest = parse.tipRecord([
    { type: "Total Horn", inches: 120, date: "2024-11-02" },
    { type: "Tip to Tip", inches: 80, date: "2020-01-01" },
    { type: "Tip to Tip", inches: 70, date: "2024-11-02" },
    { type: "Tip to Tip", inches: 88.5, date: "2024-11-02" },
  ]);
  assert.deepEqual(latest, { ttt: 88.5, date: "2024-11-02" });

  assert.deepEqual(
    parse.combineParentTtt({ ttt: 88.5, date: "2024-11-02" }, { ttt: 70, date: null }),
    { ttt: 88.5, date: "2024-11-02" }
  );
  assert.deepEqual(
    parse.combineParentTtt({ ttt: 40, date: "2024-11-02" }, { ttt: 91.25, date: null }),
    { ttt: 91.25, date: null }
  );
  assert.deepEqual(parse.combineParentTtt(null, { ttt: 74, date: null }), { ttt: 74, date: null });
  assert.equal(parse.combineParentTtt(null, null), null);
});

test("parent tip display accepts an object, a string, or a number", () => {
  assert.equal(parse.formatParentTtt({ ttt: 88.5, date: "2024-11-02" }), '88.5"');
  assert.equal(parse.formatParentTtt({ ttt: "88.5\"", date: null }), '88.5"');
  assert.equal(parse.formatParentTtt('88.5"'), '88.5"');
  assert.equal(parse.formatParentTtt("88.5″"), '88.5"');
  assert.equal(parse.formatParentTtt(88.5), '88.5"');
  assert.equal(parse.formatParentTtt(74), '74"');
  assert.equal(parse.formatParentTtt(null), "");
  assert.equal(parse.formatParentTtt(""), "");
  assert.equal(parse.formatParentTtt({ ttt: null, date: null }), "");
});

test("name search ignores emoji, case, and spacing", () => {
  assert.equal(parse.matchesQuery("🥃 DH WHISKEY GIRL", "whiskey"), true);
  assert.equal(parse.matchesQuery("TT Jaguar Laura", "jaguar laura"), true);
  assert.equal(parse.matchesQuery("RNL Wilma", "sicario"), false);
});

test("spotlight list is the named cattle plus for-sale animals that are not steers", () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "../herd/catalog.json"), "utf8"));
  const names = catalog.animals.map((animal) => animal.name);
  assert.deepEqual(names, [
    "NACC BAM 💥 BAM 💥",
    "RNL Wilma",
    "🥃 DH WHISKEY GIRL",
    "TT Jaguar Laura",
    "JEST A JUNGLE CAT 🐆",
    "🔵🦆Sicario (bull)",
    "🔵🦆 Breezy Becca",
    "🔵🦆 Line of Fire 🔥",
    "Jammin Rose 🌹",
  ]);
  for (const animal of catalog.animals) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", animal.photo)));
    assert.equal(JSON.stringify(animal).includes("steer"), false);
  }
  const prices = Object.fromEntries(
    catalog.animals.filter((animal) => animal.forSale).map((animal) => [animal.name, animal.salePrice])
  );
  assert.deepEqual(prices, {
    "🔵🦆 Breezy Becca": "$6,000",
    "🔵🦆 Line of Fire 🔥": "$6,500",
    "Jammin Rose 🌹": "$6,000",
  });
  assert.equal(catalog.animals.find((animal) => animal.name === "TT Jaguar Laura").photo, "laura.jpg");
});
