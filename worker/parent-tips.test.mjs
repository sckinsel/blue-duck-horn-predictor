import test from "node:test";
import assert from "node:assert/strict";
import { animalPayload, attachParentTips, parentTipFromHtml } from "./src/index.js";

const PAGE = "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=child";

const CHILD = `
<h2 class="PageHeadingTitle">JEST A JUNGLE CAT</h2>
<table id="pedigree">
  <tr>
    <td rowspan="4">JEST A JUNGLE CAT</td>
    <td rowspan="4"><div class="line"></div></td>
    <td rowspan="2">
      <div class="pedigreeLink"><span><a href="http://www.blueduckfarmtx.com/Default.aspx?AnimalID=sire-id">JEST IRON 70″</a></span></div>
    </td>
    <td rowspan="2"><div class="line"></div></td>
    <td>IRON MAN</td>
  </tr>
  <tr><td>JEST BELLE</td></tr>
  <tr>
    <td rowspan="2">
      <div class="pedigreeLink"><span><a href="Default.aspx?AnimalID=dam-id">JUNGLE QUEEN</a></span></div>
    </td>
    <td rowspan="2"><div class="line"></div></td>
    <td>JUNGLE KING</td>
  </tr>
  <tr><td>QUEEN BEE</td></tr>
</table>
`;

function parentPage(inches, date) {
  return `
    <h2 class="PageHeadingTitle">Parent</h2>
    <a href="Default.aspx?AnimalID=parent">Parent</a>
    <table>
      <tr><td>Tip to Tip</td><td>${inches}</td><td>${date}</td></tr>
    </table>
  `;
}

test("sire and dam pages are read in parallel and keep the larger tape", async () => {
  const payload = animalPayload(CHILD, PAGE);
  const calls = [];
  let pending = 0;
  let maxPending = 0;
  const load = (url) => {
    calls.push(url);
    pending += 1;
    maxPending = Math.max(maxPending, pending);
    return new Promise((resolve) => {
      setTimeout(() => {
        pending -= 1;
        if (url.includes("sire-id")) resolve(parentPage("88.5000", "11/2/2024"));
        else resolve(parentPage("62", "6/1/2023"));
      }, 30);
    });
  };

  await attachParentTips(payload, CHILD, PAGE, load);

  assert.equal(maxPending, 2);
  assert.deepEqual(calls.sort(), [
    "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=dam-id",
    "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=sire-id",
  ]);
  assert.deepEqual(payload.pedigree.sireTtt, { ttt: 88.5, date: "2024-11-02" });
  assert.deepEqual(payload.pedigree.damTtt, { ttt: 62, date: "2023-06-01" });
});

test("a failed parent fetch falls back to the inline pedigree tape or null", async () => {
  const payload = animalPayload(CHILD, PAGE);
  await attachParentTips(payload, CHILD, PAGE, async (url) => {
    if (url.includes("sire-id")) throw new Error("timeout");
    return "<html>not a herd page</html>";
  });
  assert.deepEqual(payload.pedigree.sireTtt, { ttt: 70, date: null });
  assert.equal(payload.pedigree.damTtt, null);
});

test("an inline tape larger than the page tape is kept", () => {
  const html = parentPage("40", "1/1/2024");
  assert.deepEqual(
    parentTipFromHtml(html, "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=sire-id", { ttt: 91.25, date: null }),
    { ttt: 91.25, date: null }
  );
});

test("a disallowed parent link is not fetched", async () => {
  const html = `
    <h2 class="PageHeadingTitle">Calf</h2>
    <table id="pedigree">
      <tr>
        <td>Calf</td>
        <td><a href="https://evil.example/phish?AnimalID=1">SIRE 80″</a></td>
      </tr>
      <tr><td></td><td><a href="https://www.blueduckfarmtx.com/Default.aspx?AnimalID=dam-ok">DAM</a></td></tr>
    </table>
  `;
  const payload = animalPayload(html, PAGE);
  const calls = [];
  await attachParentTips(payload, html, PAGE, async (url) => {
    calls.push(url);
    return null;
  });
  assert.deepEqual(calls, ["https://www.blueduckfarmtx.com/Default.aspx?AnimalID=dam-ok"]);
  assert.deepEqual(payload.pedigree.sireTtt, { ttt: 80, date: null });
  assert.equal(payload.pedigree.damTtt, null);
});
