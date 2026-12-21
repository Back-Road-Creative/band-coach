// On a phone the instrument sheet shows each variant list as a short "More" chip. Its accessible name has to
// name the instrument ("More Ukulele variants"), not just "More". Release file;
// the name is read from the browser's accessibility tree (CDP), not from our own attributes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withAcceptancePage } from '../helpers/browser.mjs';

async function chipName(page, mod) {
  await page.cdp.send('Accessibility.enable');
  const { result } = await page.cdp.send('Runtime.evaluate', { expression: `document.querySelector('.picker-variant-group[data-mod-group="${mod}"] > details > summary')` });
  const { nodes } = await page.cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
  return nodes[0].name.value.replace(/^\s*▸/, '').replace(/\s+/g, ' ').trim(); // the closed-disclosure arrow is drawn by CSS and is part of the computed name
}

for (const want of ['More Ukulele variants']) {
  test('phone: the More chip\'s accessible name names its instrument', async (t) => {
    await withAcceptancePage(t, {}, async (page) => {
      await page.setViewport({ width: 390, height: 844, mobile: true, deviceScaleFactor: 2 });
      await page.waitFor("document.querySelector('.picker-variant-group[data-mod-group=\"uke\"] summary')");
      assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.picker-variant-group[data-mod-group=\"uke\"] .variant-more')).display"), 'inline', 'the short chip is the one showing on a phone');
      assert.equal(await chipName(page, 'uke'), want);
    });
  });
}
