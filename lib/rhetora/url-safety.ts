export interface EndpointCheckResult {
  allowed: boolean;
  reason?: string;
  normalizedUrl?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata',
  '0.0.0.0',
  '::1',
]);

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;

  const [a, b] = nums;
  if (a === 127) return true; // Loopback
  if (a === 10) return true; // Private 10.0.0.0/8
  if (a === 0) return true; // Unspecified
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
  if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
  return false;
}

function isPrivateIpv6(hostname: string): boolean {
  const bare = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!bare.includes(':')) return false;
  if (bare === '::1' || bare === '::') return true;
  if (bare.startsWith('fe80:')) return true; // Link-local
  if (bare.startsWith('fc') || bare.startsWith('fd')) return true; // Unique local
  if (bare.startsWith('::ffff:')) {
    return isPrivateIpv4(bare.replace('::ffff:', ''));
  }
  return false;
}

/**
 * Validates user-supplied external AI endpoints to require HTTPS and block
 * loopback, private networks, and cloud metadata addresses.
 */
export function validateExternalEndpointUrl(rawUrl: string): EndpointCheckResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'URL endpoint tidak boleh kosong.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { allowed: false, reason: 'Format URL tidak valid.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      allowed: false,
      reason: 'Endpoint jarak jauh wajib menggunakan protokol HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return {
      allowed: false,
      reason: 'Host lokal atau internal tidak diizinkan.',
    };
  }

  if (isPrivateIpv4(host) || isPrivateIpv6(host)) {
    return {
      allowed: false,
      reason: 'Alamat jaringan privat atau metadata tidak diizinkan.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      reason: 'URL tidak boleh menyertakan kredensial tertanam.',
    };
  }

  const normalized = parsed.toString().replace(/\/+$/, '');
  return { allowed: true, normalizedUrl: normalized };
}
