// ==========================================
// IMEI / serial numbers
// ==========================================
// Phones have a 15-digit IMEI whose last digit is a check digit (Luhn), so a mistyped IMEI can be caught.
// Older CDMA phones have a 14-character MEID (hex), and tablets/laptops have a serial number,
// so anything else of 5 to 30 letters and digits is accepted as a serial.

export const normalizeImei = (value: string): string => value.replace(/[\s-]/g, '').toUpperCase();

export const luhnValid = (digits: string): boolean => {
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
        let d = Number(digits[digits.length - 1 - i]);
        if (i % 2 === 1) {
            d *= 2;
            if (d > 9) d -= 9;
        }
        sum += d;
    }
    return sum % 10 === 0;
};

/** The cleaned-up number, or an error message. */
export const checkImei = (value: unknown): { imei: string } | { error: string } => {
    if (typeof value !== 'string' || !value.trim()) return { error: 'Enter the IMEI or serial number' };
    const imei = normalizeImei(value);
    if (/^\d{15}$/.test(imei)) {
        return luhnValid(imei) ? { imei } : { error: `${imei} is not a valid IMEI (check digit doesn't match). Check for a typo.` };
    }
    if (/^[A-Z0-9]{5,30}$/.test(imei)) return { imei };
    return { error: `${value.trim()} doesn't look like an IMEI or serial number` };
};
