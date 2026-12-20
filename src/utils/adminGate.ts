// Private tab-session state (never attached to window, globalThis, or web storage)
let adminSessionUnlocked = false;

const SALT_PREFIX = 'SLIME_SURVIVOR_V1_';
const EXPECTED_DIGEST = '54cb814352613ef7923c1443e016a7c96680f4e02e989ca28cd6166e11bc0962';

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isAdminSessionActive(): boolean {
  return adminSessionUnlocked;
}

export async function verifyAdminPassphrase(rawInput: string): Promise<boolean> {
  if (!window.crypto?.subtle) return false;
  const payload = SALT_PREFIX + rawInput.trim();
  const bytes = new TextEncoder().encode(payload);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', bytes);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hexDigest = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  if (constantTimeHexEqual(hexDigest, EXPECTED_DIGEST)) {
    adminSessionUnlocked = true;
    return true;
  }
  return false;
}
