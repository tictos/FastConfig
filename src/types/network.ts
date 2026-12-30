export type VendorId = 'cisco' | 'mikrotik' | 'huawei';
export type DeviceType = 'router' | 'switch';
export type RemoteProtocol = 'ssh-only' | 'telnet-only';
export type InterfaceMediaType = 'ethernet' | 'serial' | 'fiber' | 'loopback' | 'vlan';
export type SerialEncapsulation = 'hdlc' | 'ppp' | 'frame-relay';
export type FiberSpeed = 'auto' | '1000' | '10000';

export interface NetworkInterface {
  id: string;
  name: string;
  ipAddress: string;
  subnetMask: string;
  ipv6Address?: string;
  ipv6Prefix?: string;
  description: string;
  enabled: boolean; // corresponds to no shutdown / undo shutdown / disabled=no
  mediaType: InterfaceMediaType;
  // Options pour modules Série WAN (ex. HWIC-2T / WIC-2T sous Packet Tracer)
  serialIsDce?: boolean;
  serialClockRate?: string;
  serialEncapsulation?: SerialEncapsulation;
  // Options pour modules Fibre optique / SFP
  fiberSpeed?: FiberSpeed;
  fiberMediaTypeSfp?: boolean;
}

export interface VlanConfig {
  id: string;
  vlanId: string;
  name: string;
  portRange: string;
}

export interface StaticRoute {
  id: string;
  destination: string;
  mask: string;
  nextHop: string;
}

export interface IdentityConfig {
  hostname: string;
  dnsDomain: string;
  motdBanner: string;
}

export interface SecurityConfig {
  enablePassword: string;
  consolePassword: string;
  encryptPasswords: boolean;
}

export interface RemoteAccessConfig {
  adminUsername: string;
  remotePassword: string;
  protocol: RemoteProtocol;
}

export interface EnabledModules {
  identity: boolean;
  security: boolean;
  remoteAccess: boolean;
  interfaces: boolean;
  vlans: boolean;
  routing: boolean;
}

export interface NetForgeConfig {
  vendor: VendorId;
  deviceType: DeviceType;
  modules: EnabledModules;
  identity: IdentityConfig;
  security: SecurityConfig;
  remoteAccess: RemoteAccessConfig;
  interfaces: NetworkInterface[];
  vlans: VlanConfig[];
  defaultGateway: string;
  defaultGatewayIpv6: string;
  routes: StaticRoute[];
}

export type CliLineKind = 'comment' | 'section' | 'command' | 'blank' | 'context';

export interface CliLine {
  kind: CliLineKind;
  text: string;
}

export interface GeneratedScript {
  lines: CliLine[];
  plainText: string;
  commandCount: number;
  warnings: string[];
}
