import type { CliLine, GeneratedScript, NetForgeConfig } from '../types/network';
import {
  escapeDoubleQuotes,
  formatAsCidr,
  isLinkLocalIpv6,
  isValidIpv4,
  isValidIpv6,
  isValidVlanId,
  normalizeDottedMask,
  parseIpv6Input,
  sanitizeIdentifier,
  sanitizeSingleLine,
} from './networkValidation';
import { DEVICE_LABELS, VENDOR_LABELS } from './defaults';

function push(lines: CliLine[], kind: CliLine['kind'], text = ''): void {
  lines.push({ kind, text });
}

function hasAnyValidIpv6Interface(config: NetForgeConfig): boolean {
  return config.interfaces.some((iface) => {
    const raw = (iface.ipv6Address ?? '').trim();
    if (!raw) return false;
    const defaultPrefix = iface.mediaType === 'loopback' ? 128 : 64;
    const parsed = parseIpv6Input(raw, iface.ipv6Prefix ?? '', defaultPrefix);
    return parsed.validAddress && parsed.prefix !== null;
  });
}

function buildCiscoScript(config: NetForgeConfig): GeneratedScript {
  const lines: CliLine[] = [];
  const warnings: string[] = [];

  push(lines, 'comment', `! Configuration ${VENDOR_LABELS.cisco} — ${DEVICE_LABELS[config.deviceType]}`);
  push(lines, 'comment', '! Mode test : sans enregistrement final.');
  push(lines, 'blank');
  push(lines, 'context', 'configure terminal');

  if (config.modules.identity) {
    push(lines, 'blank');
    push(lines, 'section', '! --- 1. Identité & Système ---');
    const host = sanitizeSingleLine(config.identity.hostname);
    if (host) push(lines, 'command', `hostname ${host}`);
    const domain = sanitizeSingleLine(config.identity.dnsDomain);
    if (domain) push(lines, 'command', `ip domain-name ${domain}`);
    const motd = sanitizeSingleLine(config.identity.motdBanner);
    if (motd) {
      const delim = motd.includes('#') ? '^' : '#';
      push(lines, 'command', `banner motd ${delim}${motd}${delim}`);
    }
  }

  if (config.modules.security) {
    push(lines, 'blank');
    push(lines, 'section', '! --- 2. Sécurité & Mots de passe locaux ---');
    const enablePass = sanitizeSingleLine(config.security.enablePassword);
    if (enablePass) {
      push(
        lines,
        'command',
        config.security.encryptPasswords
          ? `enable secret ${enablePass}`
          : `enable password ${enablePass}`,
      );
    }
    if (config.security.encryptPasswords) {
      push(lines, 'command', 'service password-encryption');
    }
    const consolePass = sanitizeSingleLine(config.security.consolePassword);
    if (consolePass) {
      push(lines, 'context', 'line console 0');
      push(lines, 'command', ` password ${consolePass}`);
      push(lines, 'command', ' login');
      push(lines, 'command', ' logging synchronous');
      push(lines, 'command', ' exit');
    }
  }

  if (config.modules.remoteAccess) {
    const isSsh = config.remoteAccess.protocol === 'ssh-only';
    push(lines, 'blank');
    push(
      lines,
      'section',
      isSsh ? '! --- 3. Accès distant (VTY / SSH) ---' : '! --- 3. Accès distant (VTY / Telnet) ---',
    );
    const user = sanitizeIdentifier(config.remoteAccess.adminUsername, '');
    const pass = sanitizeSingleLine(config.remoteAccess.remotePassword);
    if (user && pass) {
      push(
        lines,
        'command',
        config.security.encryptPasswords
          ? `username ${user} privilege 15 secret ${pass}`
          : `username ${user} privilege 15 password ${pass}`,
      );
    } else if (user) {
      warnings.push(
        isSsh
          ? 'Mot de passe distant manquant pour l’utilisateur SSH.'
          : 'Mot de passe distant manquant pour l’utilisateur Telnet.',
      );
    }

    if (isSsh) {
      if (!config.modules.identity || !config.identity.dnsDomain.trim()) {
        warnings.push('Cisco IOS requiert un nom de domaine DNS pour générer la clé RSA SSH.');
        push(lines, 'comment', '! Prérequis : définir ip domain-name avant de générer la clé RSA.');
      }
      push(lines, 'command', 'crypto key generate rsa');
      push(lines, 'command', 'ip ssh version 2');
    }

    push(lines, 'context', config.deviceType === 'switch' ? 'line vty 0 15' : 'line vty 0 4');
    push(lines, 'command', ' login local');
    push(lines, 'command', isSsh ? ' transport input ssh' : ' transport input telnet');
    push(lines, 'command', ' exit');
  }

  if (config.modules.interfaces && config.interfaces.length > 0) {
    push(lines, 'blank');
    push(lines, 'section', '! --- 4. Interfaces & Adressage IP ---');
    if (hasAnyValidIpv6Interface(config) && config.deviceType === 'router') {
      push(lines, 'command', 'ipv6 unicast-routing');
    }
    config.interfaces.forEach((iface, idx) => {
      const name = sanitizeSingleLine(iface.name);
      if (!name) return;
      push(lines, 'context', `interface ${name}`);
      const desc = sanitizeSingleLine(iface.description);
      if (desc) push(lines, 'command', ` description ${desc}`);

      const ip = iface.ipAddress.trim();
      const mask = normalizeDottedMask(iface.subnetMask);
      if (ip && iface.subnetMask.trim()) {
        if (!isValidIpv4(ip)) {
          warnings.push(`Interface ${name || idx + 1} : adresse IPv4 invalide (${ip}).`);
          push(lines, 'comment', ` ! IP invalide : ${ip}`);
        } else if (!mask) {
          warnings.push(`Interface ${name || idx + 1} : masque invalide (${iface.subnetMask}).`);
          push(lines, 'comment', ` ! Masque invalide : ${iface.subnetMask}`);
        } else {
          push(lines, 'command', ` ip address ${ip} ${mask}`);
        }
      }

      const rawIpv6 = (iface.ipv6Address ?? '').trim();
      if (rawIpv6) {
        const defaultPrefix = iface.mediaType === 'loopback' ? 128 : 64;
        const v6 = parseIpv6Input(rawIpv6, iface.ipv6Prefix ?? '', defaultPrefix);
        if (!v6.validAddress) {
          warnings.push(`Interface ${name || idx + 1} : adresse IPv6 invalide (${rawIpv6}).`);
          push(lines, 'comment', ` ! IPv6 invalide : ${rawIpv6}`);
        } else if (v6.prefix === null) {
          warnings.push(`Interface ${name || idx + 1} : préfixe IPv6 invalide (${iface.ipv6Prefix ?? ''}).`);
          push(lines, 'comment', ` ! Préfixe IPv6 invalide : ${iface.ipv6Prefix ?? ''}`);
        } else if (isLinkLocalIpv6(v6.address)) {
          push(lines, 'command', ` ipv6 address ${v6.address} link-local`);
        } else {
          push(lines, 'command', ` ipv6 address ${v6.address}/${v6.prefix}`);
        }
      }

      // Options matérielles spécifiques : Série WAN (HWIC-2T / WIC-2T)
      if (iface.mediaType === 'serial') {
        const encap = iface.serialEncapsulation ?? 'hdlc';
        push(lines, 'command', ` encapsulation ${encap}`);
        if (iface.serialIsDce) {
          const clock = (iface.serialClockRate ?? '64000').replace(/\D/g, '') || '64000';
          push(lines, 'command', ` clock rate ${clock}`);
        }
      }

      // Options matérielles spécifiques : Fibre optique / SFP
      if (iface.mediaType === 'fiber') {
        if (iface.fiberMediaTypeSfp) {
          push(lines, 'command', ' media-type sfp');
        }
        if (iface.fiberSpeed === '1000' || iface.fiberSpeed === '10000') {
          push(lines, 'command', ` speed ${iface.fiberSpeed}`);
          push(lines, 'command', ' duplex full');
        }
      }

      if (iface.mediaType !== 'loopback') {
        push(lines, 'command', iface.enabled ? ' no shutdown' : ' shutdown');
      } else if (!iface.enabled) {
        push(lines, 'command', ' shutdown');
      }
      push(lines, 'command', ' exit');
    });
  }

  if (config.modules.vlans && config.vlans.length > 0) {
    push(lines, 'blank');
    push(lines, 'section', '! --- 5. VLANs & Segmentation ---');
    config.vlans.forEach((vlan) => {
      const id = vlan.vlanId.trim();
      if (!isValidVlanId(id)) {
        warnings.push(`VLAN invalide : ID « ${id || 'vide'} » (plage 1 à 4094).`);
        push(lines, 'comment', `! VLAN ignoré : ID invalide (${id || 'vide'})`);
        return;
      }
      push(lines, 'context', `vlan ${id}`);
      const vlanName = sanitizeIdentifier(vlan.name, '');
      if (vlanName) push(lines, 'command', ` name ${vlanName}`);
      push(lines, 'command', ' exit');

      const ports = sanitizeSingleLine(vlan.portRange);
      if (ports) {
        push(lines, 'context', `interface range ${ports}`);
        push(lines, 'command', ' switchport mode access');
        push(lines, 'command', ` switchport access vlan ${id}`);
        push(lines, 'command', ' exit');
      }
    });
  }

  if (config.modules.routing) {
    if (config.deviceType === 'switch') {
      const gw = config.defaultGateway.trim();
      const gw6 = (config.defaultGatewayIpv6 ?? '').trim();
      push(lines, 'blank');
      push(lines, 'section', '! --- 6. Passerelle par défaut (Switch) ---');
      if (!gw && !gw6) {
        push(lines, 'comment', '! Aucune passerelle par défaut saisie.');
      }
      if (gw) {
        if (!isValidIpv4(gw)) {
          warnings.push(`Passerelle par défaut invalide (${gw}).`);
          push(lines, 'comment', `! Passerelle par défaut IPv4 invalide : ${gw}`);
        } else {
          push(lines, 'command', `ip default-gateway ${gw}`);
        }
      }
      if (gw6) {
        if (!isValidIpv6(gw6)) {
          warnings.push(`Passerelle par défaut IPv6 invalide (${gw6}).`);
          push(lines, 'comment', `! Passerelle par défaut IPv6 invalide : ${gw6}`);
        } else {
          push(
            lines,
            'comment',
            '! IPv6 : switch L3 / IOS compatible (2960 L2 : via RA).',
          );
          if (isLinkLocalIpv6(gw6)) {
            push(
              lines,
              'comment',
              `! Link-local : préciser l'interface (ex. Vlan10 ${gw6}).`,
            );
          }
          push(lines, 'command', `ipv6 route ::/0 ${gw6}`);
        }
      }
    } else if (config.routes.length > 0) {
      push(lines, 'blank');
      push(lines, 'section', '! --- 6. Routage Statique / Passerelle ---');
      config.routes.forEach((route, idx) => {
        const dst = route.destination.trim();
        const mask = normalizeDottedMask(route.mask);
        const nh = route.nextHop.trim();
        if (!isValidIpv4(dst) || !mask || !isValidIpv4(nh)) {
          warnings.push(`Route ${idx + 1} : vérifiez le réseau, le masque et la passerelle.`);
          push(lines, 'comment', `! Route ${idx + 1} incomplète ou invalide`);
          return;
        }
        push(lines, 'command', `ip route ${dst} ${mask} ${nh}`);
      });
    }
  }

  push(lines, 'blank');
  push(lines, 'context', 'end');

  return finalizeScript(lines, warnings);
}

function buildMikroTikScript(config: NetForgeConfig): GeneratedScript {
  const lines: CliLine[] = [];
  const warnings: string[] = [];

  push(lines, 'comment', `# Configuration ${VENDOR_LABELS.mikrotik} — ${DEVICE_LABELS[config.deviceType]}`);
  push(lines, 'comment', '# Mode test : sans export ni archive.');

  if (config.modules.identity) {
    push(lines, 'blank');
    push(lines, 'section', '# --- 1. Identité & Système ---');
    const host = escapeDoubleQuotes(config.identity.hostname);
    if (host) push(lines, 'command', `/system identity set name="${host}"`);
    const domain = sanitizeSingleLine(config.identity.dnsDomain);
    if (domain) {
      push(lines, 'comment', `# Domaine DNS interne de référence : ${domain}`);
    }
    const motd = escapeDoubleQuotes(config.identity.motdBanner);
    if (motd) {
      push(lines, 'command', `/system note set show-at-login=yes note="${motd}"`);
    }
  }

  if (config.modules.security) {
    push(lines, 'blank');
    push(lines, 'section', '# --- 2. Sécurité & Mots de passe locaux ---');
    const enablePass = escapeDoubleQuotes(config.security.enablePassword);
    if (enablePass) {
      push(lines, 'command', `/user set [find name="admin"] password="${enablePass}"`);
    }
    if (config.security.consolePassword.trim()) {
      push(
        lines,
        'comment',
        '# Console série : RouterOS v7 authentifie par compte local (/user), sans mot de passe console dédié.',
      );
    }
    if (config.security.encryptPasswords) {
      push(lines, 'comment', '# Stockage chiffré actif nativement dans RouterOS v7.');
    }
  }

  if (config.modules.remoteAccess) {
    const isSsh = config.remoteAccess.protocol === 'ssh-only';
    push(lines, 'blank');
    push(
      lines,
      'section',
      isSsh
        ? '# --- 3. Accès distant (SSH uniquement) ---'
        : '# --- 3. Accès distant (Telnet uniquement) ---',
    );
    const user = sanitizeIdentifier(config.remoteAccess.adminUsername, '');
    const pass = escapeDoubleQuotes(config.remoteAccess.remotePassword);
    if (user && pass) {
      push(lines, 'command', `/user add name="${user}" group=full password="${pass}"`);
    } else if (user) {
      warnings.push(
        isSsh
          ? 'Mot de passe distant manquant pour l’utilisateur SSH.'
          : 'Mot de passe distant manquant pour l’utilisateur Telnet.',
      );
    }
    if (isSsh) {
      push(lines, 'command', '/ip ssh set strong-crypto=yes');
      push(lines, 'command', '/ip service set ssh disabled=no');
      push(lines, 'command', '/ip service set telnet disabled=yes');
    } else {
      push(lines, 'command', '/ip service set ssh disabled=yes');
      push(lines, 'command', '/ip service set telnet disabled=no');
    }
  }

  if (config.modules.interfaces && config.interfaces.length > 0) {
    push(lines, 'blank');
    push(lines, 'section', '# --- 4. Interfaces & Adressage IP (CIDR auto) ---');
    config.interfaces.forEach((iface, idx) => {
      const name = sanitizeSingleLine(iface.name);
      if (!name) return;
      const escapedName = escapeDoubleQuotes(name);
      const desc = escapeDoubleQuotes(iface.description);

      if (iface.mediaType === 'loopback') {
        const commentArg = desc ? ` comment="${desc}"` : '';
        push(lines, 'command', `/interface bridge add name="${escapedName}"${commentArg}`);
      } else if (iface.mediaType === 'serial') {
        push(
          lines,
          'comment',
          `# Liaison série/WAN : vérifiez le nom exact sous RouterOS (${name}, ex. ppp-out1).`,
        );
      } else if (iface.mediaType === 'fiber') {
        if (iface.fiberSpeed === '1000') {
          push(
            lines,
            'command',
            `/interface ethernet set [find name="${escapedName}"] auto-negotiation=no speed=1Gbps full-duplex=yes`,
          );
        } else if (iface.fiberSpeed === '10000') {
          push(
            lines,
            'command',
            `/interface ethernet set [find name="${escapedName}"] auto-negotiation=no speed=10Gbps full-duplex=yes`,
          );
        } else {
          push(
            lines,
            'command',
            `/interface ethernet set [find name="${escapedName}"] auto-negotiation=yes`,
          );
        }
      }

      const ip = iface.ipAddress.trim();
      const cidr = formatAsCidr(iface.subnetMask);
      let emittedAddressComment = false;
      if (ip && iface.subnetMask.trim()) {
        if (!isValidIpv4(ip)) {
          warnings.push(`Interface ${name || idx + 1} : adresse IPv4 invalide (${ip}).`);
          push(lines, 'comment', `# IP invalide pour ${name} : ${ip}`);
        } else if (!cidr) {
          warnings.push(`Interface ${name || idx + 1} : masque impossible à convertir en CIDR (${iface.subnetMask}).`);
          push(lines, 'comment', `# Masque non convertible en CIDR : ${iface.subnetMask}`);
        } else {
          const commentArg = desc && iface.mediaType !== 'loopback' ? ` comment="${desc}"` : '';
          push(lines, 'command', `/ip address add interface="${escapedName}" address=${ip}${cidr}${commentArg}`);
          emittedAddressComment = Boolean(commentArg);
        }
      }

      const rawIpv6 = (iface.ipv6Address ?? '').trim();
      if (rawIpv6) {
        const defaultPrefix = iface.mediaType === 'loopback' ? 128 : 64;
        const v6 = parseIpv6Input(rawIpv6, iface.ipv6Prefix ?? '', defaultPrefix);
        if (!v6.validAddress) {
          warnings.push(`Interface ${name || idx + 1} : adresse IPv6 invalide (${rawIpv6}).`);
          push(lines, 'comment', `# IPv6 invalide pour ${name} : ${rawIpv6}`);
        } else if (v6.prefix === null) {
          warnings.push(`Interface ${name || idx + 1} : préfixe IPv6 invalide (${iface.ipv6Prefix ?? ''}).`);
          push(lines, 'comment', `# Préfixe IPv6 invalide pour ${name} : ${iface.ipv6Prefix ?? ''}`);
        } else {
          const commentArg =
            desc && iface.mediaType !== 'loopback' && !emittedAddressComment
              ? ` comment="${desc}"`
              : '';
          const advertiseArg =
            iface.mediaType === 'loopback' ||
            iface.mediaType === 'serial' ||
            isLinkLocalIpv6(v6.address)
              ? ' advertise=no'
              : '';
          push(
            lines,
            'command',
            `/ipv6 address add interface="${escapedName}" address=${v6.address}/${v6.prefix}${advertiseArg}${commentArg}`,
          );
          if (commentArg) emittedAddressComment = true;
        }
      }

      if (desc && iface.mediaType !== 'loopback' && !emittedAddressComment) {
        push(lines, 'command', `/interface set [find name="${escapedName}"] comment="${desc}"`);
      }

      if (iface.mediaType !== 'loopback') {
        push(
          lines,
          'command',
          `/interface set [find name="${escapedName}"] disabled=${iface.enabled ? 'no' : 'yes'}`,
        );
      }
    });
  }

  if (config.modules.vlans && config.vlans.length > 0) {
    push(lines, 'blank');
    push(lines, 'section', '# --- 5. VLANs & Segmentation ---');
    if (config.deviceType === 'switch') {
      push(lines, 'comment', '# Activer vlan-filtering=yes uniquement après validation des ports de management.');
      push(lines, 'command', '/interface bridge add name=bridge-lan vlan-filtering=no');
    }
    config.vlans.forEach((vlan) => {
      const id = vlan.vlanId.trim();
      if (!isValidVlanId(id)) {
        warnings.push(`VLAN invalide : ID « ${id || 'vide'} » (plage 1 à 4094).`);
        push(lines, 'comment', `# VLAN ignoré : ID invalide (${id || 'vide'})`);
        return;
      }
      const rawName = sanitizeIdentifier(vlan.name, `vlan${id}`);
      const commentArg = vlan.name.trim() ? ` comment="${escapeDoubleQuotes(vlan.name)}"` : '';
      const ports = sanitizeSingleLine(vlan.portRange);

      if (config.deviceType === 'switch') {
        const untagged = ports
          ? ` untagged="${ports.split(/[,\s]+/).filter(Boolean).join(',')}"`
          : '';
        push(
          lines,
          'command',
          `/interface bridge vlan add bridge=bridge-lan vlan-ids=${id}${untagged}${commentArg}`,
        );
      } else {
        const parentIface = ports ? ports.split(/[,\s]+/).filter(Boolean)[0] : 'ether1';
        push(
          lines,
          'command',
          `/interface vlan add name="vlan${id}-${rawName}" vlan-id=${id} interface="${escapeDoubleQuotes(parentIface)}"${commentArg}`,
        );
      }
    });
  }

  if (config.modules.routing) {
    if (config.deviceType === 'switch') {
      const gw = config.defaultGateway.trim();
      const gw6 = (config.defaultGatewayIpv6 ?? '').trim();
      push(lines, 'blank');
      push(lines, 'section', '# --- 6. Passerelle par défaut (Switch) ---');
      if (!gw && !gw6) {
        push(lines, 'comment', '# Aucune passerelle par défaut saisie.');
      }
      if (gw) {
        if (!isValidIpv4(gw)) {
          warnings.push(`Passerelle par défaut invalide (${gw}).`);
          push(lines, 'comment', `# Passerelle par défaut IPv4 invalide : ${gw}`);
        } else {
          push(lines, 'comment', '# RouterOS v7 utilise une route par défaut comme passerelle de management.');
          push(lines, 'command', `/ip route add dst-address=0.0.0.0/0 gateway=${gw}`);
        }
      }
      if (gw6) {
        if (!isValidIpv6(gw6)) {
          warnings.push(`Passerelle par défaut IPv6 invalide (${gw6}).`);
          push(lines, 'comment', `# Passerelle par défaut IPv6 invalide : ${gw6}`);
        } else {
          if (isLinkLocalIpv6(gw6)) {
            push(
              lines,
              'comment',
              `# Link-local : ajouter %interface (ex. ${gw6}%vlan10).`,
            );
          }
          push(lines, 'command', `/ipv6 route add dst-address=::/0 gateway=${gw6}`);
        }
      }
    } else if (config.routes.length > 0) {
      push(lines, 'blank');
      push(lines, 'section', '# --- 6. Routage Statique / Passerelle (CIDR auto) ---');
      config.routes.forEach((route, idx) => {
        const dst = route.destination.trim();
        const cidr = formatAsCidr(route.mask);
        const nh = route.nextHop.trim();
        if (!isValidIpv4(dst) || !cidr || !isValidIpv4(nh)) {
          warnings.push(`Route ${idx + 1} : vérifiez le réseau, le masque et la passerelle.`);
          push(lines, 'comment', `# Route ${idx + 1} incomplète ou invalide`);
          return;
        }
        push(lines, 'command', `/ip route add dst-address=${dst}${cidr} gateway=${nh}`);
      });
    }
  }

  return finalizeScript(lines, warnings);
}

function buildHuaweiScript(config: NetForgeConfig): GeneratedScript {
  const lines: CliLine[] = [];
  const warnings: string[] = [];

  push(lines, 'comment', `# Configuration ${VENDOR_LABELS.huawei} — ${DEVICE_LABELS[config.deviceType]}`);
  push(lines, 'comment', '# Mode test : sans écriture finale.');
  push(lines, 'blank');
  push(lines, 'context', 'system-view');

  if (config.modules.identity) {
    push(lines, 'blank');
    push(lines, 'section', '# --- 1. Identité & Système ---');
    const host = sanitizeSingleLine(config.identity.hostname);
    if (host) push(lines, 'command', `sysname ${host}`);
    const domain = sanitizeSingleLine(config.identity.dnsDomain);
    if (domain) push(lines, 'command', `dns domain ${domain}`);
    const motd = escapeDoubleQuotes(config.identity.motdBanner);
    if (motd) push(lines, 'command', `header shell information "${motd}"`);
  }

  if (config.modules.security) {
    push(lines, 'blank');
    push(lines, 'section', '# --- 2. Sécurité & Mots de passe locaux ---');
    const mode = config.security.encryptPasswords ? 'cipher' : 'simple';
    const enablePass = sanitizeSingleLine(config.security.enablePassword);
    if (enablePass) {
      push(lines, 'command', `super password level 15 ${mode} ${enablePass}`);
    }
    const consolePass = sanitizeSingleLine(config.security.consolePassword);
    if (consolePass) {
      push(lines, 'context', 'user-interface con 0');
      push(lines, 'command', ' authentication-mode password');
      push(lines, 'command', ` set authentication password ${mode} ${consolePass}`);
      push(lines, 'command', ' quit');
    }
  }

  if (config.modules.remoteAccess) {
    const isSsh = config.remoteAccess.protocol === 'ssh-only';
    push(lines, 'blank');
    push(
      lines,
      'section',
      isSsh ? '# --- 3. Accès distant (VTY / SSH) ---' : '# --- 3. Accès distant (VTY / Telnet) ---',
    );
    if (isSsh) {
      push(lines, 'command', 'stelnet server enable');
      push(lines, 'command', 'rsa local-key-pair create');
    } else {
      push(lines, 'command', 'telnet server enable');
    }
    const user = sanitizeIdentifier(config.remoteAccess.adminUsername, '');
    const pass = sanitizeSingleLine(config.remoteAccess.remotePassword);
    if (user && pass) {
      const passKeyword = config.security.encryptPasswords ? 'irreversible-cipher' : 'simple';
      const serviceTypes = isSsh ? 'ssh' : 'telnet';
      push(lines, 'context', 'aaa');
      push(lines, 'command', ` local-user ${user} password ${passKeyword} ${pass}`);
      push(lines, 'command', ` local-user ${user} privilege level 15`);
      push(lines, 'command', ` local-user ${user} service-type ${serviceTypes}`);
      push(lines, 'command', ' quit');
      if (isSsh) {
        push(lines, 'command', `ssh user ${user} authentication-type password`);
        push(lines, 'command', `ssh user ${user} service-type stelnet`);
      }
    } else if (user) {
      warnings.push(
        isSsh
          ? 'Mot de passe distant manquant pour l’utilisateur SSH.'
          : 'Mot de passe distant manquant pour l’utilisateur Telnet.',
      );
    }
    push(lines, 'context', 'user-interface vty 0 4');
    push(lines, 'command', ' authentication-mode aaa');
    push(lines, 'command', isSsh ? ' protocol inbound ssh' : ' protocol inbound telnet');
    push(lines, 'command', ' quit');
  }

  if (config.modules.interfaces && config.interfaces.length > 0) {
    push(lines, 'blank');
    push(lines, 'section', '# --- 4. Interfaces & Adressage IP ---');
    if (hasAnyValidIpv6Interface(config)) {
      push(lines, 'command', 'ipv6');
    }
    config.interfaces.forEach((iface, idx) => {
      const name = sanitizeSingleLine(iface.name);
      if (!name) return;
      push(lines, 'context', `interface ${name}`);
      const desc = sanitizeSingleLine(iface.description);
      if (desc) push(lines, 'command', ` description ${desc}`);

      const ip = iface.ipAddress.trim();
      const mask = normalizeDottedMask(iface.subnetMask);
      if (ip && iface.subnetMask.trim()) {
        if (!isValidIpv4(ip)) {
          warnings.push(`Interface ${name || idx + 1} : adresse IPv4 invalide (${ip}).`);
          push(lines, 'comment', ` # IP invalide : ${ip}`);
        } else if (!mask) {
          warnings.push(`Interface ${name || idx + 1} : masque invalide (${iface.subnetMask}).`);
          push(lines, 'comment', ` # Masque invalide : ${iface.subnetMask}`);
        } else {
          push(lines, 'command', ` ip address ${ip} ${mask}`);
        }
      }

      const rawIpv6 = (iface.ipv6Address ?? '').trim();
      if (rawIpv6) {
        const defaultPrefix = iface.mediaType === 'loopback' ? 128 : 64;
        const v6 = parseIpv6Input(rawIpv6, iface.ipv6Prefix ?? '', defaultPrefix);
        if (!v6.validAddress) {
          warnings.push(`Interface ${name || idx + 1} : adresse IPv6 invalide (${rawIpv6}).`);
          push(lines, 'comment', ` # IPv6 invalide : ${rawIpv6}`);
        } else if (v6.prefix === null) {
          warnings.push(`Interface ${name || idx + 1} : préfixe IPv6 invalide (${iface.ipv6Prefix ?? ''}).`);
          push(lines, 'comment', ` # Préfixe IPv6 invalide : ${iface.ipv6Prefix ?? ''}`);
        } else {
          push(lines, 'command', ' ipv6 enable');
          if (isLinkLocalIpv6(v6.address)) {
            push(lines, 'command', ` ipv6 address ${v6.address} link-local`);
          } else {
            push(lines, 'command', ` ipv6 address ${v6.address} ${v6.prefix}`);
          }
        }
      }

      // Options matérielles spécifiques : Série WAN
      if (iface.mediaType === 'serial') {
        const encap =
          iface.serialEncapsulation === 'frame-relay'
            ? 'fr'
            : (iface.serialEncapsulation ?? 'ppp');
        push(lines, 'command', ` link-protocol ${encap}`);
        if (iface.serialIsDce) {
          const clock = (iface.serialClockRate ?? '64000').replace(/\D/g, '') || '64000';
          push(lines, 'command', ` baudrate ${clock}`);
        }
      }

      // Options matérielles spécifiques : Fibre optique / SFP
      if (iface.mediaType === 'fiber') {
        if (iface.fiberMediaTypeSfp) {
          push(lines, 'command', ' combo-port fiber');
        }
        if (iface.fiberSpeed === '1000' || iface.fiberSpeed === '10000') {
          push(lines, 'command', ' undo negotiation auto');
          push(lines, 'command', ` speed ${iface.fiberSpeed}`);
          push(lines, 'command', ' duplex full');
        }
      }

      if (iface.mediaType !== 'loopback') {
        push(lines, 'command', iface.enabled ? ' undo shutdown' : ' shutdown');
      } else if (!iface.enabled) {
        push(lines, 'command', ' shutdown');
      }
      push(lines, 'command', ' quit');
    });
  }

  if (config.modules.vlans && config.vlans.length > 0) {
    push(lines, 'blank');
    push(lines, 'section', '# --- 5. VLANs & Segmentation ---');
    config.vlans.forEach((vlan) => {
      const id = vlan.vlanId.trim();
      if (!isValidVlanId(id)) {
        warnings.push(`VLAN invalide : ID « ${id || 'vide'} » (plage 1 à 4094).`);
        push(lines, 'comment', `# VLAN ignoré : ID invalide (${id || 'vide'})`);
        return;
      }
      push(lines, 'context', `vlan ${id}`);
      const vlanName = sanitizeSingleLine(vlan.name);
      if (vlanName) push(lines, 'command', ` description ${vlanName}`);
      push(lines, 'command', ' quit');

      const ports = sanitizeSingleLine(vlan.portRange);
      if (ports) {
        push(lines, 'context', `port-group group-member ${ports}`);
        push(lines, 'command', ' port link-type access');
        push(lines, 'command', ` port default vlan ${id}`);
        push(lines, 'command', ' quit');
      }
    });
  }

  if (config.modules.routing) {
    if (config.deviceType === 'switch') {
      const gw = config.defaultGateway.trim();
      const gw6 = (config.defaultGatewayIpv6 ?? '').trim();
      const ipv6EnabledGlobally = config.modules.interfaces && hasAnyValidIpv6Interface(config);
      push(lines, 'blank');
      push(lines, 'section', '# --- 6. Passerelle par défaut (Switch) ---');
      if (!gw && !gw6) {
        push(lines, 'comment', '# Aucune passerelle par défaut saisie.');
      }
      if (gw) {
        if (!isValidIpv4(gw)) {
          warnings.push(`Passerelle par défaut invalide (${gw}).`);
          push(lines, 'comment', `# Passerelle par défaut IPv4 invalide : ${gw}`);
        } else {
          push(lines, 'comment', '# Huawei VRP utilise une route statique par défaut sur les switchs.');
          push(lines, 'command', `ip route-static 0.0.0.0 0.0.0.0 ${gw}`);
        }
      }
      if (gw6) {
        if (!isValidIpv6(gw6)) {
          warnings.push(`Passerelle par défaut IPv6 invalide (${gw6}).`);
          push(lines, 'comment', `# Passerelle par défaut IPv6 invalide : ${gw6}`);
        } else {
          if (!ipv6EnabledGlobally) {
            push(lines, 'command', 'ipv6');
          }
          if (isLinkLocalIpv6(gw6)) {
            push(
              lines,
              'comment',
              `# Link-local : préciser l'interface (ex. Vlanif10 ${gw6}).`,
            );
          }
          push(lines, 'command', `ipv6 route-static :: 0 ${gw6}`);
        }
      }
    } else if (config.routes.length > 0) {
      push(lines, 'blank');
      push(lines, 'section', '# --- 6. Routage Statique / Passerelle ---');
      config.routes.forEach((route, idx) => {
        const dst = route.destination.trim();
        const mask = normalizeDottedMask(route.mask);
        const nh = route.nextHop.trim();
        if (!isValidIpv4(dst) || !mask || !isValidIpv4(nh)) {
          warnings.push(`Route ${idx + 1} : vérifiez le réseau, le masque et la passerelle.`);
          push(lines, 'comment', `# Route ${idx + 1} incomplète ou invalide`);
          return;
        }
        push(lines, 'command', `ip route-static ${dst} ${mask} ${nh}`);
      });
    }
  }

  push(lines, 'blank');
  push(lines, 'context', 'return');

  return finalizeScript(lines, warnings);
}

function finalizeScript(lines: CliLine[], warnings: string[]): GeneratedScript {
  const commandCount = lines.filter((l) => l.kind === 'command' || l.kind === 'context').length;
  const plainText = lines.map((l) => l.text).join('\n');
  return { lines, plainText, commandCount, warnings };
}

export function generateCliScript(config: NetForgeConfig): GeneratedScript {
  const anyModuleEnabled = Object.values(config.modules).some(Boolean);
  if (!anyModuleEnabled) {
    return {
      lines: [],
      plainText: '',
      commandCount: 0,
      warnings: [],
    };
  }

  switch (config.vendor) {
    case 'cisco':
      return buildCiscoScript(config);
    case 'mikrotik':
      return buildMikroTikScript(config);
    case 'huawei':
      return buildHuaweiScript(config);
  }
}
