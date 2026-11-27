function asciiDigits(value: string) {
  return value.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
}

export function normalizePhone(value: unknown) {
  if (typeof value !== "string" || value.length > 64) return null;
  const phone = asciiDigits(value).replace(/[\s-]/g, "");
  const match = /^(?:0|\+?880)(1[0-9]{9})$/.exec(phone);
  return match ? "+880" + match[1] : null;
}

export function normalizePin(value: unknown) {
  if (typeof value !== "string" || (value.length !== 4 && value.length !== 6)) return null;
  const pin = asciiDigits(value);
  return /^[0-9]+$/.test(pin) ? pin : null;
}
