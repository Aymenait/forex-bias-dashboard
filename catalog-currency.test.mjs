import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source = await readFile(new URL('./functions/api/catalog-currency.js', import.meta.url), 'utf8');
const {onRequest} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
function call(country, method='GET') {
  return onRequest({request: {method, ...(country === undefined ? {} : {cf:{country}})}});
}
test('Catalog currency region default: private and stateless', async () => {
  for (const [country, expected] of [['DZ','DZD'],['dz','DZD'],['FR','USDT'],['US','USDT'],['MA','USDT'],['XX','DZD'],['T1','DZD'],['','DZD'],[undefined,'DZD'],['DZA','DZD'],['D1','DZD']]) {
    const response=call(country);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(await response.json(),{currency:expected});
  }
});
test('Catalog currency rejects mutation', async () => {
  const response=call('DZ','POST');
  assert.equal(response.status,405);
  assert.equal(response.headers.get('allow'),'GET, HEAD');
  assert.equal(response.headers.get('cache-control'),'private, no-store');
});
