import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { initialCatalog } from '../../src/lib/seed';
test('five entry points, hierarchy and branch-scoped attribute search', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '想找甚麼銷售資料？' })).toBeVisible();
  await expect(page.locator('.directory-entry')).toHaveCount(5);
  await expect(page.locator('.sidebar, .hero, .tip-line, footer')).toHaveCount(0);
  await mkdir('qa', { recursive: true });
  await page.screenshot({ path: 'qa/home-desktop.png', fullPage: true });
  await page.getByRole('button', { name: /新屋入伙.*New Housing.*個資料夾/ }).click();
  const library = page.getByRole('dialog', { name: '新屋入伙', exact: true });
  await library.getByRole('button', { name: '私人屋苑', exact: true }).click();
  await expect(library).toBeVisible();
  await library.getByRole('button', { name: '示例屋苑 A', exact: true }).click();
  await expect(library.getByRole('navigation', { name: '資料夾路徑' })).toContainText('示例屋苑 A');
  await library.getByRole('searchbox', { name: '在資料夾內搜尋' }).fill('米白色 梳化');
  await expect(library.locator('.case-card')).toHaveCount(1);
  await library.getByRole('searchbox', { name: '在資料夾內搜尋' }).fill('DEMO-002');
  await expect(library.getByRole('heading', { name: '沒有相符資料' })).toBeVisible();
  await page.goto('/?folder=estate-a');
  await expect(page.getByRole('heading', { name: '示例屋苑 A', exact: true })).toBeVisible();
  await expect(page.locator('.search-bar .scope-tag')).toHaveCount(0);
  await page.getByRole('searchbox', { name: '搜尋此目錄' }).fill('米白色');
  await page.getByRole('button', { name: '搜尋', exact: true }).click();
  await expect(page.getByRole('heading', { name: '小空間，大可能' })).toBeVisible();
  await expect(page.locator('.search-content-entry')).toHaveCount(1);
  await page.getByRole('searchbox', { name: '搜尋此目錄' }).fill('DEMO-002');
  await page.getByRole('button', { name: '搜尋', exact: true }).click();
  await expect(page.getByRole('heading', { name: '找不到相關內容' })).toBeVisible();
  await page.getByRole('searchbox', { name: '搜尋此目錄' }).fill('草稿');
  await page.getByRole('button', { name: '搜尋', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('「草稿」找到 0 項結果');
  expect(errors).toEqual([]);
});
test('viewer rotates, retains page and panel state, odd final page is single', async ({ page }) => {
  await page.goto('/?folder=unit-a&content=kit-a');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: '返回目錄' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: '放大', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: '返回目錄' })).toBeFocused();
  await expect(page.locator('.paper')).toHaveCount(2);
  await page.getByRole('button', { name: '單頁', exact: true }).click();
  await expect(page.locator('.paper')).toHaveCount(1);
  await page.getByRole('button', { name: '放大', exact: true }).click();
  await expect(page.getByRole('button', { name: /目前縮放 125%/ })).toBeVisible();
  await page.getByRole('button', { name: /目前縮放 125%/ }).click();
  await expect(page.getByRole('button', { name: /目前縮放 100%/ })).toBeVisible();
  await page.getByRole('button', { name: '雙頁', exact: true }).click();
  await expect(page.locator('.paper')).toHaveCount(2);
  await page.screenshot({ path: 'qa/viewer-landscape.png', fullPage: true });
  await page.getByRole('button', { name: '下一頁' }).click();
  await expect(page.locator('.paper')).toHaveCount(2);
  await expect(page.locator('.paper').first()).toHaveAttribute('data-page', '3');
  await page.getByRole('button', { name: '下一頁' }).click();
  await expect(page.locator('.paper')).toHaveCount(1);
  await expect(page.locator('.paper')).toHaveAttribute('data-page', '5');
  await page.getByRole('button', { name: '上一頁' }).click();
  await page.getByRole('button', { name: '查看相關產品', exact: true }).click();
  await expect(page.getByRole('heading', { name: '相關產品及優惠' })).toBeVisible();
  await expect(page.locator('.paper').first()).toHaveAttribute('data-page', '3');
  await page.screenshot({ path: 'qa/viewer-panel.png', fullPage: true });
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.locator('.viewer')).toHaveClass(/portrait/);
  await expect(page.locator('.reader-area')).toBeHidden();
  await page.getByRole('button', { name: '收起相關產品', exact: true }).click();
  await expect(page.locator('.paper').first()).toHaveAttribute('data-page', '3');
  await page.getByRole('button', { name: '單頁', exact: true }).click();
  await page.getByRole('button', { name: '下一頁' }).click();
  await expect(page.locator('.paper')).toHaveAttribute('data-page', '4');
  await page.screenshot({ path: 'qa/viewer-portrait.png', fullPage: true });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await expect(page.locator('.paper')).toHaveCount(1);
  await page.getByRole('button', { name: '雙頁', exact: true }).click();
  await expect(page.locator('.paper').first()).toHaveAttribute('data-page', '4');
  await expect(page.locator('.paper')).toHaveCount(2);
  await page.getByRole('button', { name: '返回目錄' }).click();
  await expect(page).toHaveURL(/folder=unit-a$/);
});
test('viewer keeps keyboard focus inside and returns it to the opened result', async ({ page }) => {
  await page.goto('/?q=RIVO');
  const result = page.locator('#library-dialog .case-card').filter({ has: page.getByRole('heading', { name: '小空間，大可能', exact: true }) });
  await result.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '返回目錄' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: '放大', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: '返回目錄' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.viewer')).toHaveCount(0);
  await expect(page.locator('#library-dialog')).toBeVisible();
  await expect(result).toBeFocused();
});
test('CMS selects descendant destination, uploads, previews, publishes and unpublishes', async ({
  page,
}) => {
  const name = `QA 圖片 ${Date.now()}`;
  await page.goto('/?folder=estate-a&cms=1');
  await expect(page.locator('.cms-shell')).toBeVisible();
  await page.getByRole('button', { name: '上載內容' }).click();
  const destination = page.getByLabel('上載目的地', { exact: false });
  await expect(destination.locator('option')).toHaveCount(2);
  await destination.selectOption('unit-a');
  await page.getByLabel('顯示名稱', { exact: false }).fill(name);
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlVQAAAAASUVORK5CYII=',
    'base64',
  );
  for (const index of [4, 2, 1, 3]) {
    await page
      .getByLabel(new RegExp(`^上載第 ${index} 張：`))
      .setInputFiles({ name: 'qa.png', mimeType: 'image/png', buffer: png });
    await expect(
      page.getByRole('button', { name: new RegExp(`^移除第 ${index} 張：`) }),
    ).toBeEnabled();
    if (index === 2) await expect(page.getByRole('button', { name: '發布內容' })).toBeDisabled();
    if (index === 1) await expect(page.getByRole('button', { name: '發布內容' })).toBeEnabled();
  }
  await expect(page.getByRole('button', { name: '發布內容' })).toBeEnabled();
  await page.getByRole('textbox', { name: /^關鍵字/ }).fill('QA驗收');
  await page.getByRole('button', { name: '直向預覽', exact: true }).click();
  await expect(page.locator('.viewer .paper')).toHaveCount(1);
  await page.getByRole('button', { name: '返回目錄' }).click();
  await page.screenshot({ path: 'qa/cms-upload.png', fullPage: true });
  await page.getByRole('button', { name: '儲存草稿' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await page.goto('/?folder=unit-a');
  await expect(page.getByRole('heading', { name: '450–550 呎 / 2–3 人' })).toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
  await page.goto('/?folder=unit-a&cms=1');
  await expect(page.locator('.cms-shell')).toBeVisible();
  // The table pages 10 rows at a time, so find the QA entry by name first.
  await page.getByRole('textbox', { name: '搜尋此目錄' }).fill(name);
  await page
    .getByRole('row')
    .filter({ hasText: name })
    .getByRole('button', { name: '編輯' })
    .click();
  await page.getByRole('button', { name: '發布內容' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await page.goto('/?folder=unit-a');
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await page.goto('/?folder=unit-a&cms=1');
  await expect(page.locator('.cms-shell')).toBeVisible();
  // The table pages 10 rows at a time, so find the QA entry by name first.
  await page.getByRole('textbox', { name: '搜尋此目錄' }).fill(name);
  await page
    .getByRole('row')
    .filter({ hasText: name })
    .getByRole('button', { name: '編輯' })
    .click();
  await page.getByRole('combobox', { name: /^狀態/ }).selectOption('archived');
  await page.getByRole('button', { name: '儲存並下架' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await page.goto('/?folder=unit-a');
  await expect(page.getByRole('heading', { name: '450–550 呎 / 2–3 人' })).toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
});
test('API rejects cross-origin writes and sibling upload destinations', async ({ request, baseURL }) => {
  const session = await request.get('/api/session');
  expect((await session.json()).session).toMatchObject({ role: 'admin', demo: true });
  const cms = await request.get('/api/catalog?cms=1');
  expect(cms.ok()).toBe(true);
  const data = await cms.json();
  const content = {
    ...data.contents.find((c: { id: string }) => c.id === 'kit-a'),
    id: `qa-invalid-${Date.now()}`,
    folderId: 'unit-b',
  };
  const noOrigin = await request.post('/api/save', {
    data: { entity: 'content', payload: content, originFolder: 'estate-a' },
  });
  expect(noOrigin.status()).toBe(403);
  const wrong = await request.post('/api/save', {
    headers: { Origin: new URL(baseURL!).origin },
    data: { entity: 'content', payload: content, originFolder: 'estate-a' },
  });
  expect(wrong.status()).toBe(400);
  const missingEffect = await request.post('/api/save', {
    headers: { Origin: new URL(baseURL!).origin },
    data: {
      entity: 'content',
      originFolder: 'estate-a',
      payload: {
        ...data.contents.find((c: { id: string }) => c.id === 'kit-a'),
        id: `qa-incomplete-${Date.now()}`,
        folderId: 'unit-a',
        status: 'published',
        files: ['/demo/sales-kit-floorplan.svg', '', '', '', ''],
      },
    },
  });
  expect(missingEffect.status()).toBe(400);
  expect(JSON.stringify(await missingEffect.json())).toContain('平面圖及效果圖');
  const globalSearch = await request.get('/api/catalog?q=DEMO-002');
  expect((await globalSearch.json()).contents.some((item: { id: string }) => item.id === 'kit-b')).toBe(true);
  const search = await request.get('/api/catalog?folder=estate-a&q=DEMO-002');
  expect((await search.json()).contents).toEqual([]);
});
test('CMS warns before discarding unsaved content and keeps the edits if cancelled', async ({ page }) => {
  await page.goto('/?folder=housing&cms=1');
  await expect(page.locator('.cms-shell')).toBeVisible();
  await page.getByRole('button', { name: '上載內容' }).click();
  const name = page.getByLabel('顯示名稱', { exact: false });
  await name.fill('尚未儲存');
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('未儲存');
    await dialog.dismiss();
  });
  // The editor closes only from its header button (Figma 管理员视图 has no 取消).
  await page.getByRole('button', { name: '關閉', exact: true }).click();
  await expect(name).toHaveValue('尚未儲存');
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('未儲存');
    await dialog.accept();
  });
  await page.getByRole('button', { name: '關閉', exact: true }).click();
  await expect(name).toHaveCount(0);
});
test('mobile and tablet layouts do not overflow; scenes show six configured entries', async ({
  page,
}) => {
  for (const viewport of [
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.locator('.directory-entry')).toHaveCount(5);
    await expect(page.locator('.frontline')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `qa/home-${viewport.width}.png`, fullPage: true });
  }
  await page.goto('/?folder=scenes');
  await expect(page.locator('.directory-entry')).toHaveCount(6);
  await page.getByRole('searchbox', { name: '搜尋此目錄' }).fill('私樓');
  await page.getByRole('button', { name: '搜尋', exact: true }).click();
  await expect(page.locator('.directory-entry')).toHaveCount(1);
});

test('homepage searches all roots, retains query after viewing; CMS remains available', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.directory-entry')).toHaveCount(5);
  const search = page.getByRole('searchbox', { name: '搜尋全部銷售資料' });
  await search.fill('米白色 梳化');
  await search.press('Enter');
  await expect(page.locator('#library-dialog .case-card')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: '小空間，大可能' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '讓日常，多一點舒適' })).toBeVisible();
  await page.locator('#library-dialog .case-card').filter({ has: page.getByRole('heading', { name: '小空間，大可能', exact: true }) }).click();
  await page.getByRole('dialog').getByRole('button', { name: '返回目錄', exact: true }).click();
  await expect(search).toHaveValue('米白色 梳化');
  await expect(page.locator('#library-dialog .case-card')).toHaveCount(2);
  await page.getByRole('button', { name: '關閉搜尋結果', exact: true }).click();
  await expect(page.locator('.directory-entry')).toHaveCount(5);
  await page.getByRole('button', { name: '內容管理', exact: true }).click();
  await expect(page.getByRole('heading', { name: '選擇管理目錄' })).toBeVisible();
  await expect(page.locator('.cms-shell')).toBeVisible();
  await expect(page.getByRole('heading', { name: '選擇管理目錄' })).toBeVisible();
  await expect(page.locator('.sidebar')).toBeVisible();
  await page.getByRole('button', { name: '返回展示', exact: true }).click();
  await expect(page.getByRole('heading', { name: '想找甚麼銷售資料？' })).toBeVisible();
  await expect(page.locator('.sidebar')).toHaveCount(0);
  await page.getByRole('button', { name: '內容管理', exact: true }).click();
  await expect(page.getByRole('heading', { name: '選擇管理目錄' })).toBeVisible();
});

test('PDF uploads and renders each page as a real canvas, one at a time', async ({
  page,
  request,
  baseURL,
}) => {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R] /Count 3 >>',
  ];
  for (let i = 0; i < 3; i++) {
    const stream = `0.8 0.85 0.7 rg 40 40 320 440 re f 0.2 0.3 0.2 rg 70 ${100 + i * 80} 260 50 re f`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 520] /Resources << >> /Contents ${4 + i * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  }
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 9\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => `${String(n).padStart(10, '0')} 00000 n \n`)
    .join('')}trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const uploaded = await request.post('/api/upload', {
    headers: { Origin: new URL(baseURL!).origin },
    multipart: { file: { name: 'qa.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) } },
  });
  expect(uploaded.ok(), `upload status ${uploaded.status()}: ${await uploaded.text()}`).toBe(true);
  const { ref } = await uploaded.json();
  // Warm the asset-access snapshot before this new file is referenced. Once
  // the catalog changes, access must update immediately in either direction.
  const assetPath = `/api/asset?ref=${encodeURIComponent(ref)}`;
  expect((await request.get(assetPath)).status()).toBe(404);
  const id = `qa-pdf-${Date.now()}`;
  const saved = await request.post('/api/save', {
    headers: { Origin: new URL(baseURL!).origin },
    data: {
      entity: 'content',
      originFolder: 'unit-a',
      payload: {
        id,
        folderId: 'unit-a',
        name: 'QA PDF',
        type: 'pdf',
        files: [ref],
        fileName: 'qa.pdf',
        cover: '',
        keywords: 'QA驗收',
        tags: [],
        eshopProducts: [],
        productIds: [],
        status: 'published',
        order: 99,
        updatedAt: '',
      },
    },
  });
  expect(saved.ok()).toBe(true);
  expect((await request.get(assetPath)).status()).toBe(200);
  await page.goto(`/?folder=unit-a&content=${id}`);
  // One page at a time, as in the design.
  await expect(page.locator('.paper canvas')).toHaveCount(1);
  await expect(page.locator('.paper canvas').first()).toHaveAttribute('width', '640');
  await page.getByRole('button', { name: '下一頁' }).click();
  await expect(page.locator('.paper')).toHaveAttribute('data-page', '2');
  await page.getByRole('button', { name: '下一頁' }).click();
  await expect(page.locator('.paper canvas')).toHaveCount(1);
  await expect(page.locator('.paper')).toHaveAttribute('data-page', '3');
  await expect(page.getByRole('button', { name: '下一頁' })).toBeDisabled();
  await page.screenshot({ path: 'qa/pdf-last-page.png', fullPage: true });
  const deleted = await request.post('/api/save', {
    headers: { Origin: new URL(baseURL!).origin },
    data: { action: 'delete', entity: 'content', id },
  });
  expect(deleted.ok()).toBe(true);
  expect((await request.get(assetPath)).status()).toBe(404);
});

test('Back clears home search and cancels a pending folder search', async ({ page }) => {
  await page.goto('/');
  const homeSearch = page.getByRole('searchbox', { name: '搜尋全部銷售資料' });
  await homeSearch.fill('RIVO');
  await homeSearch.press('Enter');
  await expect(page.locator('#library-dialog')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#library-dialog')).toHaveCount(0);
  await expect(homeSearch).toHaveValue('');
  await page.goto('/?folder=estate-a');
  const folderSearch = page.getByRole('searchbox', { name: '搜尋此目錄' });
  await folderSearch.fill('米白色');
  await folderSearch.press('Enter');
  await expect(page).toHaveURL((url) => url.searchParams.get('q') === '米白色');
  await folderSearch.fill('DEMO-002');
  await page.goBack();
  await expect(folderSearch).toHaveValue('');
  // Wait beyond the input debounce to prove that its stale navigation is cancelled.
  await page.waitForTimeout(400);
  await expect(page).toHaveURL((url) => !url.searchParams.has('q'));
  await expect(folderSearch).toHaveValue('');
});

test('selected colour chips keep their exact membership instead of substring matches', async ({ page }) => {
  const data = initialCatalog(true);
  data.products[0].colour = '米白色';
  data.products[1].colour = '白色';
  data.contents.find((item) => item.id === 'kit-a')!.productIds = [data.products[0].id];
  data.contents.find((item) => item.id === 'kit-b')!.productIds = [data.products[1].id];
  await page.route('**/api/catalog*', (route) => route.fulfill({ json: data }));
  await page.goto('/');
  await page.getByRole('button', { name: '顏色', exact: true }).click();
  const library = page.locator('#library-dialog');
  await library.getByRole('button').filter({ has: page.getByText('白色', { exact: true }) }).click();
  await expect(library.locator('.case-card')).toHaveCount(1);
  await expect(library.getByRole('heading', { name: '靈活工作角落', exact: true })).toBeVisible();
  await expect(library.getByRole('heading', { name: '小空間，大可能', exact: true })).toHaveCount(0);
});

test.afterAll(async ({ request, baseURL }) => {
  const response = await request.get('/api/catalog?cms=1');
  const data = await response.json();
  // Archive only this suite's explicit QA fixtures; preserve seed and user entries.
  for (const c of data.contents.filter(
    (c: { keywords: string; fileName: string; status: string }) =>
      c.keywords === 'QA驗收' &&
      ['qa.png', 'qa.pdf'].includes(c.fileName) &&
      c.status !== 'archived',
  )) {
    await request.post('/api/save', {
      headers: { Origin: new URL(baseURL!).origin },
      data: {
        entity: 'content',
        originFolder: c.folderId,
        expectedVersion: c.updatedAt,
        payload: { ...c, status: 'archived' },
      },
    });
  }
});
