// Barcode numbers: the EAN-13 check digit, and the store's own codes for products that have no barcode.

/** The 13th digit of an EAN-13 (or the 12th of a UPC-A, given 11 digits): weights 1,3,1,3... from the left for EAN */
export const ean13CheckDigit = (first12: string): number => {
    if (!/^\d{12}$/.test(first12)) throw new Error('EAN-13 needs 12 digits before the check digit');
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
    return (10 - (sum % 10)) % 10;
};

export const isValidEan13 = (code: string): boolean =>
    /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);

/** Store code number n (1, 2, 3...) as an EAN-13: "20" + n in 10 digits + check digit, e.g. 2000000000015 */
export const storeBarcode = (n: number): string => {
    if (!Number.isInteger(n) || n < 1 || n > 9_999_999_999) throw new Error('Store barcode number out of range');
    const first12 = '20' + String(n).padStart(10, '0');
    return first12 + ean13CheckDigit(first12);
};

/** True for codes this app makes (starts with 20 and has a valid check digit) */
export const isStoreBarcode = (code: string): boolean => code.startsWith('20') && isValidEan13(code);
