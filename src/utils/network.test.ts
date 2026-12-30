import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cidrToMask,
  formatAsCidr,
  isLinkLocalIpv6,
  isValidDomain,
  isValidHostname,
  isValidIpv4,
  isValidIpv6,
  isValidIpv6Prefix,
  isValidVlanId,
  maskToCidr,
  parseIpv6Input,
} from './networkValidation';
import { generateCliScript } from './cliGenerator';
import { adaptConfigForTarget, createDefaultConfig } from './defaults';
import type { DeviceType, VendorId } from '../types/network';

test('IPv4 validation accepts valid addresses and rejects invalid ones', () => {
  assert.equal(isValidIpv4('10.0.0.1'), true);
  assert.equal(isValidIpv4('192.168.1.254'), true);
  assert.equal(isValidIpv4('0.0.0.0'), true);
  assert.equal(isValidIpv4('255.255.255.252'), true);

  assert.equal(isValidIpv4('256.0.0.1'), false);
  assert.equal(isValidIpv4('10.0.0'), false);
  assert.equal(isValidIpv4('01.0.0.1'), false);
  assert.equal(isValidIpv4('abc.def.ghi.jkl'), false);
  assert.equal(isValidIpv4(''), false);
});

test('Subnet mask to CIDR conversion and reverse', () => {
  assert.equal(maskToCidr('255.255.255.0'), 24);
  assert.equal(maskToCidr('255.255.255.252'), 30);
  assert.equal(maskToCidr('255.255.0.0'), 16);
  assert.equal(maskToCidr('0.0.0.0'), 0);
  assert.equal(maskToCidr('/24'), 24);
  assert.equal(maskToCidr('28'), 28);
  assert.equal(maskToCidr('255.0.255.0'), null);
  assert.equal(maskToCidr('255.255.255.999'), null);

  assert.equal(formatAsCidr('255.255.255.0'), '/24');
  assert.equal(cidrToMask(24), '255.255.255.0');
  assert.equal(cidrToMask(0), '0.0.0.0');
  assert.equal(cidrToMask(30), '255.255.255.252');
});

test('Hostname, domain, and VLAN ID validation', () => {
  assert.equal(isValidHostname('RTR-SIEGE-01'), true);
  assert.equal(isValidHostname('-bad'), false);
  assert.equal(isValidDomain('infra.local'), true);
  assert.equal(isValidDomain('localhost'), false);
  assert.equal(isValidVlanId('1'), true);
  assert.equal(isValidVlanId('4094'), true);
  assert.equal(isValidVlanId('0'), false);
  assert.equal(isValidVlanId('4095'), false);
});

test('Never emits final save commands across all vendors and device types', () => {
  const vendors: VendorId[] = ['cisco', 'mikrotik', 'huawei'];
  const devices: DeviceType[] = ['router', 'switch'];
  const forbiddenPatterns = [
    /\bwrite\s+memory\b/i,
    /\bwr\s+mem\b/i,
    /\bcopy\s+running-config\s+startup-config\b/i,
    /\bcopy\s+run\s+start\b/i,
    /^\s*save\s*$/im,
    /\/system\s+backup\s+save/i,
    /\/export\s+file=/i,
  ];

  for (const vendor of vendors) {
    for (const deviceType of devices) {
      const cfg = createDefaultConfig(vendor, deviceType);
      cfg.modules.vlans = true;
      cfg.modules.routing = true;
      const script = generateCliScript(cfg);
      for (const pattern of forbiddenPatterns) {
        assert.equal(
          pattern.test(script.plainText),
          false,
          `Forbidden save command matched ${pattern} for ${vendor} ${deviceType}`,
        );
      }
    }
  }
});

test('Cisco IOS script includes expected commands and excludes unchecked modules', () => {
  const cfg = createDefaultConfig('cisco', 'router');
  const script = generateCliScript(cfg);
  assert.match(script.plainText, /hostname RTR-SIEGE-01/);
  assert.match(script.plainText, /enable secret ChangeMeEnable!2026/);
  assert.match(script.plainText, /service password-encryption/);
  assert.match(script.plainText, /crypto key generate rsa\n/);
  assert.doesNotMatch(script.plainText, /modulus 2048/);
  assert.match(script.plainText, /ip ssh version 2\n/);
  assert.match(script.plainText, /transport input ssh\n/);
  assert.match(script.plainText, /ip address 10\.10\.0\.1 255\.255\.255\.0/);
  assert.doesNotMatch(script.plainText, /vlan 10/);
  assert.doesNotMatch(script.plainText, /ip route /);

  cfg.remoteAccess.protocol = 'telnet-only';
  const telnetScript = generateCliScript(cfg);
  assert.match(telnetScript.plainText, /transport input telnet\n/);
  assert.doesNotMatch(telnetScript.plainText, /transport input ssh/);
  assert.doesNotMatch(telnetScript.plainText, /crypto key generate rsa/);
  assert.doesNotMatch(telnetScript.plainText, /ip ssh version 2/);

  cfg.remoteAccess.protocol = 'ssh-only';
  cfg.modules.vlans = true;
  cfg.modules.routing = true;
  const full = generateCliScript(cfg);
  assert.match(full.plainText, /vlan 10/);
  assert.match(full.plainText, /ip route 0\.0\.0\.0 0\.0\.0\.0 192\.168\.100\.1/);
});

test('MikroTik RouterOS v7 converts masks automatically to CIDR notation', () => {
  const cfg = createDefaultConfig('mikrotik', 'router');
  cfg.modules.routing = true;
  cfg.modules.vlans = true;
  const script = generateCliScript(cfg);
  assert.match(script.plainText, /\/system identity set name="RTR-SIEGE-01"/);
  assert.match(script.plainText, /address=10\.10\.0\.1\/24/);
  assert.match(script.plainText, /address=192\.168\.100\.2\/30/);
  assert.match(script.plainText, /dst-address=0\.0\.0\.0\/0 gateway=192\.168\.100\.1/);
  assert.match(script.plainText, /\/ip service set ssh disabled=no/);
  assert.match(script.plainText, /\/ip service set telnet disabled=yes/);

  cfg.remoteAccess.protocol = 'telnet-only';
  const telnetScript = generateCliScript(cfg);
  assert.match(telnetScript.plainText, /\/ip service set ssh disabled=yes/);
  assert.match(telnetScript.plainText, /\/ip service set telnet disabled=no/);
  assert.doesNotMatch(telnetScript.plainText, /\/ip ssh set strong-crypto=yes/);
});

test('Huawei VRP script uses authentic VRP syntax and honors telnet-only toggle', () => {
  const cfg = createDefaultConfig('huawei', 'switch');
  cfg.remoteAccess.protocol = 'telnet-only';
  cfg.modules.vlans = true;
  cfg.modules.routing = true;
  const script = generateCliScript(cfg);
  assert.match(script.plainText, /system-view/);
  assert.match(script.plainText, /sysname SW-CORE-01/);
  assert.match(script.plainText, /super password level 15 cipher/);
  assert.match(script.plainText, /telnet server enable/);
  assert.doesNotMatch(script.plainText, /stelnet server enable/);
  assert.doesNotMatch(script.plainText, /rsa local-key-pair create/);
  assert.match(script.plainText, /service-type telnet\n/);
  assert.match(script.plainText, /protocol inbound telnet\n/);
  assert.doesNotMatch(script.plainText, /protocol inbound all/);
  assert.match(script.plainText, /undo shutdown/);
  assert.match(script.plainText, /port default vlan 10/);
  assert.match(script.plainText, /ip route-static 0\.0\.0\.0 0\.0\.0\.0 10\.10\.0\.254/);
  assert.match(script.plainText, /return$/);
});

test('Returns empty script when all modules are unchecked', () => {
  const cfg = createDefaultConfig('cisco', 'router');
  cfg.modules = {
    identity: false,
    security: false,
    remoteAccess: false,
    interfaces: false,
    vlans: false,
    routing: false,
  };
  const script = generateCliScript(cfg);
  assert.equal(script.plainText, '');
  assert.equal(script.commandCount, 0);
});

test('adaptConfigForTarget swaps default interface names while preserving custom names', () => {
  const cfg = createDefaultConfig('cisco', 'router');
  cfg.interfaces[1].name = 'Loopback0';
  const adapted = adaptConfigForTarget(cfg, 'mikrotik', 'router');
  assert.equal(adapted.interfaces[0].name, 'ether1');
  assert.equal(adapted.interfaces[1].name, 'Loopback0');
});

test('Cisco IOS generates Serial WAN DCE clock rate, encapsulation, Fiber SFP, and Loopback', () => {
  const cfg = createDefaultConfig('cisco', 'router');
  cfg.interfaces = [
    {
      id: 's1',
      name: 'Serial0/1/0',
      ipAddress: '10.0.0.1',
      subnetMask: '255.255.255.252',
      description: 'WAN vers Agence',
      enabled: true,
      mediaType: 'serial',
      serialIsDce: true,
      serialClockRate: '64000',
      serialEncapsulation: 'ppp',
    },
    {
      id: 'f1',
      name: 'GigabitEthernet0/1/0',
      ipAddress: '10.20.0.1',
      subnetMask: '255.255.255.252',
      description: 'Liaison Fibre',
      enabled: true,
      mediaType: 'fiber',
      fiberSpeed: '1000',
      fiberMediaTypeSfp: true,
    },
    {
      id: 'l0',
      name: 'Loopback0',
      ipAddress: '1.1.1.1',
      subnetMask: '255.255.255.255',
      description: 'Mgmt',
      enabled: true,
      mediaType: 'loopback',
    },
  ];
  const script = generateCliScript(cfg);
  assert.match(script.plainText, /interface Serial0\/1\/0/);
  assert.match(script.plainText, /encapsulation ppp/);
  assert.match(script.plainText, /clock rate 64000/);
  assert.match(script.plainText, /interface GigabitEthernet0\/1\/0/);
  assert.match(script.plainText, /media-type sfp/);
  assert.match(script.plainText, /speed 1000/);
  assert.match(script.plainText, /duplex full/);
  assert.match(script.plainText, /interface Loopback0/);
  assert.match(script.plainText, /ip address 1\.1\.1\.1 255\.255\.255\.255/);
  assert.doesNotMatch(script.plainText, /write memory|copy running-config startup-config/i);
});

test('MikroTik and Huawei adapt Serial, Fiber SFP, and Loopback modules properly', () => {
  const cfg = createDefaultConfig('cisco', 'router');
  cfg.interfaces = [
    {
      id: 's1',
      name: 'Serial0/1/0',
      ipAddress: '10.0.0.1',
      subnetMask: '255.255.255.252',
      description: 'WAN Série',
      enabled: true,
      mediaType: 'serial',
      serialIsDce: true,
      serialClockRate: '128000',
      serialEncapsulation: 'frame-relay',
    },
    {
      id: 'f1',
      name: 'TenGigabitEthernet0/1/0',
      ipAddress: '10.20.0.1',
      subnetMask: '255.255.255.252',
      description: 'Uplink 10G',
      enabled: true,
      mediaType: 'fiber',
      fiberSpeed: '10000',
      fiberMediaTypeSfp: true,
    },
    {
      id: 'l0',
      name: 'Loopback0',
      ipAddress: '2.2.2.2',
      subnetMask: '255.255.255.255',
      description: 'Router ID',
      enabled: true,
      mediaType: 'loopback',
    },
  ];

  const mtCfg = adaptConfigForTarget(cfg, 'mikrotik', 'router');
  assert.equal(mtCfg.interfaces[1].name, 'sfp-sfpplus1');
  assert.equal(mtCfg.interfaces[2].name, 'loopback0');
  const mtScript = generateCliScript(mtCfg);
  assert.match(mtScript.plainText, /speed=10Gbps full-duplex=yes/);
  assert.match(mtScript.plainText, /\/interface bridge add name="loopback0"/);
  assert.match(mtScript.plainText, /address=2\.2\.2\.2\/32/);

  const hwCfg = adaptConfigForTarget(cfg, 'huawei', 'router');
  assert.equal(hwCfg.interfaces[0].name, 'Serial0/0/1');
  assert.equal(hwCfg.interfaces[1].name, 'XGigabitEthernet0/0/1');
  assert.equal(hwCfg.interfaces[2].name, 'LoopBack0');
  const hwScript = generateCliScript(hwCfg);
  assert.match(hwScript.plainText, /link-protocol fr/);
  assert.match(hwScript.plainText, /baudrate 128000/);
  assert.match(hwScript.plainText, /combo-port fiber/);
  assert.match(hwScript.plainText, /speed 10000/);
  assert.doesNotMatch(hwScript.plainText, /^\s*save\s*$/im);
});

test('IPv6 validation, link-local detection, and prefix parsing', () => {
  assert.equal(isValidIpv6('2001:db8:10::1'), true);
  assert.equal(isValidIpv6('fe80::1'), true);
  assert.equal(isValidIpv6('::1'), true);
  assert.equal(isValidIpv6('2001:0db8:85a3:0000:0000:8a2e:0370:7334'), true);

  assert.equal(isValidIpv6('2001:db8::1::2'), false);
  assert.equal(isValidIpv6('2001:db8:::1'), false);
  assert.equal(isValidIpv6('2001:db8:gggg::1'), false);
  assert.equal(isValidIpv6('2001:db8::1/64'), false);
  assert.equal(isValidIpv6(''), false);

  assert.equal(isLinkLocalIpv6('fe80::1'), true);
  assert.equal(isLinkLocalIpv6('FEBF::10'), true);
  assert.equal(isLinkLocalIpv6('2001:db8::1'), false);

  assert.equal(isValidIpv6Prefix('/64'), 64);
  assert.equal(isValidIpv6Prefix('128'), 128);
  assert.equal(isValidIpv6Prefix('129'), null);

  const parsedInline = parseIpv6Input('2001:db8:20::1/48', '64');
  assert.equal(parsedInline.validAddress, true);
  assert.equal(parsedInline.address, '2001:db8:20::1');
  assert.equal(parsedInline.prefix, 48);
});

test('Generates authentic IPv6 & Dual-Stack commands across Cisco, MikroTik, and Huawei without final save', () => {
  const cfg = createDefaultConfig('cisco', 'router');
  cfg.interfaces = [
    {
      id: 'v6-dual',
      name: 'GigabitEthernet0/0',
      ipAddress: '10.10.0.1',
      subnetMask: '255.255.255.0',
      ipv6Address: '2001:db8:10::1',
      ipv6Prefix: '64',
      description: 'LAN Dual-Stack',
      enabled: true,
      mediaType: 'ethernet',
    },
    {
      id: 'v6-ll',
      name: 'GigabitEthernet0/1',
      ipAddress: '',
      subnetMask: '255.255.255.0',
      ipv6Address: 'fe80::1',
      ipv6Prefix: '64',
      description: 'WAN IPv6 Link-Local',
      enabled: true,
      mediaType: 'ethernet',
    },
  ];

  const cisco = generateCliScript(cfg);
  assert.match(cisco.plainText, /ipv6 unicast-routing/);
  assert.match(cisco.plainText, /ip address 10\.10\.0\.1 255\.255\.255\.0/);
  assert.match(cisco.plainText, /ipv6 address 2001:db8:10::1\/64/);
  assert.match(cisco.plainText, /ipv6 address fe80::1 link-local/);

  const mtCfg = adaptConfigForTarget(cfg, 'mikrotik', 'router');
  const mikrotik = generateCliScript(mtCfg);
  assert.match(mikrotik.plainText, /\/ip address add interface="ether1" address=10\.10\.0\.1\/24/);
  assert.match(mikrotik.plainText, /\/ipv6 address add interface="ether1" address=2001:db8:10::1\/64/);
  assert.match(
    mikrotik.plainText,
    /\/ipv6 address add interface="ether2" address=fe80::1\/64 advertise=no comment="WAN IPv6 Link-Local"/,
  );

  const hwCfg = adaptConfigForTarget(cfg, 'huawei', 'router');
  const huawei = generateCliScript(hwCfg);
  assert.match(huawei.plainText, /\nipv6\n/);
  assert.match(huawei.plainText, /ipv6 enable/);
  assert.match(huawei.plainText, /ipv6 address 2001:db8:10::1 64/);
  assert.match(huawei.plainText, /ipv6 address fe80::1 link-local/);
  assert.doesNotMatch(huawei.plainText, /^\s*save\s*$/im);
});

test('Switch default gateway uses ip default-gateway on Cisco IOS and default route on MikroTik/Huawei', () => {
  const cfg = createDefaultConfig('cisco', 'switch');
  cfg.modules.routing = true;
  cfg.defaultGateway = '10.10.0.254';

  const cisco = generateCliScript(cfg);
  assert.match(cisco.plainText, /ip default-gateway 10\.10\.0\.254/);
  assert.doesNotMatch(cisco.plainText, /ip route 0\.0\.0\.0/);

  const mikrotik = generateCliScript(adaptConfigForTarget(cfg, 'mikrotik', 'switch'));
  assert.match(mikrotik.plainText, /\/ip route add dst-address=0\.0\.0\.0\/0 gateway=10\.10\.0\.254/);

  const huawei = generateCliScript(adaptConfigForTarget(cfg, 'huawei', 'switch'));
  assert.match(huawei.plainText, /ip route-static 0\.0\.0\.0 0\.0\.0\.0 10\.10\.0\.254/);

  cfg.defaultGateway = '999.1.1.1';
  const invalid = generateCliScript(cfg);
  assert.doesNotMatch(invalid.plainText, /ip default-gateway 999/);
  assert.equal(invalid.warnings.some((w) => w.includes('Passerelle par défaut invalide')), true);
});

test('Switch supports optional IPv6 and Dual-Stack default gateways across vendors without final save', () => {
  const cfg = createDefaultConfig('cisco', 'switch');
  cfg.modules.routing = true;
  cfg.defaultGateway = '';
  cfg.defaultGatewayIpv6 = '2001:db8:10::254';

  const ciscoV6Only = generateCliScript(cfg);
  assert.doesNotMatch(ciscoV6Only.plainText, /ip default-gateway/);
  assert.match(ciscoV6Only.plainText, /ipv6 route ::\/0 2001:db8:10::254/);

  const mikrotikV6Only = generateCliScript(adaptConfigForTarget(cfg, 'mikrotik', 'switch'));
  assert.match(mikrotikV6Only.plainText, /\/ipv6 route add dst-address=::\/0 gateway=2001:db8:10::254/);

  const huaweiV6Only = generateCliScript(adaptConfigForTarget(cfg, 'huawei', 'switch'));
  assert.match(huaweiV6Only.plainText, /\nipv6\n/);
  assert.match(huaweiV6Only.plainText, /ipv6 route-static :: 0 2001:db8:10::254/);
  assert.doesNotMatch(huaweiV6Only.plainText, /^\s*save\s*$/im);

  cfg.defaultGateway = '10.10.0.254';
  const ciscoDual = generateCliScript(cfg);
  assert.match(ciscoDual.plainText, /ip default-gateway 10\.10\.0\.254/);
  assert.match(ciscoDual.plainText, /ipv6 route ::\/0 2001:db8:10::254/);

  cfg.defaultGatewayIpv6 = 'fe80::1';
  const ciscoLl = generateCliScript(cfg);
  assert.match(ciscoLl.plainText, /link-local/i);
  assert.match(ciscoLl.plainText, /ipv6 route ::\/0 fe80::1/);

  cfg.defaultGatewayIpv6 = '2001:db8::1/64';
  const invalidV6 = generateCliScript(cfg);
  assert.doesNotMatch(invalidV6.plainText, /ipv6 route ::\/0 2001:db8::1\/64/);
  assert.equal(invalidV6.warnings.some((w) => w.includes('Passerelle par défaut IPv6 invalide')), true);
});


