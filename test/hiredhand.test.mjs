import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  parseHiredHand,
  isHiredHandAnimalUrl,
  loadHiredHandAnimal,
  formatInches
} = require("../js/hiredhand.js");

const fixture = (name) =>
  fs.readFileSync(path.join(import.meta.dirname, "fixtures", name), "utf8");

test("parses a Blue Duck Hired Hand animal page", () => {
  const html = fixture("outlaw-ally.html");
  const animal = parseHiredHand(
    html,
    "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=161611&Name=ECROutlawAlly"
  );

  assert.equal(animal.source, "html");
  assert.equal(animal.name, "ECR Outlaw Ally");
  assert.equal(animal.dob, "3/7/2023");
  assert.equal(animal.sex, "Female");
  assert.equal(
    animal.photoUrl,
    "https://media.hiredhandsoftware.com/photos/dsc07562-3a17e7e4.jpg"
  );
  assert.equal(animal.photoUrl.includes("_thumb"), false);
  assert.equal(animal.pedigree.sire.name, "AVENGER ECR");
  assert.equal(animal.pedigree.dam.name, "ECR Sure Outlaw");
  assert.equal(animal.pedigree.pgs.name, "COWBOY TUFF CHEX");
  assert.equal(animal.pedigree.pgd.name, "ECR HOUSTON TARI");
  assert.equal(animal.pedigree.mgs.name, "Desperado ECR");
  assert.equal(animal.pedigree.mgd.name, "ECR Phoebe Ann Moses");

  const ttt = animal.measurements.filter((row) => /tip to tip/i.test(row.type));
  assert.ok(ttt.length >= 4);
  assert.equal(ttt[0].value, "75.0000");
  assert.equal(ttt[0].date, "11/30/2026");
  assert.equal(ttt[1].value, "72.0000");
});

test("parses a hiredhandlive.com listing", () => {
  const animal = parseHiredHand(
    fixture("rose-pearl.html"),
    "https://www.hiredhandlive.com/Default.aspx?AnimalID=88244e76-a494-4727-81b3-06602691c0a2&Name=RosePearl"
  );

  assert.equal(animal.name, "Rose Pearl");
  assert.equal(animal.dob, "3/15/2019");
  assert.equal(animal.sex, "Female");
  assert.match(animal.photoUrl, /rosepearl-1-34d08561\.jpg$/);
  assert.equal(animal.pedigree.sire.name, "PEARL SNAP BCB");
  assert.equal(animal.pedigree.dam.name, "RVR Sara Rose");
  assert.equal(animal.pedigree.pgs.name, "BANDERA CHEX");
  assert.equal(animal.pedigree.pgd.name, "WULFCO'S SHADOW DANCER");
  assert.equal(animal.pedigree.mgs.name, "RVR MR. LUCKY");
  assert.equal(animal.pedigree.mgd.name, "SELENA BUTLER RK44");
});

test("parses a bull page, including an encoded apostrophe", () => {
  const animal = parseHiredHand(
    fixture("jammin-rex.html"),
    "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=8d7bfff1-aec7-4cfa-98c2-3c9ef4f47f90"
  );

  assert.equal(animal.name, "JAMMIN REX");
  assert.equal(animal.sex, "Male");
  assert.equal(animal.pedigree.sire.name, "Cowboy Ruff");
  assert.equal(animal.pedigree.dam.name, "TTT Jammin' Jenny");
  assert.equal(animal.pedigree.pgs.name, "COWBOY TUFF CHEX");
  const ttt = animal.measurements.find((row) => /tip to tip/i.test(row.type));
  assert.equal(ttt.value, "85.2500");
  assert.equal(ttt.date, "09/22/2026");
  assert.equal(formatInches(ttt.value), "85.25");
});

test("parses a 2-generation page and a horn measurement beside a name", () => {
  const animal = parseHiredHand(
    fixture("two-generation.html"),
    "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=plain"
  );

  assert.equal(animal.name, "Plain Jane");
  assert.equal(animal.dob, "1/15/2024");
  assert.equal(animal.sex, "Female");
  assert.equal(
    animal.photoUrl,
    "https://www.blueduckfarmtx.com/photos/plain-jane.jpg"
  );
  assert.equal(animal.pedigree.sire.name, "RANGE BOSS");
  assert.equal(animal.pedigree.sire.horn, "");
  assert.equal(animal.pedigree.dam.name, "DELTA DAWN");
  assert.equal(animal.pedigree.dam.horn, "108.5");
  assert.equal(animal.pedigree.pgs.name, "");
  assert.equal(animal.pedigree.pgd.name, "");
  assert.equal(animal.pedigree.mgs.name, "");
  assert.equal(animal.pedigree.mgd.name, "");
});

test("parses pasted Hired Hand page text without taking the description cross", () => {
  const animal = parseHiredHand(fixture("pasted-page.txt"));

  assert.equal(animal.source, "text");
  assert.equal(animal.name, "ECR Outlaw Ally");
  assert.equal(animal.dob, "3/7/2023");
  assert.equal(animal.sex, "Female");
  assert.equal(animal.pedigree.sire.name, "AVENGER ECR");
  assert.equal(animal.pedigree.dam.name, "ECR Sure Outlaw");
  assert.equal(animal.pedigree.pgs.name, "COWBOY TUFF CHEX");
  assert.equal(animal.pedigree.pgs.horn, "108.1");
  assert.equal(animal.pedigree.pgd.name, "ECR HOUSTON TARI");
  assert.equal(animal.pedigree.mgs.name, "Desperado ECR");
  assert.equal(animal.pedigree.mgd.name, "ECR Phoebe Ann Moses");
  assert.equal(animal.measurements.length, 2);
  assert.equal(animal.measurements[0].value, "75.0000");
  assert.equal(animal.measurements[0].date, "11/30/2026");
});

test("accepts ranch and Hired Hand hosts, and rejects other links", () => {
  assert.equal(
    isHiredHandAnimalUrl("https://www.blueduckfarmtx.com/Default.aspx?AnimalID=161611&Name=ECROutlawAlly"),
    true
  );
  assert.equal(
    isHiredHandAnimalUrl("https://www.hiredhandlive.com/Default.aspx?AnimalID=88244e76-a494-4727-81b3-06602691c0a2"),
    true
  );
  assert.equal(
    isHiredHandAnimalUrl("https://www.hiredhandams.com/PrinterFriendlyAnimalDetails.aspx?AnimalID=abc&SiteID=1104"),
    true
  );
  assert.equal(isHiredHandAnimalUrl("https://example.com/?AnimalID=1"), false);
  assert.equal(isHiredHandAnimalUrl("javascript:alert(1)"), false);
  assert.equal(isHiredHandAnimalUrl("https://www.blueduckfarmtx.com/Herd-Sires"), false);
  assert.equal(isHiredHandAnimalUrl(""), false);
});

test("loadHiredHandAnimal reads the page and the photo bytes", async () => {
  const html = fixture("outlaw-ally.html");
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (String(url).includes("hiredhandsoftware.com")) {
      return {
        ok: true,
        status: 200,
        url,
        blob: async () => new Blob([Uint8Array.from([1, 2, 3, 4])], { type: "image/jpeg" })
      };
    }
    return { ok: true, status: 200, url, text: async () => html };
  };

  const animal = await loadHiredHandAnimal(
    "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=161611",
    fetchImpl
  );

  assert.equal(animal.name, "ECR Outlaw Ally");
  assert.equal(animal.photoBlocked, false);
  assert.equal(animal.photoBlob.size, 4);
  assert.equal(calls.length, 2);
  assert.match(calls[1], /dsc07562-3a17e7e4\.jpg$/);
});

test("loadHiredHandAnimal reports a blocked cross-origin fetch", async () => {
  await assert.rejects(
    () => loadHiredHandAnimal(
      "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=161611",
      async () => {
        throw new TypeError("Failed to fetch");
      }
    ),
    (err) => err.code === "cors"
  );
});

test("loadHiredHandAnimal keeps the pedigree when the photo itself is blocked", async () => {
  const html = fixture("rose-pearl.html");
  const animal = await loadHiredHandAnimal(
    "https://www.hiredhandlive.com/Default.aspx?AnimalID=88244e76-a494-4727-81b3-06602691c0a2",
    async (url) => {
      if (String(url).includes("hiredhandsoftware.com")) throw new TypeError("Failed to fetch");
      return { ok: true, status: 200, url, text: async () => html };
    }
  );

  assert.equal(animal.name, "Rose Pearl");
  assert.equal(animal.pedigree.sire.name, "PEARL SNAP BCB");
  assert.equal(animal.photoBlocked, true);
  assert.equal(animal.photoBlob, undefined);
});
