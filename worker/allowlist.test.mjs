import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedTarget } from "./src/index.js";

test("allows public Hired Hand pages and photos", () => {
  assert.equal(
    isAllowedTarget("https://www.blueduckfarmtx.com/Default.aspx?AnimalID=7ed1f1d1-0c93-4095-9519-f621d1ff7504&Name=WHISKEY"),
    true
  );
  assert.equal(isAllowedTarget("https://www.blueduckfarmtx.com/Cows"), true);
  assert.equal(isAllowedTarget("https://www.blueduckfarmtx.com/sitemap.xml"), true);
  assert.equal(
    isAllowedTarget("https://media.hiredhandsoftware.com/photos/Untitleddesign-3.jpeg"),
    true
  );
  assert.equal(
    isAllowedTarget("https://www.blueduckfarmtx.com/Sites/1104/Skins/images/logo.png"),
    true
  );
  assert.equal(isAllowedTarget("https://ranch.example/Sites/12/images/brand.jpg"), true);
  assert.equal(isAllowedTarget("https://ranch.example/apple-touch-icon.png"), true);
  assert.equal(
    isAllowedTarget("https://otherranch.example/PrinterFriendlyAnimalDetails.aspx?AnimalID=12345"),
    true
  );
});

test("rejects open-proxy and private targets", () => {
  assert.equal(isAllowedTarget("http://www.blueduckfarmtx.com/Cows"), false);
  assert.equal(isAllowedTarget("https://user:pass@www.blueduckfarmtx.com/Cows"), false);
  assert.equal(isAllowedTarget("https://127.0.0.1/Default.aspx?AnimalID=1"), false);
  assert.equal(isAllowedTarget("https://localhost/Cows"), false);
  assert.equal(isAllowedTarget("https://evil.example/phish?AnimalID=1"), false);
  assert.equal(isAllowedTarget("https://www.blueduckfarmtx.com/"), false);
  assert.equal(isAllowedTarget("https://www.blueduckfarmtx.com/secret.png"), false);
  assert.equal(isAllowedTarget("https://media.hiredhandsoftware.com/photos/../secret.txt"), false);
  assert.equal(isAllowedTarget("https://media.hiredhandsoftware.com/other/pic.jpg"), false);
  assert.equal(isAllowedTarget("not a url"), false);
});
