import test from 'node:test';
import assert from 'node:assert/strict';
import { initialCatalog } from '../src/lib/seed';
import { schemas } from '../src/lib/validation';
import { containedBox, pinOptionLabels, validPins } from '../src/lib/product-pins';

const kit = initialCatalog(true).contents.find((content) => content.id === 'kit-a')!;
const pin = { id: 'pin-1', ref: kit.files[1], urls: kit.eshopProducts.map((product) => product.url), x: 0.25, y: 0.75 };

test('product tags survive saving and older content without tags stays valid', () => {
  assert.deepEqual(schemas.content.parse({ ...kit, productPins: [pin] }).productPins, [pin]);
  assert.equal(schemas.content.safeParse(kit).success, true);
});

test('tags are dropped with their picture or product, and cannot be saved without them', () => {
  const replaced = { ...kit, productPins: [pin], files: kit.files.map((ref, i) => (i === 1 ? 'asset:new.jpg' : ref)) };
  const unlinked = { ...kit, productPins: [pin], eshopProducts: [] };
  for (const content of [replaced, unlinked]) {
    assert.deepEqual(validPins(content), []);
    assert.equal(schemas.content.safeParse(content).success, false);
  }
  assert.equal(schemas.content.safeParse({ ...kit, productPins: [{ ...pin, x: 1.2 }] }).success, false);
});

test('tags follow the drawn picture, not the empty space around it', () => {
  const stage = { left: 0, top: 0, width: 1200, height: 600 };
  const portrait = { width: 500, height: 1000 };
  assert.deepEqual(containedBox(stage, portrait), { left: 450, top: 0, width: 300, height: 600 });
  assert.equal(containedBox(stage, portrait, { x: 1, y: 0.5 })!.left, 900);
  assert.equal(containedBox(stage, { width: 0, height: 0 }), null);
});

test('one tag can hold several products and keeps the rest when one is unlinked', () => {
  const left = kit.eshopProducts.slice(1);
  assert.deepEqual(validPins({ ...kit, productPins: [pin], eshopProducts: left })[0].urls, left.map((product) => product.url));
  assert.equal(schemas.content.safeParse({ ...kit, productPins: [{ ...pin, urls: [] }] }).success, false);
});

test('products on one tag are told apart by colour, then size, then name', () => {
  assert.deepEqual(pinOptionLabels(['ABC 梳化 900W x 800D x 700Hmm - 米白', 'ABC 梳化 900W x 800D x 700Hmm - 深灰']), ['米白', '深灰']);
  assert.deepEqual(pinOptionLabels(['ABC 床 900W x 1900D x 700Hmm', 'ABC 床 1200W x 1900D x 700Hmm']), ['900W x 1900D x 700Hmm', '1200W x 1900D x 700Hmm']);
  assert.deepEqual(pinOptionLabels(['ABC 床 - 米白', 'DEF 櫃 - 米白']), ['ABC 床 - 米白', 'DEF 櫃 - 米白']);
});
