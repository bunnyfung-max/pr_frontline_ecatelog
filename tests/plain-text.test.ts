import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToPlainText } from '../src/lib/plain-text';

test('eShop description HTML becomes readable lines with bullets', () => {
  const html =
    '<p>修改呎吋注意事項：</p> <ul> <li>需注意更改呎吋後的外計及內計</li> <li>直層板鞋櫃建議深度最少達14&quot;內計</li> </ul> <p>警告!!! </p>';
  assert.equal(
    htmlToPlainText(html),
    '修改呎吋注意事項：\n• 需注意更改呎吋後的外計及內計\n• 直層板鞋櫃建議深度最少達14"內計\n警告!!!',
  );
});

test('plain descriptions, line breaks, entities and scripts are handled', () => {
  assert.equal(htmlToPlainText('20年結構保證 E0板材'), '20年結構保證 E0板材');
  assert.equal(htmlToPlainText('A<br>B<br/>C &amp; D&nbsp;&#x41;'), 'A\nB\nC & D A');
  assert.equal(htmlToPlainText('<script>alert(1)</script><b>安全</b>'), '安全');
});
