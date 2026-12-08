// Which kind of barcode to draw for a product's code (mirrors backend/src/utils/barcode.ts).

const ean13Check = (first12: string) => {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
};

export const isValidEan13 = (code: string) => /^\d{13}$/.test(code) && ean13Check(code.slice(0, 12)) === Number(code[12]);
export const isValidUpcA = (code: string) => /^\d{12}$/.test(code) && isValidEan13('0' + code);

/** Codes this app makes for products without a barcode: EAN-13 starting with 20 */
export const isStoreBarcode = (code: string | null | undefined) => !!code && code.startsWith('20') && isValidEan13(code);

export type BarcodeKind = 'EAN13' | 'UPC' | 'CODE128';

/** Real retail codes print as EAN-13 / UPC-A (what's on the box); anything else (SKUs like GEN-WAL-IP15) as Code 128 */
export const barcodeKind = (code: string): BarcodeKind => (isValidEan13(code) ? 'EAN13' : isValidUpcA(code) ? 'UPC' : 'CODE128');

/** Code 128 can only hold plain ASCII characters */
export const canPrintBarcode = (code: string | null | undefined) => !!code && /^[\x20-\x7E]{1,48}$/.test(code);
