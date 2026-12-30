/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { TopBar, type ThemeMode } from './components/TopBar';
import { ModuleCard } from './components/ModuleCard';
import { TextField } from './components/FormField';
import { TerminalPanel } from './components/TerminalPanel';
import { generateCliScript } from './utils/cliGenerator';
import {
  adaptConfigForTarget,
  createDefaultConfig,
  createInterfaceItem,
  FIBER_SPEED_LABELS,
  getInterfacePlaceholder,
  getPortRangePlaceholder,
  isDefaultGeneratedInterfaceName,
  MEDIA_TYPE_LABELS,
  SERIAL_CLOCK_RATES,
} from './utils/defaults';
import {
  formatAsCidr,
  isLinkLocalIpv6,
  isValidDomain,
  isValidHostname,
  isValidIpv4,
  isValidIpv6,
  isValidIpv6Prefix,
  isValidVlanId,
  normalizeDottedMask,
  parseIpv6Input,
} from './utils/networkValidation';
import type {
  DeviceType,
  EnabledModules,
  FiberSpeed,
  InterfaceMediaType,
  NetForgeConfig,
  NetworkInterface,
  SerialEncapsulation,
  StaticRoute,
  VendorId,
  VlanConfig,
} from './types/network';

export default function App() {
  const [config, setConfig] = useState<NetForgeConfig>(() =>
    createDefaultConfig('cisco', 'router'),
  );
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return window.localStorage.getItem('fastconfig-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const nextIdRef = useRef(10);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    window.fastconfigDesktop?.setTheme?.(theme);
    try {
      window.localStorage.setItem('fastconfig-theme', theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  const handleThemeToggle = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const allocId = (prefix: string) => {
    nextIdRef.current += 1;
    return `${prefix}-${nextIdRef.current}`;
  };

  const script = useMemo(() => generateCliScript(config), [config]);

  const handleVendorChange = (nextVendor: VendorId) => {
    setConfig((prev) => adaptConfigForTarget(prev, nextVendor, prev.deviceType));
  };

  const handleDeviceTypeChange = (nextDeviceType: DeviceType) => {
    setConfig((prev) => adaptConfigForTarget(prev, prev.vendor, nextDeviceType));
  };

  const handleReset = () => {
    setConfig((prev) => createDefaultConfig(prev.vendor, prev.deviceType));
  };

  const toggleModule = (key: keyof EnabledModules, checked: boolean) => {
    setConfig((prev) => ({
      ...prev,
      modules: { ...prev.modules, [key]: checked },
    }));
  };

  // Interfaces helpers (avec support des composants ajoutés : Série, Fibre/SFP, Loopback, VLAN)
  const addInterface = (
    mediaType: InterfaceMediaType = config.deviceType === 'switch' ? 'vlan' : 'ethernet',
  ) => {
    const sameTypeCount = config.interfaces.filter((i) => i.mediaType === mediaType).length;
    const newItem = createInterfaceItem(
      allocId('iface'),
      config.vendor,
      config.deviceType,
      mediaType,
      sameTypeCount,
    );
    setConfig((prev) => ({ ...prev, interfaces: [...prev.interfaces, newItem] }));
  };

  const changeInterfaceMediaType = (id: string, nextType: InterfaceMediaType) => {
    setConfig((prev) => {
      const sameTypeCount = prev.interfaces.filter(
        (item) => item.id !== id && item.mediaType === nextType,
      ).length;
      return {
        ...prev,
        interfaces: prev.interfaces.map((item) => {
          if (item.id !== id) return item;
          const template = createInterfaceItem(
            item.id,
            prev.vendor,
            prev.deviceType,
            nextType,
            sameTypeCount,
          );
          const keepCustomName = !isDefaultGeneratedInterfaceName(item.name, item.mediaType);
          return {
            ...item,
            mediaType: nextType,
            name: keepCustomName ? item.name : template.name,
            subnetMask:
              nextType === 'loopback'
                ? '255.255.255.255'
                : nextType === 'serial' || nextType === 'fiber'
                  ? item.subnetMask === '255.255.255.255'
                    ? '255.255.255.252'
                    : item.subnetMask
                  : item.subnetMask === '255.255.255.255'
                    ? '255.255.255.0'
                    : item.subnetMask,
            ipv6Prefix:
              nextType === 'loopback'
                ? !item.ipv6Prefix || item.ipv6Prefix === '64'
                  ? '128'
                  : item.ipv6Prefix
                : item.ipv6Prefix === '128'
                  ? '64'
                  : (item.ipv6Prefix ?? '64'),
            serialIsDce: nextType === 'serial' ? (item.serialIsDce ?? template.serialIsDce) : undefined,
            serialClockRate:
              nextType === 'serial' ? (item.serialClockRate ?? template.serialClockRate) : undefined,
            serialEncapsulation:
              nextType === 'serial'
                ? (item.serialEncapsulation ?? template.serialEncapsulation)
                : undefined,
            fiberSpeed: nextType === 'fiber' ? (item.fiberSpeed ?? template.fiberSpeed) : undefined,
            fiberMediaTypeSfp:
              nextType === 'fiber' ? (item.fiberMediaTypeSfp ?? template.fiberMediaTypeSfp) : undefined,
          };
        }),
      };
    });
  };

  const changeFiberSpeed = (id: string, nextSpeed: FiberSpeed) => {
    setConfig((prev) => ({
      ...prev,
      interfaces: prev.interfaces.map((item, idx) => {
        if (item.id !== id) return item;
        const shouldRename = isDefaultGeneratedInterfaceName(item.name, 'fiber');
        const fiberIdx = prev.interfaces
          .slice(0, idx)
          .filter((other) => other.mediaType === 'fiber').length;
        return {
          ...item,
          fiberSpeed: nextSpeed,
          name: shouldRename
            ? getInterfacePlaceholder(prev.vendor, prev.deviceType, fiberIdx, 'fiber', nextSpeed)
            : item.name,
        };
      }),
    }));
  };

  const updateInterface = (id: string, patch: Partial<NetworkInterface>) => {
    setConfig((prev) => ({
      ...prev,
      interfaces: prev.interfaces.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  };

  const removeInterface = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      interfaces: prev.interfaces.filter((item) => item.id !== id),
    }));
  };

  // VLANs helpers
  const addVlan = () => {
    const nextNum = 10 * (config.vlans.length + 1);
    const newVlan: VlanConfig = {
      id: allocId('vlan'),
      vlanId: String(Math.min(nextNum, 4094)),
      name: `VLAN-${Math.min(nextNum, 4094)}`,
      portRange: '',
    };
    setConfig((prev) => ({ ...prev, vlans: [...prev.vlans, newVlan] }));
  };

  const updateVlan = (id: string, patch: Partial<VlanConfig>) => {
    setConfig((prev) => ({
      ...prev,
      vlans: prev.vlans.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  };

  const removeVlan = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      vlans: prev.vlans.filter((item) => item.id !== id),
    }));
  };

  // Routes helpers
  const addRoute = () => {
    const newRoute: StaticRoute = {
      id: allocId('route'),
      destination: '',
      mask: '255.255.255.0',
      nextHop: '',
    };
    setConfig((prev) => ({ ...prev, routes: [...prev.routes, newRoute] }));
  };

  const updateRoute = (id: string, patch: Partial<StaticRoute>) => {
    setConfig((prev) => ({
      ...prev,
      routes: prev.routes.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  };

  const removeRoute = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      routes: prev.routes.filter((item) => item.id !== id),
    }));
  };

  const activeModuleCount = Object.values(config.modules).filter(Boolean).length;
  const isMikroTik = config.vendor === 'mikrotik';

  // Light inline validation messages
  const hostnameError =
    config.identity.hostname.trim() && !isValidHostname(config.identity.hostname)
      ? 'Caractères alphanumériques et tirets uniquement (max. 63).'
      : null;

  const domainError =
    config.identity.dnsDomain.trim() && !isValidDomain(config.identity.dnsDomain)
      ? 'Format attendu : exemple.local ou entreprise.fr.'
      : null;

  const getMaskFeedback = (rawMask: string): { error: string | null; hint: string | null } => {
    if (!rawMask.trim()) return { error: null, hint: null };
    const cidr = formatAsCidr(rawMask);
    if (!cidr) {
      return { error: 'Masque ou CIDR invalide (ex. 255.255.255.0 ou /24).', hint: null };
    }
    if (isMikroTik) {
      return { error: null, hint: `Converti automatiquement en ${cidr} pour MikroTik` };
    }
    const dotted = normalizeDottedMask(rawMask);
    if (dotted && rawMask.trim() !== dotted) {
      return { error: null, hint: `Normalisé en ${dotted}` };
    }
    return { error: null, hint: null };
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <TopBar
        vendor={config.vendor}
        deviceType={config.deviceType}
        theme={theme}
        onVendorChange={handleVendorChange}
        onDeviceTypeChange={handleDeviceTypeChange}
        onThemeToggle={handleThemeToggle}
        onReset={handleReset}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-5 lg:px-6 lg:py-5">
        {/* Grille exacte 60% / 40% desktop */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
          {/* Colonne gauche (60 %) — Blocs modulaires */}
          <div className="space-y-4">
            {/* En-tête de contexte sobre */}
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Blocs de configuration CLI
                </h1>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  Cochez les sections souhaitées : le script se met à jour instantanément à droite.
                </p>
              </div>
              <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                {activeModuleCount} / 6 modules actifs
              </p>
            </div>
            {/* Bloc 1 : Identité & Système */}
            <ModuleCard
              id="identity"
              index={1}
              title="Identité & Système"
              description="Nom de l'équipement, domaine DNS interne et bannière d'avertissement à la connexion."
              metaSummary={config.identity.hostname.trim() || undefined}
              checked={config.modules.identity}
              onToggle={(checked) => toggleModule('identity', checked)}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Nom d'hôte (Hostname)"
                  value={config.identity.hostname}
                  onChange={(v) =>
                    setConfig((p) => ({ ...p, identity: { ...p.identity, hostname: v } }))
                  }
                  placeholder="RTR-SIEGE-01"
                  mono
                  error={hostnameError}
                />
                <TextField
                  label="Nom de domaine DNS"
                  value={config.identity.dnsDomain}
                  onChange={(v) =>
                    setConfig((p) => ({ ...p, identity: { ...p.identity, dnsDomain: v } }))
                  }
                  placeholder="infra.local"
                  mono
                  error={domainError}
                  hint={
                    config.vendor === 'cisco' && !domainError
                      ? 'Requis pour générer la clé RSA SSH.'
                      : null
                  }
                />
                <div className="sm:col-span-2">
                  <TextField
                    label="Bannière MOTD"
                    value={config.identity.motdBanner}
                    onChange={(v) =>
                      setConfig((p) => ({ ...p, identity: { ...p.identity, motdBanner: v } }))
                    }
                    placeholder="Accès strictement réservé aux administrateurs autorisés."
                  />
                </div>
              </div>
            </ModuleCard>

            {/* Bloc 2 : Sécurité & Mots de passe locaux */}
            <ModuleCard
              id="security"
              index={2}
              title="Sécurité & Mots de passe locaux"
              description="Protection du mode privilégié, de la ligne console et chiffrement des secrets."
              metaSummary={config.security.encryptPasswords ? 'Chiffrement actif' : 'En clair'}
              checked={config.modules.security}
              onToggle={(checked) => toggleModule('security', checked)}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Mot de passe privilégié / Enable"
                  value={config.security.enablePassword}
                  onChange={(v) =>
                    setConfig((p) => ({
                      ...p,
                      security: { ...p.security, enablePassword: v },
                    }))
                  }
                  placeholder="MotDePasseEnable"
                  mono
                  hint={
                    isMikroTik
                      ? 'Appliqué au compte local admin sous RouterOS v7.'
                      : null
                  }
                />
                <TextField
                  label="Mot de passe Console"
                  value={config.security.consolePassword}
                  onChange={(v) =>
                    setConfig((p) => ({
                      ...p,
                      security: { ...p.security, consolePassword: v },
                    }))
                  }
                  placeholder="MotDePasseConsole"
                  mono
                  hint={
                    isMikroTik
                      ? 'Informatif : RouterOS utilise /user sur la console série.'
                      : null
                  }
                />
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 select-none dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={config.security.encryptPasswords}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        security: { ...p.security, encryptPasswords: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 accent-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:accent-blue-500"
                  />
                  <span className="font-medium">
                    Chiffrer les mots de passe dans la configuration
                  </span>
                </label>
              </div>
            </ModuleCard>

            {/* Bloc 3 : Accès distant (VTY / SSH) */}
            <ModuleCard
              id="remoteAccess"
              index={3}
              title="Accès distant (VTY / SSH / Telnet)"
              description="Compte d'administration distant et choix exclusif du protocole (SSH v2 ou Telnet)."
              metaSummary={
                config.remoteAccess.protocol === 'ssh-only'
                  ? 'SSH v2 uniquement'
                  : 'Telnet uniquement'
              }
              checked={config.modules.remoteAccess}
              onToggle={(checked) => toggleModule('remoteAccess', checked)}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Utilisateur admin"
                  value={config.remoteAccess.adminUsername}
                  onChange={(v) =>
                    setConfig((p) => ({
                      ...p,
                      remoteAccess: { ...p.remoteAccess, adminUsername: v },
                    }))
                  }
                  placeholder="netadmin"
                  mono
                />
                <TextField
                  label="Mot de passe distant"
                  value={config.remoteAccess.remotePassword}
                  onChange={(v) =>
                    setConfig((p) => ({
                      ...p,
                      remoteAccess: { ...p.remoteAccess, remotePassword: v },
                    }))
                  }
                  placeholder="MotDePasseAdmin"
                  mono
                />
              </div>

              <fieldset className="mt-4 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <legend className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Protocole d'accès autorisé
                </legend>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={config.remoteAccess.protocol === 'ssh-only'}
                    onClick={() =>
                      setConfig((p) => ({
                        ...p,
                        remoteAccess: { ...p.remoteAccess, protocol: 'ssh-only' },
                      }))
                    }
                    className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400 ${
                      config.remoteAccess.protocol === 'ssh-only'
                        ? 'border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white'
                    }`}
                  >
                    SSH v2 uniquement (recommandé)
                  </button>
                  <button
                    type="button"
                    aria-pressed={config.remoteAccess.protocol === 'telnet-only'}
                    onClick={() =>
                      setConfig((p) => ({
                        ...p,
                        remoteAccess: { ...p.remoteAccess, protocol: 'telnet-only' },
                      }))
                    }
                    className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400 ${
                      config.remoteAccess.protocol === 'telnet-only'
                        ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-amber-500/80 dark:bg-amber-950/50 dark:text-amber-300'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white'
                    }`}
                  >
                    Telnet uniquement
                  </button>
                </div>
              </fieldset>
            </ModuleCard>

            {/* Bloc 4 : Interfaces & Adressage IP */}
            <ModuleCard
              id="interfaces"
              index={4}
              title="Interfaces & Adressage IP"
              description="Ports Ethernet, Série WAN (HWIC/WIC), Fibre optique / SFP, Loopback et SVI (IPv4 / IPv6)."
              metaSummary={`${config.interfaces.length} ${
                config.interfaces.length > 1 ? 'interfaces' : 'interface'
              }`}
              checked={config.modules.interfaces}
              onToggle={(checked) => toggleModule('interfaces', checked)}
            >
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {config.interfaces.map((iface, idx) => {
                  const ipErr =
                    iface.ipAddress.trim() && !isValidIpv4(iface.ipAddress)
                      ? 'Adresse IPv4 invalide.'
                      : null;
                  const maskFb = getMaskFeedback(iface.subnetMask);
                  const isSerial = iface.mediaType === 'serial';
                  const isFiber = iface.mediaType === 'fiber';
                  const isLoopback = iface.mediaType === 'loopback';
                  const rawIpv6 = (iface.ipv6Address ?? '').trim();
                  const parsedIpv6 = rawIpv6
                    ? parseIpv6Input(rawIpv6, iface.ipv6Prefix ?? '', isLoopback ? 128 : 64)
                    : null;
                  const ipv6Err =
                    parsedIpv6 && !parsedIpv6.validAddress
                      ? 'Adresse IPv6 invalide (ex. 2001:db8:10::1 ou fe80::1).'
                      : null;
                  const ipv6IsLinkLocal =
                    parsedIpv6?.validAddress && isLinkLocalIpv6(parsedIpv6.address);
                  const ipv6Hint =
                    !ipv6Err && ipv6IsLinkLocal && !isMikroTik
                      ? 'Adresse Link-Local détectée (mode link-local).'
                      : !ipv6Err && rawIpv6.includes('/') && parsedIpv6?.prefix !== null
                        ? `Préfixe /${parsedIpv6?.prefix} détecté dans l’adresse.`
                        : null;
                  const rawIpv6Prefix = (iface.ipv6Prefix ?? '').trim();
                  const ipv6PrefixErr =
                    rawIpv6Prefix && isValidIpv6Prefix(rawIpv6Prefix) === null
                      ? 'Préfixe IPv6 invalide (0 à 128).'
                      : null;
                  const showDceOptions = isSerial && !isMikroTik;
                  const showComboOption = isFiber && !isMikroTik;

                  return (
                    <div
                      key={iface.id}
                      data-testid="interface-row"
                      className={idx === 0 ? 'pb-4' : 'py-4'}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                            Interface {idx + 1}
                          </span>
                          <select
                            aria-label={`Type de composant pour l'interface ${idx + 1}`}
                            value={iface.mediaType}
                            onChange={(e) =>
                              changeInterfaceMediaType(
                                iface.id,
                                e.target.value as InterfaceMediaType,
                              )
                            }
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:focus-visible:outline-blue-400"
                          >
                            {(Object.keys(MEDIA_TYPE_LABELS) as InterfaceMediaType[]).map(
                              (typeKey) => (
                                <option key={typeKey} value={typeKey}>
                                  {MEDIA_TYPE_LABELS[typeKey]}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                        <div className="flex items-center gap-4">
                          {!isLoopback && (
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none dark:text-slate-300">
                              <input
                                type="checkbox"
                                checked={iface.enabled}
                                onChange={(e) =>
                                  updateInterface(iface.id, { enabled: e.target.checked })
                                }
                                className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-700 dark:border-slate-600 dark:accent-blue-500"
                              />
                              <span>
                                {config.vendor === 'huawei'
                                  ? 'undo shutdown'
                                  : isMikroTik
                                    ? 'Active (disabled=no)'
                                    : 'no shutdown'}
                              </span>
                            </label>
                          )}
                          {config.interfaces.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeInterface(iface.id)}
                              aria-label={`Supprimer l'interface ${iface.name || idx + 1}`}
                              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <TextField
                          label="Nom de l'interface (slot éditable)"
                          value={iface.name}
                          onChange={(v) => updateInterface(iface.id, { name: v })}
                          placeholder={getInterfacePlaceholder(
                            config.vendor,
                            config.deviceType,
                            idx,
                            iface.mediaType,
                            iface.fiberSpeed ?? '1000',
                          )}
                          mono
                          hint={
                            isSerial && config.vendor === 'cisco'
                              ? 'Ex. Packet Tracer : Serial0/1/0, Serial0/2/0, Serial0/3/0.'
                              : isFiber && config.vendor === 'cisco'
                                ? 'Ex. GigabitEthernet0/1/0 ou TenGigabitEthernet0/1/0.'
                                : null
                          }
                        />
                        <TextField
                          label="Description"
                          value={iface.description}
                          onChange={(v) => updateInterface(iface.id, { description: v })}
                          placeholder="LAN Administration"
                        />
                        <TextField
                          label="Adresse IPv4"
                          value={iface.ipAddress}
                          onChange={(v) => updateInterface(iface.id, { ipAddress: v })}
                          placeholder="10.10.0.1"
                          mono
                          error={ipErr}
                        />
                        <TextField
                          label="Masque IPv4 (ou CIDR)"
                          value={iface.subnetMask}
                          onChange={(v) => updateInterface(iface.id, { subnetMask: v })}
                          placeholder="255.255.255.0"
                          mono
                          error={maskFb.error}
                          hint={maskFb.hint}
                        />
                        <TextField
                          label="Adresse IPv6 (optionnel)"
                          value={iface.ipv6Address ?? ''}
                          onChange={(v) => updateInterface(iface.id, { ipv6Address: v })}
                          placeholder="2001:db8:10::1"
                          mono
                          error={ipv6Err}
                          hint={ipv6Hint}
                        />
                        <TextField
                          label="Préfixe IPv6"
                          value={iface.ipv6Prefix ?? (isLoopback ? '128' : '64')}
                          onChange={(v) => updateInterface(iface.id, { ipv6Prefix: v })}
                          placeholder={isLoopback ? '128' : '64'}
                          mono
                          error={ipv6PrefixErr}
                          hint={
                            !ipv6PrefixErr && ipv6IsLinkLocal && !isMikroTik
                              ? 'Optionnel en mode link-local.'
                              : null
                          }
                        />
                      </div>

                      {/* Options contextuelles pour port Série WAN */}
                      {showDceOptions && (
                        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-dashed border-slate-200 pt-3 dark:border-slate-800 sm:grid-cols-3">
                          <div>
                            <label
                              htmlFor={`encap-${iface.id}`}
                              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                              Encapsulation WAN
                            </label>
                            <select
                              id={`encap-${iface.id}`}
                              value={iface.serialEncapsulation ?? 'hdlc'}
                              onChange={(e) =>
                                updateInterface(iface.id, {
                                  serialEncapsulation: e.target.value as SerialEncapsulation,
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:bg-slate-900 dark:focus-visible:outline-blue-400"
                            >
                              <option value="hdlc">HDLC</option>
                              <option value="ppp">PPP</option>
                              <option value="frame-relay">Frame-Relay</option>
                            </select>
                          </div>

                          <div className="flex items-end pb-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none dark:text-slate-300">
                              <input
                                type="checkbox"
                                checked={Boolean(iface.serialIsDce)}
                                onChange={(e) =>
                                  updateInterface(iface.id, { serialIsDce: e.target.checked })
                                }
                                className="h-4 w-4 rounded border-slate-300 accent-blue-700 dark:border-slate-600 dark:accent-blue-500"
                              />
                              <span>Côté DCE (horloge)</span>
                            </label>
                          </div>

                          <div>
                            <label
                              htmlFor={`clock-${iface.id}`}
                              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                              {config.vendor === 'huawei' ? 'Baudrate' : 'Clock rate'}
                            </label>
                            <select
                              id={`clock-${iface.id}`}
                              disabled={!iface.serialIsDce}
                              value={iface.serialClockRate ?? '64000'}
                              onChange={(e) =>
                                updateInterface(iface.id, { serialClockRate: e.target.value })
                              }
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:bg-white focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:bg-slate-900 dark:focus-visible:outline-blue-400"
                            >
                              {SERIAL_CLOCK_RATES.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      {/* Options contextuelles pour Fibre optique / SFP */}
                      {isFiber && (
                        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-dashed border-slate-200 pt-3 dark:border-slate-800 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor={`fiber-speed-${iface.id}`}
                              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                              Débit / module optique
                            </label>
                            <select
                              id={`fiber-speed-${iface.id}`}
                              value={iface.fiberSpeed ?? '1000'}
                              onChange={(e) =>
                                changeFiberSpeed(iface.id, e.target.value as FiberSpeed)
                              }
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:bg-slate-900 dark:focus-visible:outline-blue-400"
                            >
                              {(Object.keys(FIBER_SPEED_LABELS) as FiberSpeed[]).map((spd) => (
                                <option key={spd} value={spd}>
                                  {FIBER_SPEED_LABELS[spd]}
                                </option>
                              ))}
                            </select>
                          </div>

                          {showComboOption && (
                            <div className="flex items-end pb-2">
                              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none dark:text-slate-300">
                                <input
                                  type="checkbox"
                                  checked={Boolean(iface.fiberMediaTypeSfp)}
                                  onChange={(e) =>
                                    updateInterface(iface.id, {
                                      fiberMediaTypeSfp: e.target.checked,
                                    })
                                  }
                                  className="h-4 w-4 rounded border-slate-300 accent-blue-700 dark:border-slate-600 dark:accent-blue-500"
                                />
                                <span>
                                  {config.vendor === 'huawei'
                                    ? 'Port combo fibre (combo-port fiber)'
                                    : 'Port combo SFP (media-type sfp)'}
                                </span>
                              </label>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => addInterface()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ajouter une interface</span>
                </button>
                <button
                  type="button"
                  onClick={() => addInterface('serial')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Port Série</span>
                </button>
                <button
                  type="button"
                  onClick={() => addInterface('fiber')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Fibre / SFP</span>
                </button>
                <button
                  type="button"
                  onClick={() => addInterface('loopback')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Loopback</span>
                </button>
              </div>
            </ModuleCard>

            {/* Bloc 5 : VLANs & Segmentation (décoché par défaut) */}
            <ModuleCard
              id="vlans"
              index={5}
              title="VLANs & Segmentation"
              description="Création de VLANs et affectation d'une plage de ports en mode accès."
              metaSummary={
                config.modules.vlans
                  ? `${config.vlans.length} VLAN${config.vlans.length > 1 ? 's' : ''}`
                  : 'Désactivé'
              }
              checked={config.modules.vlans}
              onToggle={(checked) => toggleModule('vlans', checked)}
            >
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {config.vlans.map((vlan, idx) => {
                  const vlanErr =
                    vlan.vlanId.trim() && !isValidVlanId(vlan.vlanId)
                      ? 'Entier compris entre 1 et 4094.'
                      : null;
                  return (
                    <div
                      key={vlan.id}
                      data-testid="vlan-row"
                      className={idx === 0 ? 'pb-4' : 'py-4'}
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                          VLAN {idx + 1}
                        </span>
                        {config.vlans.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeVlan(vlan.id)}
                            aria-label={`Supprimer le VLAN ${vlan.vlanId || idx + 1}`}
                            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <TextField
                          label="ID VLAN"
                          value={vlan.vlanId}
                          onChange={(v) => updateVlan(vlan.id, { vlanId: v })}
                          placeholder="10"
                          mono
                          error={vlanErr}
                        />
                        <TextField
                          label="Nom du VLAN"
                          value={vlan.name}
                          onChange={(v) => updateVlan(vlan.id, { name: v })}
                          placeholder="ADMIN"
                          mono
                        />
                        <TextField
                          label="Plage de ports assignés"
                          value={vlan.portRange}
                          onChange={(v) => updateVlan(vlan.id, { portRange: v })}
                          placeholder={getPortRangePlaceholder(config.vendor)}
                          mono
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={addVlan}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ajouter un VLAN</span>
                </button>
              </div>
            </ModuleCard>

            {/* Bloc 6 : Passerelle par défaut (Switch) ou Routage Statique (Routeur) */}
            <ModuleCard
              id="routing"
              index={6}
              title={
                config.deviceType === 'switch'
                  ? 'Passerelle par défaut (Switch)'
                  : 'Routage Statique / Passerelle'
              }
              description={
                config.deviceType === 'switch'
                  ? 'Passerelle de management permettant au switch de joindre les autres sous-réseaux.'
                  : 'Route par défaut (0.0.0.0/0) ou routes statiques vers des réseaux distants.'
              }
              metaSummary={
                !config.modules.routing
                  ? 'Désactivé'
                  : config.deviceType === 'switch'
                    ? config.defaultGateway.trim() && config.defaultGatewayIpv6.trim()
                      ? `${config.defaultGateway.trim()} + IPv6`
                      : config.defaultGateway.trim() ||
                        config.defaultGatewayIpv6.trim() ||
                        'Non définie'
                    : `${config.routes.length} route${config.routes.length > 1 ? 's' : ''}`
              }
              checked={config.modules.routing}
              onToggle={(checked) => toggleModule('routing', checked)}
            >
              {config.deviceType === 'switch' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Passerelle par défaut IPv4 (optionnel)"
                    value={config.defaultGateway}
                    onChange={(v) => setConfig((p) => ({ ...p, defaultGateway: v }))}
                    placeholder="10.10.0.254"
                    mono
                    error={
                      config.defaultGateway.trim() && !isValidIpv4(config.defaultGateway)
                        ? 'Adresse IPv4 invalide.'
                        : null
                    }
                    hint={
                      config.vendor === 'cisco'
                        ? 'Génère : ip default-gateway <IP> (switch L2 Packet Tracer / Catalyst).'
                        : config.vendor === 'mikrotik'
                          ? 'Génère : /ip route add dst-address=0.0.0.0/0 gateway=<IP>.'
                          : 'Génère : ip route-static 0.0.0.0 0.0.0.0 <IP>.'
                    }
                  />
                  <TextField
                    label="Passerelle par défaut IPv6 (optionnel)"
                    value={config.defaultGatewayIpv6}
                    onChange={(v) => setConfig((p) => ({ ...p, defaultGatewayIpv6: v }))}
                    placeholder="2001:db8:10::254"
                    mono
                    error={
                      config.defaultGatewayIpv6.trim() && !isValidIpv6(config.defaultGatewayIpv6)
                        ? 'Adresse IPv6 invalide (sans préfixe /64).'
                        : null
                    }
                    hint={
                      isLinkLocalIpv6(config.defaultGatewayIpv6)
                        ? 'Adresse link-local : précisez l’interface de sortie si votre équipement l’exige.'
                        : config.vendor === 'cisco'
                          ? 'Génère : ipv6 route ::/0 <IPv6> (L3 / IOS compatible ; sur un 2960 L2, apprise via RA).'
                          : config.vendor === 'mikrotik'
                            ? 'Génère : /ipv6 route add dst-address=::/0 gateway=<IPv6>.'
                            : 'Génère : ipv6 route-static :: 0 <IPv6>.'
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {config.routes.map((route, idx) => {
                      const dstErr =
                        route.destination.trim() && !isValidIpv4(route.destination)
                          ? 'IPv4 invalide.'
                          : null;
                      const nhErr =
                        route.nextHop.trim() && !isValidIpv4(route.nextHop)
                          ? 'Passerelle IPv4 invalide.'
                          : null;
                      const maskFb = getMaskFeedback(route.mask);
                      return (
                        <div
                          key={route.id}
                          data-testid="route-row"
                          className={idx === 0 ? 'pb-4' : 'py-4'}
                        >
                          <div className="mb-3 flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                              Route {idx + 1}
                            </span>
                            {config.routes.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeRoute(route.id)}
                                aria-label={`Supprimer la route ${route.destination || idx + 1}`}
                                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <TextField
                              label="Réseau cible"
                              value={route.destination}
                              onChange={(v) => updateRoute(route.id, { destination: v })}
                              placeholder="0.0.0.0"
                              mono
                              error={dstErr}
                            />
                            <TextField
                              label="Masque (ou CIDR)"
                              value={route.mask}
                              onChange={(v) => updateRoute(route.id, { mask: v })}
                              placeholder="0.0.0.0"
                              mono
                              error={maskFb.error}
                              hint={maskFb.hint}
                            />
                            <TextField
                              label="Passerelle / Next-Hop"
                              value={route.nextHop}
                              onChange={(v) => updateRoute(route.id, { nextHop: v })}
                              placeholder="192.168.100.1"
                              mono
                              error={nhErr}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={addRoute}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ajouter une route</span>
                    </button>
                  </div>
                </>
              )}
            </ModuleCard>
          </div>

          {/* Colonne droite (40 %, fixe au défilement) */}
          <div className="lg:sticky lg:top-[80px] lg:self-start">
            <TerminalPanel
              vendor={config.vendor}
              deviceType={config.deviceType}
              script={script}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
