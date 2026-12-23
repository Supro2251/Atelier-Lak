import { canonicalPromoKey, normalizePromoCode } from './bookingValidation';

const PROMO_HASH_SALT = 'atelier-lak:';

// Salted SHA-256 hashes of the 10 unique discount codes (no plaintext codes in client bundle).
// Used only as a fallback when /api/promo/validate is unreachable (e.g. static preview/host).
const VALID_PROMO_HASHES = new Set<string>([
  '05c48bfef0557a7e8e8f8b214ea078501faf480d8ee294a18384ee2f8cef9aad',
  'ac03b6e036908f60517c4dea1ec265ff33191d05f9c3ba3e11ce883c0c4f7781',
  'f0f259ff95ba5145c44655fc83212f3b5c828d46f1853dfb8b53dd7a9b8a158f',
  '04550261c17ae762cef195e1280c5e3702f37a625997d0b7e5fe2dccc720e743',
  '0c15ac4517a378f1894cdf5ffe9f030b52d5337791f82bdf785a4b6509052f4d',
  '534d7423d3fca411ff4fa31edeeda17ab65c9fd45f28591e41403b7ba8f39b45',
  '204a2fb02e1a436b8443f298b5fb3fd31ec3ac89d9f29e92ae2f84ba5d381257',
  '73d1c3417d03ac8fa523a1e14016a2dc8e26e00e32e27952f910619706d7ae12',
  '4b3aed5dddddced8b6d415a2b4407a6cb007184b83fdccdf2708e64f4b9cb2a0',
  '3363e51596ae0e0d8adece689b38c163e7ff074fdf152a49198960b384a4738a',
]);

async function sha256Hex(input: string): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const encoded = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyPromoCodeLocally(
  rawCode: string
): Promise<{ valid: boolean; code: string | null; unavailable?: boolean }> {
  const normalized = normalizePromoCode(rawCode);
  const key = canonicalPromoKey(rawCode);
  if (!normalized || !key) {
    return { valid: false, code: null };
  }

  const hash = await sha256Hex(`${PROMO_HASH_SALT}${key}`);
  if (!hash) {
    return { valid: false, code: null, unavailable: true };
  }

  const formattedCode = key.length === 10 && key.startsWith('AL')
    ? `${key.slice(0, 2)}-${key.slice(2, 6)}-${key.slice(6, 10)}`
    : normalized;

  return VALID_PROMO_HASHES.has(hash)
    ? { valid: true, code: formattedCode }
    : { valid: false, code: null };
}
