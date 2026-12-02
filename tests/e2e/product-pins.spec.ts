import { test, expect } from '@playwright/test';

test('a tag on the picture opens its product and closing returns to the picture', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // Keep the saved product details: no live eShop lookup.
  await page.route('**/api/eshop-product?*', (route) => route.fulfill({ json: { products: [] } }));
  await page.route('**/api/catalog', async (route) => {
    const response = await route.fetch();
    const catalog = await response.json();
    const kit = catalog.contents.find((content: { id: string }) => content.id === 'kit-a');
    const first = kit.eshopProducts[0];
    const grey = { ...first, url: `${first.url}&colour=grey`, title: first.title.replace('奶油白配橡木紋', '深灰'), sku: 'GREY-1' };
    kit.eshopProducts.push(grey);
    kit.productPins = [
      { id: 'a', ref: kit.files[0], urls: [first.url, grey.url], x: 0.25, y: 0.25 },
      { id: 'b', ref: kit.files[0], urls: [kit.eshopProducts[1].url], x: 0.75, y: 0.75 },
    ];
    await route.fulfill({ response, json: catalog });
  });
  await page.goto('/?folder=unit-a&content=kit-a');
  const pins = page.locator('.viewer .product-pin');
  await expect(pins).toHaveCount(2);
  // The tag sits at 25% of the drawn picture.
  const offset = await page.locator('.viewer .paper img').evaluate((image: HTMLImageElement) => {
    const box = image.getBoundingClientRect();
    const width = image.naturalWidth * Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
    const tag = document.querySelector('.product-pin')!.getBoundingClientRect();
    return (tag.left + tag.width / 2 - (box.left + (box.width - width) / 2)) / width;
  });
  expect(offset).toBeCloseTo(0.25, 2);
  await page.screenshot({ path: testInfo.outputPath('pins.png') });

  await pins.nth(1).click();
  const panel = page.locator('#shopping-panel');
  await expect(panel.locator('.product-detail')).toBeVisible();
  await expect(panel.getByText('2 / 3')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('pin-open.png') });
  await panel.getByRole('button', { name: '收起相關產品' }).click();
  await expect(panel).toHaveCount(0);
  await expect(pins.nth(1)).toBeFocused();

  // One tag, two colours: switch between them in the panel.
  await pins.first().click();
  const options = panel.getByRole('group', { name: '選擇款式' }).getByRole('button');
  await expect(options).toHaveText(['奶油白配橡木紋', '深灰']);
  await options.nth(1).click();
  await expect(options.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByText('GREY-1')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('options.png') });
  await panel.getByRole('button', { name: '收起相關產品' }).click();
  await expect(pins.first()).toBeFocused();
  // The showroom only reads tags; there is nothing here to add or move one.
  await expect(page.getByRole('button', { name: /標記產品/ })).toHaveCount(0);

  // Tapping the picture hides the tags with everything else.
  await page.locator('.viewer .paper img').click({ position: { x: 640, y: 250 } });
  await expect(pins.first()).toBeHidden();
});

test('CMS: one tag takes several eShop links and is saved with its products', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const base = 'https://www.pricerite.com.hk/hk/zh-hk/products/furniture/sofa/qa-';
  await page.route('**/api/eshop-product', (route) => {
    const { url } = route.request().postDataJSON();
    return route.fulfill({ json: { url, title: `QA 梳化 - ${url.endsWith('1') ? '米白' : '深灰'}`, brand: 'QA', sku: url.slice(-6), description: '', image: '', fetchedAt: '2026-12-02T00:00:00Z' } });
  });
  let saved: { productPins: { urls: string[]; ref: string; x: number; y: number }[]; eshopProducts: { url: string }[]; files: string[] } | undefined;
  await page.route('**/api/save', async (route) => {
    saved = route.request().postDataJSON().payload;
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto('/?folder=unit-a&cms=1');
  await page.getByRole('textbox', { name: '搜尋此目錄' }).fill('小空間');
  await page.getByRole('button', { name: '編輯 小空間，大可能' }).click();
  await page.getByRole('button', { name: /^標記產品：效果圖/ }).click();
  const dialog = page.locator('.pin-editor-modal');
  const frame = dialog.locator('.pin-editor-frame');
  const box = (await frame.boundingBox())!;
  await frame.click({ position: { x: box.width * 0.3, y: box.height * 0.4 } });
  await dialog.getByLabel('eShop 產品連結').fill(`${base}000001\n${base}000002`);
  await dialog.getByRole('button', { name: '加入產品' }).click();
  await expect(dialog.getByRole('heading', { name: '標記 1：2 件產品' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('tagging.png') });
  // Unticking every product keeps the spot open; ticking again restores it.
  const ticked = dialog.getByRole('checkbox', { checked: true });
  await ticked.first().uncheck();
  await ticked.first().uncheck();
  await expect(dialog.getByRole('heading', { name: '這個位置是哪件產品？' })).toBeVisible();
  await dialog.getByRole('checkbox', { name: /米白/ }).last().check();
  await dialog.getByRole('checkbox', { name: /深灰/ }).check();
  await dialog.getByRole('button', { name: '完成這個標記' }).click();
  await expect(dialog.getByText('另有 1 件')).toBeVisible();

  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await dialog.getByRole('button', { name: '完成這個標記' }).click();
  // A second tag with a product the content already had.
  await frame.click({ position: { x: box.width * 0.2, y: box.height * 0.8 } });
  await dialog.getByRole('checkbox').first().check();
  await dialog.getByRole('button', { name: '完成這個標記' }).click();
  await page.screenshot({ path: testInfo.outputPath('tagged.png') });
  await dialog.getByRole('button', { name: '完成', exact: true }).click();
  await expect(page.getByRole('button', { name: /^標記產品：效果圖/ })).toHaveText('已有 2 個標記');
  await page.getByRole('button', { name: '發布內容' }).click();
  await expect.poll(() => saved?.productPins.length).toBe(2);
  expect(saved!.productPins[0]).toMatchObject({ urls: [`${base}000001`, `${base}000002`], ref: saved!.files[1] });
  expect(saved!.productPins[0].x).toBeCloseTo(0.6, 1);
  expect(saved!.productPins[0].y).toBeCloseTo(0.5, 1);
  expect(saved!.eshopProducts).toHaveLength(4);
});
