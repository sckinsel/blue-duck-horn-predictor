import test from "node:test";
import assert from "node:assert/strict";
import { animalPayload } from "./src/index.js";

const WHISKEY = "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=7ed1f1d1-0c93-4095-9519-f621d1ff7504";
const BREEZY = "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=dfd3df65-a73e-4b00-9ce2-e94fa55b292f";

async function page(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "BlueDuckHornPredictor/1.0" },
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(response.ok, true);
  return response.text();
}

test("latest tip-to-tip comes from the Hired Hand measurement table", async () => {
  const whiskey = animalPayload(await page(WHISKEY), WHISKEY);
  assert.match(whiskey.name, /WHISKEY GIRL/);
  assert.equal(whiskey.dob, "2021-04-23");
  assert.equal(whiskey.sex, "cow");
  assert.equal(whiskey.latestTtt, 85.5);
  assert.equal(whiskey.latestTttDate, "2026-11-30");
  assert.match(whiskey.photoUrl, /^https:\/\/media\.hiredhandsoftware\.com\/photos\/.+\.jpe?g$/i);
  assert.equal(whiskey.pedigree.sire, "WHISKEY BENT BCB");
  assert.equal(whiskey.pedigree.dam, "Reds Rangerette HCL");
  assert.equal(whiskey.pedigree.pgs, "FIFTY-FIFTY BCB");
  assert.equal(whiskey.pedigree.pgd, "QUEEN BEE BCB");
  assert.equal(whiskey.pedigree.mgs, "BIG RED HR");
  assert.equal(whiskey.pedigree.mgd, "HL RIO'S RANGERETTE");

  const breezy = animalPayload(await page(BREEZY), BREEZY);
  assert.equal(breezy.name, "🔵🦆 Breezy Becca");
  assert.equal(breezy.sex, "cow");
  assert.equal(breezy.latestTtt, 32);
  assert.equal(breezy.latestTttDate, "2026-11-30");
  assert.equal(breezy.pedigree.sire, "CV CASANOVAS MAGNUM");
  assert.equal(breezy.pedigree.dam, "BRR Becca's Tuff Miss");
});
