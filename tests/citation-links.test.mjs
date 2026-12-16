/** 17 December 2026 (DESIGN-DECISIONS section 240): the body map's BodyParts3D citation pointed at the archive's folder
 * address, https://dbarchive.biosciencedbc.jp/en/bodyparts3d/, which answers 404 (checked with a HEAD request and a
 * browser-like GET, twice); the archive's download page answers, and the game's own licence links (ns-assets
 * LICENCE_LINKS) already name it. The citation now names the same page as the licence links. Pure checks of the data;
 * whether a page answers is not tested here (no network in the tests). */
import test from 'node:test';
import assert from 'node:assert/strict';

const BM = await import('../scene/src/ns-bodymap.mjs');
const AS = await import('../scene/src/ns-assets.mjs');

test('the BodyParts3D citation names the download page the licence links name, not the folder address', () => {
  const c = BM.BODY_MOTOR_MAP.citations.find(x => x.key === 'BODYPARTS3D');
  assert.ok(c, 'the body map cites BodyParts3D');
  assert.equal(c.doi_or_url, AS.LICENCE_LINKS.source);
  assert.notEqual(c.doi_or_url, 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/', 'the folder address answers 404');
  assert.equal(c.verified, false, 'only that the page answers was checked, not its words');
});

test('every citation has an https address or a DOI', () => {
  for (const c of BM.BODY_MOTOR_MAP.citations) {
    const a = String(c.doi_or_url || '');
    assert.ok(/^https:\/\//.test(a) || /^10\.\d{4,}\//.test(a), `${c.key}: ${a}`);
  }
});
