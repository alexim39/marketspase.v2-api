import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, toCsv } from './StoreProductCsv.js';

describe('store product CSV', () => {
  it('round-trips quoted cells and embedded commas', () => {
    const csv = toCsv([
      ['product_id', 'name', 'price'],
      ['abc', 'Cap, black "edition"', '15000'],
    ]);
    const rows = parseCsv(csv);
    assert.deepEqual(rows, [
      ['product_id', 'name', 'price'],
      ['abc', 'Cap, black "edition"', '15000'],
    ]);
  });

  it('supports embedded newlines in quoted cells', () => {
    const rows = parseCsv('a,b\r\n"line one\nline two",2\r\n');
    assert.equal(rows.length, 2);
    assert.equal(rows[1][0], 'line one\nline two');
    assert.equal(rows[1][1], '2');
  });
});
