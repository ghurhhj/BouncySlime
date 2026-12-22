const KEYVAL_APP_KEY = 'bouncyslime2026dh';
const KEYVAL_KEY = 'wipeEpoch';
const KEYVAL_GET_URL = `https://keyvalue.immanuel.co/api/KeyVal/GetValue/${KEYVAL_APP_KEY}/${KEYVAL_KEY}`;
const KEYVAL_UPDATE_URL = `https://keyvalue.immanuel.co/api/KeyVal/UpdateValue/${KEYVAL_APP_KEY}/${KEYVAL_KEY}`;
const UPSTREAM_TIMEOUT_MS = 4500;

const NO_STORE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: NO_STORE_HEADERS,
  });
}

function parseStoredEpoch(rawText: string): number {
  const trimmed = rawText.trim();
  if (!trimmed || trimmed === 'null' || trimmed === '""') return 1;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 1) {
      return Math.floor(parsed);
    }
    if (typeof parsed === 'string') {
      const inner = parsed.trim();
      if (!inner) return 1;
      const num = Number(inner);
      if (Number.isFinite(num) && num >= 1) return Math.floor(num);
      const innerObj = JSON.parse(inner) as { epoch?: unknown } | null;
      if (typeof innerObj?.epoch === 'number' && Number.isFinite(innerObj.epoch) && innerObj.epoch >= 1) {
        return Math.floor(innerObj.epoch);
      }
    }
    if (parsed && typeof parsed === 'object' && 'epoch' in parsed) {
      const epoch = (parsed as { epoch?: unknown }).epoch;
      if (typeof epoch === 'number' && Number.isFinite(epoch) && epoch >= 1) {
        return Math.floor(epoch);
      }
    }
  } catch {
    const num = Number(trimmed.replace(/^"|"$/g, ''));
    if (Number.isFinite(num) && num >= 1) return Math.floor(num);
  }
  return 1;
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readRemoteEpoch(): Promise<number> {
  const res = await fetchWithTimeout(`${KEYVAL_GET_URL}?t=${Date.now()}`, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`KeyVal read failed (HTTP ${res.status})`);
  }
  const text = await res.text();
  return parseStoredEpoch(text);
}

async function writeRemoteEpoch(nextEpoch: number): Promise<void> {
  const res = await fetchWithTimeout(`${KEYVAL_UPDATE_URL}/${encodeURIComponent(String(nextEpoch))}`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(`KeyVal write failed (HTTP ${res.status})`);
  }
}

export async function GET(_req: Request): Promise<Response> {
  try {
    const epoch = await readRemoteEpoch();
    return jsonResponse({ ok: true, epoch });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to read global wipe epoch';
    return jsonResponse({ ok: false, error: message }, 502);
  }
}

export async function POST(_req: Request): Promise<Response> {
  try {
    const currentEpoch = await readRemoteEpoch();
    const nextEpoch = currentEpoch + 1;
    await writeRemoteEpoch(nextEpoch);
    const verifiedEpoch = await readRemoteEpoch();
    if (verifiedEpoch < nextEpoch) {
      return jsonResponse(
        { ok: false, error: `Write verification failed (expected >= ${nextEpoch}, got ${verifiedEpoch})` },
        502
      );
    }
    return jsonResponse({ ok: true, epoch: verifiedEpoch, previousEpoch: currentEpoch });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to increment global wipe epoch';
    return jsonResponse({ ok: false, error: message }, 502);
  }
}
