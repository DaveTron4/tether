import { CUSTOMER_FIELDS, PRODUCT_FIELDS, guessMapping, missingFields, parseSheet, templateCsv, toApiRows } from './spreadsheet';

describe('spreadsheet import', () => {
  it('reads a CSV with quotes, a BOM and Windows line endings', () => {
    const s = parseSheet('﻿Name,Price,Notes\r\n"Cable, 6ft",12.99,"say ""hi"""\r\nCase,5,"two\nlines"\r\n');
    expect(s.headers).toEqual(['Name', 'Price', 'Notes']);
    expect(s.rows.map((r) => r.cells)).toEqual([
      ['Cable, 6ft', '12.99', 'say "hi"'],
      ['Case', '5', 'two\nlines'],
    ]);
  });

  it('reads cells pasted from Excel (tabs) and semicolon CSVs', () => {
    expect(parseSheet('Name\tPrice\nCable\t$1,299.00').rows[0]!.cells).toEqual(['Cable', '$1,299.00']);
    expect(parseSheet('Name;Price\nCable;12,99').rows[0]!.cells).toEqual(['Cable', '12,99']);
  });

  it('skips blank rows but keeps the spreadsheet row numbers', () => {
    const s = parseSheet('Name,Price\nA,1\n,\n\nB,2\n');
    expect(s.rows.map((r) => [r.line, r.cells[0]])).toEqual([[2, 'A'], [5, 'B']]);
  });

  it('starts at the first row that has anything', () => {
    const s = parseSheet('\n\nName,Price\nA,1');
    expect(s.headers).toEqual(['Name', 'Price']);
    expect(s.rows[0]!.line).toBe(2);
  });

  it('gives nothing for an empty paste', () => {
    expect(parseSheet('  \n').rows).toEqual([]);
  });

  it('matches common product column names', () => {
    expect(guessMapping(['Item', 'Retail', 'UPC', 'Qty', 'Unit Cost', 'Notes'], PRODUCT_FIELDS))
      .toEqual(['name', 'price', 'barcode', 'stock_quantity', 'cost', '']);
  });

  it('prefers the better column for a field', () => {
    expect(guessMapping(['Description', 'Name', 'Price'], PRODUCT_FIELDS)).toEqual(['', 'name', 'price']);
  });

  it('tells "Account name" from "Name" for customers', () => {
    expect(guessMapping(['Account Name', 'Name', 'Cell', 'Carrier', 'Acct #', 'PIN', 'Monthly', 'Due date'], CUSTOMER_FIELDS))
      .toEqual(['account_name', 'full_name', 'phone_number', 'carrier', 'account_number', 'account_pin', 'plan_amount', 'payment_due_day']);
  });

  it('builds API rows from the matched columns only', () => {
    const s = parseSheet('Name,Junk,Price\nCable,x,5');
    expect(toApiRows(s, ['name', '', 'price'])).toEqual([{ name: 'Cable', price: '5' }]);
  });

  it('says what is missing', () => {
    expect(missingFields('products', ['name'])).toContain('Price');
    expect(missingFields('products', ['name', 'price'])).toBeNull();
    expect(missingFields('customers', ['phone_number'])).toContain('name');
    expect(missingFields('customers', ['first_name', 'account_number'])).toContain('Carrier');
    expect(missingFields('customers', ['full_name'])).toBeNull();
  });

  it('templates read back with every column matched', () => {
    for (const [kind, fields] of [['products', PRODUCT_FIELDS], ['customers', CUSTOMER_FIELDS]] as const) {
      const s = parseSheet(templateCsv(kind));
      const mapping = guessMapping(s.headers, fields);
      expect(mapping.every(Boolean)).toBe(true);
      expect(missingFields(kind, mapping)).toBeNull();
      expect(s.rows.length).toBe(3);
    }
  });
});
