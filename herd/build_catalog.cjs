#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const parse = require("../hiredhand-parse.js");

const manifestPath = process.argv[2];
if (!manifestPath) {
  console.error("Usage: node herd/build_catalog.cjs /tmp/hh/pages/manifest.json");
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const animals = [];
const problems = [];

for (const entry of manifest) {
  const html = fs.readFileSync(entry.html, "utf8");
  const parsed = parse.parseHiredHandHtml(html, entry.finalUrl);
  if (!parsed.name) problems.push(`no name: ${entry.id}`);
  const spotlight = Boolean(entry.spotlight && entry.photo && parsed.predictorSex !== "bull");
  if (entry.spotlight && parsed.predictorSex === "bull") {
    problems.push(`skipped spotlight, sex is bull: ${parsed.name || entry.id}`);
  }
  animals.push({
    animalId: parsed.animalId || entry.id,
    name: parsed.name || entry.name,
    url: parsed.url || entry.finalUrl,
    groups: entry.groups || [],
    spotlight,
    photo: spotlight ? entry.photo : "",
    photoUrl: parsed.photoUrl || entry.photoUrl || "",
    sexLabel: parsed.sexLabel || "",
    predictorSex: parsed.predictorSex || "",
    dob: parsed.dob || "",
    dobDisplay: parsed.dobDisplay || "",
    sire: parsed.sire || "",
    dam: parsed.dam || "",
    pgs: parsed.pgs || "",
    pgd: parsed.pgd || "",
    mgs: parsed.mgs || "",
    mgd: parsed.mgd || "",
    pgsSire: parsed.pgsSire || "",
    pgsDam: parsed.pgsDam || "",
    pgdSire: parsed.pgdSire || "",
    pgdDam: parsed.pgdDam || "",
    mgsSire: parsed.mgsSire || "",
    mgsDam: parsed.mgsDam || "",
    mgdSire: parsed.mgdSire || "",
    mgdDam: parsed.mgdDam || "",
    horns: parsed.horns || {},
    measurements: (parsed.measurements || []).filter((row) => /tip\s*to\s*tip/i.test(row.type)),
    latestTtt: parsed.latestTtt,
  });
}

const rank = { cow: 0, heifer: 1, bull: 2, "herd-sire": 3, prospect: 4, calf: 5, forsale: 6, next: 7 };
animals.sort((a, b) => {
  const ag = Math.min(...(a.groups.length ? a.groups.map((g) => rank[g] ?? 9) : [9]));
  const bg = Math.min(...(b.groups.length ? b.groups.map((g) => rank[g] ?? 9) : [9]));
  if (ag !== bg) return ag - bg;
  return a.name.localeCompare(b.name);
});

const catalog = {
  source: "https://www.blueduckfarmtx.com/",
  retrieved: "2026-12-12",
  farmUrl: "https://www.blueduckfarmtx.com",
  animals,
};

const out = path.join(__dirname, "catalog.json");
fs.writeFileSync(out, JSON.stringify(catalog, null, 2) + "\n");
const spots = animals.filter((a) => a.spotlight);
console.log(`catalog ${animals.length} animals, ${spots.length} spotlight photos`);
if (problems.length) console.log(problems.join("\n"));
const missingPed = spots.filter((a) => !a.sire || !a.dam);
if (missingPed.length) {
  console.log("spotlight missing a parent:");
  missingPed.forEach((a) => console.log(` - ${a.name}`));
}
