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

export function isValidIpv6Prefix(raw: string): number | null {
  const cleaned = raw.trim().replace(/^\//, '');
  if (!/^\d{1,3}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 0 || n > 128) return null;
  return n;
}

export function isValidIpv6(ip: string): boolean {
  const trimmed = ip.trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('%') || /\s/.test(trimmed)) {
    return false;
  }

  const doubleColonParts = trimmed.split('::');
  if (doubleColonParts.length > 2) return false;

  const hasCompression = doubleColonParts.length === 2;
  const leftGroups = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
  const rightGroups = hasCompression && doubleColonParts[1] ? doubleColonParts[1].split(':') : [];

  // Rejette les ":" isolés en début ou fin sans "::" (ex. ":1" ou "1:")
  if (!hasCompression && (trimmed.startsWith(':') || trimmed.endsWith(':'))) {
    return false;
  }
  if (hasCompression) {
    if (doubleColonParts[0].startsWith(':') || doubleColonParts[0].endsWith(':')) return false;
    if (doubleColonParts[1].startsWith(':') || doubleColonParts[1].endsWith(':')) return false;
  }

  const validateHexGroups = (groups: string[], allowTrailingIpv4: boolean): number | null => {
    let count = 0;
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (!g) return null;
      if (allowTrailingIpv4 && i === groups.length - 1 && g.includes('.')) {
        if (!isValidIpv4(g)) return null;
        count += 2;
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
        count += 1;
      }
    }
    return count;
  };

  const leftCount = validateHexGroups(leftGroups, !hasCompression);
  if (leftCount === null) return false;
  const rightCount = validateHexGroups(rightGroups, hasCompression);
  if (rightCount === null) return false;

  const totalGroups = leftCount + rightCount;
  if (hasCompression) {
    return totalGroups < 8;
  }
  return totalGroups === 8;
}

export function isLinkLocalIpv6(ip: string): boolean {
  const clean = ip.trim().split('/')[0].toLowerCase();
  if (!isValidIpv6(clean)) return false;
  const firstHextet = clean.split(':')[0];
  if (!firstHextet) return false;
  const val = parseInt(firstHextet, 16);
  // fe80::/10 => bits de poids fort 1111 1110 10xx xxxx (0xfe80 .. 0xfebf)
  return val >= 0xfe80 && val <= 0xfebf;
}

export function parseIpv6Input(
  rawAddress: string,
  rawPrefix = '',
  defaultPrefix = 64,
): { address: string; prefix: number | null; validAddress: boolean } {
  const trimmedAddr = rawAddress.trim();
  if (!trimmedAddr) {
    return { address: '', prefix: null, validAddress: false };
  }

  const slashIndex = trimmedAddr.indexOf('/');
  const addressPart = slashIndex >= 0 ? trimmedAddr.slice(0, slashIndex).trim() : trimmedAddr;
  const inlinePrefix = slashIndex >= 0 ? trimmedAddr.slice(slashIndex + 1).trim() : '';

  const validAddress = isValidIpv6(addressPart);
  const prefixSource = inlinePrefix || rawPrefix.trim();
  const prefix = prefixSource ? isValidIpv6Prefix(prefixSource) : defaultPrefix;

  return {
    address: addressPart,
    prefix,
    validAddress,
  };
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
