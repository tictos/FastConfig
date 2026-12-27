import { Moon, Network, RotateCcw, Router, Sun } from 'lucide-react';
import appIcon from '../assets/app-icon.png';
import type { DeviceType, VendorId } from '../types/network';
import { DEVICE_LABELS, VENDOR_SHORT_LABELS } from '../utils/defaults';

export type ThemeMode = 'light' | 'dark';

interface TopBarProps {
  vendor: VendorId;
  deviceType: DeviceType;
  theme: ThemeMode;
  onVendorChange: (vendor: VendorId) => void;
  onDeviceTypeChange: (deviceType: DeviceType) => void;
  onThemeToggle: () => void;
  onReset: () => void;
}

const VENDORS: VendorId[] = ['cisco', 'mikrotik', 'huawei'];
const DEVICES: DeviceType[] = ['router', 'switch'];

export function TopBar({
  vendor,
  deviceType,
  theme,
  onVendorChange,
  onDeviceTypeChange,
  onThemeToggle,
  onReset,
}: TopBarProps) {
  const isDark = theme === 'dark';
  const desktopPlatform =
    typeof window !== 'undefined' ? window.fastconfigDesktop?.platform : undefined;
  const isElectronWin = desktopPlatform === 'win32';
  const isElectronMac = desktopPlatform === 'darwin';

  return (
    <header
      className={`z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 lg:sticky lg:top-0 ${
        desktopPlatform ? 'electron-drag' : ''
      }`}
    >
      <div
        className={`mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-4 py-3 lg:flex-nowrap lg:px-6 ${
          isElectronWin ? 'pr-[148px] lg:pr-[152px]' : ''
        } ${isElectronMac ? 'pl-[84px] lg:pl-[88px]' : ''}`}
      >
        {/* Identité de l'application */}
        <div className="flex shrink-0 items-center gap-2.5 select-none">
          <img
            src={appIcon}
            alt="Icône FastConfig"
            width={32}
            height={32}
            draggable={false}
            className="h-8 w-8 rounded-lg object-cover shadow-xs"
          />
          <span className="text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100">
            FastConfig
          </span>
        </div>

        {/* Sélecteurs constructeur & type d'équipement */}
        <div className="electron-no-drag order-3 flex w-full flex-wrap items-center gap-2.5 lg:order-2 lg:w-auto lg:flex-nowrap">
          <div
            role="group"
            aria-label="Constructeur / OS réseau"
            className="flex flex-1 items-center rounded-lg bg-slate-100 p-1 dark:bg-slate-800 sm:flex-initial"
          >
            {VENDORS.map((id) => {
              const active = vendor === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onVendorChange(id)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400 sm:flex-initial ${
                    active
                      ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-950 dark:text-blue-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <span className="hidden xl:inline">
                    {id === 'mikrotik' ? 'MikroTik RouterOS v7' : VENDOR_SHORT_LABELS[id]}
                  </span>
                  <span className="xl:hidden">{VENDOR_SHORT_LABELS[id]}</span>
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Type d'équipement"
            className="flex items-center rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          >
            {DEVICES.map((type) => {
              const active = deviceType === type;
              const Icon = type === 'router' ? Router : Network;
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onDeviceTypeChange(type)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{DEVICE_LABELS[type]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions : Thème Clair/Sombre + Réinitialiser */}
        <div className="electron-no-drag order-2 flex shrink-0 items-center gap-2 lg:order-3">
          <button
            type="button"
            onClick={onThemeToggle}
            aria-pressed={isDark}
            aria-label={isDark ? 'Passer au thème clair' : 'Passer au thème sombre'}
            title={isDark ? 'Passer au thème clair' : 'Passer au thème sombre'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white dark:focus-visible:outline-blue-400"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Clair</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span className="hidden sm:inline">Sombre</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white dark:focus-visible:outline-blue-400"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Réinitialiser</span>
          </button>
        </div>
      </div>
    </header>
  );
}
