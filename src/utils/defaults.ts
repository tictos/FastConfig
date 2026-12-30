import type {
  DeviceType,
  FiberSpeed,
  InterfaceMediaType,
  NetForgeConfig,
  NetworkInterface,
  VendorId,
} from '../types/network';

export const VENDOR_LABELS: Record<VendorId, string> = {
  cisco: 'Cisco IOS / IOS-XE',
  mikrotik: 'MikroTik RouterOS v7',
  huawei: 'Huawei VRP',
};

export const VENDOR_SHORT_LABELS: Record<VendorId, string> = {
  cisco: 'Cisco IOS / IOS-XE',
  mikrotik: 'MikroTik v7',
  huawei: 'Huawei VRP',
};

export const DEVICE_LABELS: Record<DeviceType, string> = {
  router: 'Routeur',
  switch: 'Switch',
};

export const MEDIA_TYPE_LABELS: Record<InterfaceMediaType, string> = {
  ethernet: 'Ethernet (cuivre)',
  serial: 'Série WAN (HWIC / WIC)',
  fiber: 'Fibre optique / SFP',
  loopback: 'Loopback',
  vlan: 'VLAN / SVI',
};

export const SERIAL_CLOCK_RATES = [
  { value: '64000', label: '64 000 bps (standard PT)' },
  { value: '128000', label: '128 000 bps' },
  { value: '250000', label: '250 000 bps' },
  { value: '500000', label: '500 000 bps' },
  { value: '1000000', label: '1 000 000 bps' },
  { value: '2000000', label: '2 000 000 bps' },
];

export const FIBER_SPEED_LABELS: Record<FiberSpeed, string> = {
  auto: 'Négociation auto',
  '1000': '1 Gbps (SFP)',
  '10000': '10 Gbps (SFP+)',
};

export function getInterfacePlaceholder(
  vendor: VendorId,
  deviceType: DeviceType,
  index: number,
  mediaType: InterfaceMediaType = deviceType === 'switch' ? 'vlan' : 'ethernet',
  fiberSpeed: FiberSpeed = '1000',
): string {
  if (mediaType === 'loopback') {
    if (vendor === 'mikrotik') return `loopback${index}`;
    if (vendor === 'huawei') return `LoopBack${index}`;
    return `Loopback${index}`;
  }

  if (mediaType === 'serial') {
    if (vendor === 'mikrotik') return `ppp-out${index + 1}`;
    if (vendor === 'huawei') return `Serial0/0/${index + 1}`;
    // Convention Packet Tracer (module HWIC-2T dans le slot 1 : Serial0/1/0, 0/1/1, puis 0/2/0...)
    const slot = 1 + Math.floor(index / 2);
    const port = index % 2;
    return `Serial0/${slot}/${port}`;
  }

  if (mediaType === 'fiber') {
    if (vendor === 'mikrotik') {
      return fiberSpeed === '10000' ? `sfp-sfpplus${index + 1}` : `sfp${index + 1}`;
    }
    if (vendor === 'huawei') {
      return fiberSpeed === '10000'
        ? `XGigabitEthernet0/0/${index + 1}`
        : `GigabitEthernet0/0/${24 + index}`;
    }
    return fiberSpeed === '10000'
      ? `TenGigabitEthernet0/1/${index}`
      : `GigabitEthernet0/1/${index}`;
  }

  if (mediaType === 'vlan') {
    const vlanNum = (index + 1) * 10;
    if (vendor === 'mikrotik') return `vlan${vlanNum}`;
    if (vendor === 'huawei') return `Vlanif${vlanNum}`;
    return `Vlan${vlanNum}`;
  }

  // Ethernet cuivre
  if (vendor === 'mikrotik') {
    return `ether${index + 1}`;
  }
  if (vendor === 'huawei') {
    return `GigabitEthernet0/0/${index}`;
  }
  return deviceType === 'router'
    ? `GigabitEthernet0/${index}`
    : `FastEthernet0/${index + 1}`;
}

export function getPortRangePlaceholder(vendor: VendorId): string {
  if (vendor === 'mikrotik') return 'ether2,ether3,ether4';
  if (vendor === 'huawei') return 'GigabitEthernet0/0/1 to GigabitEthernet0/0/12';
  return 'FastEthernet0/1 - 12';
}

export function createInterfaceItem(
  id: string,
  vendor: VendorId,
  deviceType: DeviceType,
  mediaType: InterfaceMediaType,
  sameTypeCount: number,
): NetworkInterface {
  const fiberSpeed: FiberSpeed = '1000';
  const name = getInterfacePlaceholder(vendor, deviceType, sameTypeCount, mediaType, fiberSpeed);

  if (mediaType === 'serial') {
    return {
      id,
      name,
      ipAddress: '',
      subnetMask: '255.255.255.252',
      ipv6Address: '',
      ipv6Prefix: '64',
      description: `Liaison WAN Série ${sameTypeCount + 1}`,
      enabled: true,
      mediaType: 'serial',
      serialIsDce: sameTypeCount === 0,
      serialClockRate: '64000',
      serialEncapsulation: vendor === 'huawei' ? 'ppp' : 'hdlc',
    };
  }

  if (mediaType === 'fiber') {
    return {
      id,
      name,
      ipAddress: '',
      subnetMask: '255.255.255.252',
      ipv6Address: '',
      ipv6Prefix: '64',
      description: `Liaison Fibre optique ${sameTypeCount + 1}`,
      enabled: true,
      mediaType: 'fiber',
      fiberSpeed,
      fiberMediaTypeSfp: vendor === 'cisco' || vendor === 'huawei',
    };
  }

  if (mediaType === 'loopback') {
    return {
      id,
      name,
      ipAddress: '',
      subnetMask: '255.255.255.255',
      ipv6Address: '',
      ipv6Prefix: '128',
      description: `Loopback management ${sameTypeCount}`,
      enabled: true,
      mediaType: 'loopback',
    };
  }

  if (mediaType === 'vlan') {
    return {
      id,
      name,
      ipAddress: '',
      subnetMask: '255.255.255.0',
      ipv6Address: '',
      ipv6Prefix: '64',
      description: `SVI VLAN ${(sameTypeCount + 1) * 10}`,
      enabled: true,
      mediaType: 'vlan',
    };
  }

  return {
    id,
    name,
    ipAddress: '',
    subnetMask: '255.255.255.0',
    ipv6Address: '',
    ipv6Prefix: '64',
    description: '',
    enabled: true,
    mediaType: 'ethernet',
  };
}

export function createDefaultConfig(vendor: VendorId = 'cisco', deviceType: DeviceType = 'router'): NetForgeConfig {
  const defaultMedia: InterfaceMediaType = deviceType === 'switch' ? 'vlan' : 'ethernet';

  return {
    vendor,
    deviceType,
    modules: {
      identity: true,
      security: true,
      remoteAccess: true,
      interfaces: true,
      vlans: false,
      routing: false,
    },
    identity: {
      hostname: deviceType === 'router' ? 'RTR-SIEGE-01' : 'SW-CORE-01',
      dnsDomain: 'infra.local',
      motdBanner: 'Accès strictement réservé aux administrateurs autorisés.',
    },
    security: {
      enablePassword: 'ChangeMeEnable!2026',
      consolePassword: 'ChangeMeConsole!2026',
      encryptPasswords: true,
    },
    remoteAccess: {
      adminUsername: 'netadmin',
      remotePassword: 'ChangeMeAdmin!2026',
      protocol: 'ssh-only',
    },
    interfaces: [
      {
        id: 'iface-1',
        name: getInterfacePlaceholder(vendor, deviceType, 0, defaultMedia),
        ipAddress: '10.10.0.1',
        subnetMask: '255.255.255.0',
        ipv6Address: '',
        ipv6Prefix: '64',
        description: 'LAN Administration',
        enabled: true,
        mediaType: defaultMedia,
      },
      {
        id: 'iface-2',
        name: getInterfacePlaceholder(vendor, deviceType, 1, defaultMedia),
        ipAddress: '192.168.100.2',
        subnetMask: '255.255.255.252',
        ipv6Address: '',
        ipv6Prefix: '64',
        description: 'Uplink WAN',
        enabled: true,
        mediaType: defaultMedia,
      },
    ],
    vlans: [
      {
        id: 'vlan-1',
        vlanId: '10',
        name: 'ADMIN',
        portRange: getPortRangePlaceholder(vendor),
      },
    ],
    defaultGateway: '10.10.0.254',
    defaultGatewayIpv6: '',
    routes: [
      {
        id: 'route-1',
        destination: '0.0.0.0',
        mask: '0.0.0.0',
        nextHop: '192.168.100.1',
      },
    ],
  };
}

/**
 * Détecte si un nom d'interface correspond encore à un nom par défaut généré automatiquement
 * pour son propre type de port / composant.
 */
export function isDefaultGeneratedInterfaceName(
  name: string,
  mediaType?: InterfaceMediaType,
): boolean {
  const t = name.trim();
  if (!mediaType) {
    return (
      /^(GigabitEthernet|FastEthernet|TenGigabitEthernet|XGigabitEthernet|Serial)\d+(\/\d+){1,2}$/.test(t) ||
      /^(Vlan|Vlanif|vlan)\d+$/.test(t) ||
      /^(Loopback|LoopBack|loopback)\d+$/.test(t) ||
      /^(ether|sfp|sfp-sfpplus|ppp-out)\d+$/.test(t)
    );
  }
  switch (mediaType) {
    case 'ethernet':
      return /^(GigabitEthernet|FastEthernet)\d+(\/\d+){1,2}$/.test(t) || /^ether\d+$/.test(t);
    case 'serial':
      return /^Serial\d+(\/\d+){1,2}$/.test(t) || /^ppp-out\d+$/.test(t);
    case 'fiber':
      return /^(GigabitEthernet|TenGigabitEthernet|XGigabitEthernet)\d+(\/\d+){1,2}$/.test(t) || /^(sfp|sfp-sfpplus)\d+$/.test(t);
    case 'loopback':
      return /^(Loopback|LoopBack|loopback)\d+$/.test(t);
    case 'vlan':
      return /^(Vlan|Vlanif|vlan)\d+$/.test(t);
  }
}

const KNOWN_DEFAULT_PORT_RANGES = new Set([
  'FastEthernet0/1 - 12',
  'ether2,ether3,ether4',
  'GigabitEthernet0/0/1 to GigabitEthernet0/0/12',
]);

export function adaptConfigForTarget(
  prev: NetForgeConfig,
  nextVendor: VendorId,
  nextDeviceType: DeviceType,
): NetForgeConfig {
  const nextHostname =
    prev.identity.hostname === 'RTR-SIEGE-01' || prev.identity.hostname === 'SW-CORE-01'
      ? nextDeviceType === 'router'
        ? 'RTR-SIEGE-01'
        : 'SW-CORE-01'
      : prev.identity.hostname;

  const counters: Record<InterfaceMediaType, number> = {
    ethernet: 0,
    serial: 0,
    fiber: 0,
    loopback: 0,
    vlan: 0,
  };

  const nextInterfaces = prev.interfaces.map((iface) => {
    const matchesOwnDefault = isDefaultGeneratedInterfaceName(iface.name, iface.mediaType);
    const switchingBetweenRouterAndSwitch = prev.deviceType !== nextDeviceType;
    let nextMediaType = iface.mediaType;

    // Lors du basculement Routeur <-> Switch, les interfaces par défaut Ethernet/SVI s'adaptent
    if (
      switchingBetweenRouterAndSwitch &&
      matchesOwnDefault &&
      (iface.mediaType === 'ethernet' || iface.mediaType === 'vlan')
    ) {
      nextMediaType = nextDeviceType === 'switch' ? 'vlan' : 'ethernet';
    }

    const idx = counters[nextMediaType];
    counters[nextMediaType] += 1;

    if (matchesOwnDefault) {
      return {
        ...iface,
        mediaType: nextMediaType,
        name: getInterfacePlaceholder(
          nextVendor,
          nextDeviceType,
          idx,
          nextMediaType,
          iface.fiberSpeed ?? '1000',
        ),
      };
    }
    return iface;
  });

  const nextVlans = prev.vlans.map((vlan) => {
    if (KNOWN_DEFAULT_PORT_RANGES.has(vlan.portRange.trim())) {
      return {
        ...vlan,
        portRange: getPortRangePlaceholder(nextVendor),
      };
    }
    return vlan;
  });

  return {
    ...prev,
    vendor: nextVendor,
    deviceType: nextDeviceType,
    identity: {
      ...prev.identity,
      hostname: nextHostname,
    },
    interfaces: nextInterfaces,
    vlans: nextVlans,
  };
}
