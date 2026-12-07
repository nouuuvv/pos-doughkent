export const PIN_LENGTH = 6;

const BLOCKED_PINS = new Set(['000000', '123456', '654321', '112233', '121212', '123123']);

function isSimpleSequence(pin: string): boolean {
  let asc = true;
  let desc = true;
  for (let i = 1; i < pin.length; i += 1) {
    const diff = pin.charCodeAt(i) - pin.charCodeAt(i - 1);
    if (diff !== 1) asc = false;
    if (diff !== -1) desc = false;
  }
  return asc || desc;
}

export function pinPolicy(
  pin: string,
  username?: string | null
): { valid: boolean; error?: string } {
  if (!/^[0-9]{6}$/.test(pin)) {
    return { valid: false, error: `PIN harus terdiri dari tepat ${PIN_LENGTH} angka.` };
  }
  if (/^(\d)\1{5}$/.test(pin)) {
    return { valid: false, error: 'PIN tidak boleh menggunakan angka yang sama semua.' };
  }
  if (BLOCKED_PINS.has(pin) || isSimpleSequence(pin)) {
    return { valid: false, error: 'PIN terlalu mudah ditebak. Gunakan kombinasi angka lain.' };
  }
  if (username) {
    const digits = username.replace(/[^0-9]/g, '');
    if (digits.length === PIN_LENGTH && digits === pin) {
      return { valid: false, error: 'PIN tidak boleh sama dengan angka pada username.' };
    }
  }
  return { valid: true };
}

export function generateSafePin(username?: string | null): string {
  const bytes = new Uint8Array(PIN_LENGTH);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    crypto.getRandomValues(bytes);
    let candidate = '';
    for (let i = 0; i < PIN_LENGTH; i += 1) {
      candidate += String(bytes[i] % 10);
    }
    if (pinPolicy(candidate, username).valid) return candidate;
  }
  return '482917';
}
