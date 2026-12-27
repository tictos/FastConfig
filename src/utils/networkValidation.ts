/**
 * Utilitaires purs de validation réseau et de conversion masque / CIDR.
 */

export function isValidIpv4(ip: string): boolean {
  const trimmed = ip.trim();
  if (!trimmed) return false;
  const parts = trimmed.split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false;
    if (part.length > 1 && part.startsWith('0')) return false;
    const n = Number(part);
    if (n < 0 || n > 255) return false;
  }
  return true;
}

export function isValidCidrPrefix(raw: string): number | null {
  const cleaned = raw.trim().replace(/^\//, '');
  if (!/^\d{1,2}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 0 || n > 32) return null;
  return n;
}

/**
 * Convertit un masque décimal pointé (ex. 255.255.255.0) ou un préfixe CIDR (ex. /24 ou 24)
 * en longueur de préfixe CIDR (0..32). Retourne null si invalide ou non contigu.
 */
export function maskToCidr(maskInput: string): number | null {
  const trimmed = maskInput.trim();
  if (!trimmed) return null;

  if (!trimmed.includes('.')) {
    return isValidCidrPrefix(trimmed);
  }

  if (!isValidIpv4(trimmed)) return null;
  const octets = trimmed.split('.').map(Number);
  const bin = ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;

  // Vérifie que les bits à 1 sont tous contigus à gauche : (~bin + 1) doit être une puissance de 2 (ou 0)
  const inv = (~bin) >>> 0;
  if (((inv + 1) & inv) !== 0) {
    return null;
  }

  let bits = 0;
  let temp = bin;
  while (temp !== 0) {
    bits += temp & 1;
    temp >>>= 1;
  }
  return bits;
}

/**
 * Convertit une longueur de préfixe CIDR (0..32) en masque décimal pointé (ex. 24 -> 255.255.255.0).
 */
export function cidrToMask(prefixInput: string | number): string | null {
  const prefix = typeof prefixInput === 'number' ? prefixInput : maskToCidr(prefixInput);
  if (prefix === null || prefix < 0 || prefix > 32) return null;

  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return [
    (mask >>> 24) & 255,
    (mask >>> 16) & 255,
    (mask >>> 8) & 255,
    mask & 255,
  ].join('.');
}

/**
 * Retourne le masque normalisé au format décimal pointé pour Cisco / Huawei.
 */
export function normalizeDottedMask(maskInput: string): string | null {
  const cidr = maskToCidr(maskInput);
  if (cidr === null) return null;
  return cidrToMask(cidr);
}

/**
 * Retourne la notation CIDR "/xx" pour MikroTik RouterOS v7.
 */
export function formatAsCidr(maskInput: string): string | null {
  const cidr = maskToCidr(maskInput);
  if (cidr === null) return null;
  return `/${cidr}`;
}

export function isValidHostname(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (trimmed.length > 63) return false;
  return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(trimmed);
}

export function isValidDomain(domain: string): boolean {
  const trimmed = domain.trim();
  if (!trimmed) return false;
  return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/.test(
    trimmed,
  );
}

export function isValidVlanId(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^\d{1,4}$/.test(trimmed)) return false;
  const n = Number(trimmed);
  return n >= 1 && n <= 4094;
}

export function sanitizeSingleLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function escapeDoubleQuotes(value: string): string {
  return sanitizeSingleLine(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function sanitizeIdentifier(value: string, fallback: string): string {
  const cleaned = value.trim().replace(/\s+/g, '-').replace(/[^a-zA-Z0-9._-]/g, '');
  return cleaned || fallback;
}
