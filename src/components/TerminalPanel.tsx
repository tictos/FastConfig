import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Terminal } from 'lucide-react';
import type { CliLine, DeviceType, GeneratedScript, VendorId } from '../types/network';
import { DEVICE_LABELS, VENDOR_LABELS } from '../utils/defaults';

interface TerminalPanelProps {
  vendor: VendorId;
  deviceType: DeviceType;
  script: GeneratedScript;
}

function renderCliLine(line: CliLine) {
  switch (line.kind) {
    case 'comment':
      return <span className="text-slate-400">{line.text}</span>;
    case 'section':
      return <span className="font-medium text-sky-400">{line.text}</span>;
    case 'context':
      return <span className="font-semibold text-blue-300">{line.text}</span>;
    case 'blank':
      return <span>{'\u00A0'}</span>;
    case 'command':
      return <span className="text-slate-100">{line.text}</span>;
  }
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function TerminalPanel({ vendor, deviceType, script }: TerminalPanelProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [script.plainText]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (!script.plainText) return;
    const ok = await copyTextSafe(script.plainText);
    if (ok) {
      setCopied(true);
    }
  };

  const hasCommands = script.lines.length > 0;

  return (
    <aside
      aria-label="Terminal CLI en direct"
      className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0B1120] text-slate-100 shadow-sm dark:border-slate-700/80 lg:h-[calc(100vh-100px)] lg:max-h-[820px]"
    >
      {/* En-tête du terminal */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0F172A] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-300">
          <Terminal className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate font-semibold text-slate-100">
            {VENDOR_LABELS[vendor]}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="shrink-0 text-slate-400">{DEVICE_LABELS[deviceType]}</span>
        </div>

        {/* Badge d'avertissement requis : Sans sauvegarde finale */}
        <div
          role="note"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-950/60 px-2.5 py-1 text-[11px] font-semibold text-amber-300 whitespace-nowrap"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Sans sauvegarde finale</span>
        </div>
      </div>

      {/* Avertissements de validation légère */}
      {script.warnings.length > 0 && (
        <div
          role="alert"
          className="border-b border-amber-500/20 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200"
        >
          <p className="font-semibold">
            {script.warnings.length === 1
              ? '1 point à vérifier :'
              : `${script.warnings.length} points à vérifier :`}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-200/90">
            {script.warnings.slice(0, 3).map((warn, idx) => (
              <li key={idx}>{warn}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Sortie CLI en direct */}
      <div className="terminal-scroll min-h-[280px] flex-1 overflow-auto p-4 font-mono text-[12px] leading-[1.6] tracking-[0.01em]">
        {hasCommands ? (
          <pre data-testid="cli-output" className="m-0 font-mono">
            <code>
              {script.lines.map((line, index) => (
                <div key={index} className="flex min-w-max">
                  <span
                    aria-hidden="true"
                    className="mr-3.5 w-6 shrink-0 select-none text-right text-slate-600 tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <span className="whitespace-pre pr-4">
                    {renderCliLine(line)}
                  </span>
                </div>
              ))}
            </code>
          </pre>
        ) : (
          <div
            data-testid="cli-empty"
            className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center"
          >
            <Terminal className="mb-3 h-7 w-7 text-slate-600" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-300">
              Aucun bloc actif
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
              Cochez au moins une section à gauche pour générer instantanément les commandes CLI.
            </p>
          </div>
        )}
      </div>

      {/* Pied de terminal avec bouton Copier principal */}
      <div className="border-t border-slate-800 bg-[#0F172A] px-4 py-3.5">
        <div className="mb-2.5 flex items-center justify-between text-xs text-slate-400">
          <span className="tabular-nums">
            {script.commandCount}{' '}
            {script.commandCount > 1 ? 'lignes de commande' : 'ligne de commande'}
          </span>
          <span>Coller, tester, puis sauvegarder manuellement</span>
        </div>

        <button
          type="button"
          disabled={!hasCommands}
          onClick={handleCopy}
          aria-live="polite"
          className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 ${
            copied
              ? 'bg-emerald-600 text-white hover:bg-emerald-600'
              : 'bg-blue-600 text-white hover:bg-blue-500'
          }`}
        >
          {copied ? (
            <>
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Commandes copiées !</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copier les commandes</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
