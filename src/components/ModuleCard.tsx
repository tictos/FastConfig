import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

interface ModuleCardProps {
  id: string;
  index: number;
  title: string;
  description: string;
  metaSummary?: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  children: ReactNode;
}

export function ModuleCard({
  id,
  index,
  title,
  description,
  metaSummary,
  checked,
  onToggle,
  children,
}: ModuleCardProps) {
  const checkboxId = `module-toggle-${id}`;
  const contentId = `module-content-${id}`;

  return (
    <section
      aria-labelledby={`module-title-${id}`}
      className={`rounded-xl border transition-colors duration-150 ${
        checked
          ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          : 'border-slate-200/80 bg-white/70 hover:border-slate-300 dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-slate-700'
      }`}
    >
      <div className="flex items-center justify-between gap-4 px-5 py-4">
        <label
          htmlFor={checkboxId}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 select-none"
        >
          <span className="relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
            <input
              id={checkboxId}
              type="checkbox"
              checked={checked}
              aria-expanded={checked}
              aria-controls={contentId}
              onChange={(e) => onToggle(e.target.checked)}
              className="peer sr-only"
            />
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-700 dark:peer-focus-visible:outline-blue-400 ${
                checked
                  ? 'border-blue-700 bg-blue-700 text-white dark:border-blue-600 dark:bg-blue-600'
                  : 'border-slate-300 bg-white text-transparent hover:border-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-slate-500'
              }`}
            >
              <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
            </span>
          </span>

          <span className="min-w-0">
            <span
              id={`module-title-${id}`}
              className={`block text-[15px] font-semibold leading-snug ${
                checked
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <span className="mr-1.5 font-mono text-xs font-medium text-slate-400 tabular-nums dark:text-slate-500">
                {index}.
              </span>
              {title}
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {description}
            </span>
          </span>
        </label>

        {metaSummary && (
          <span className="hidden shrink-0 text-xs font-medium text-slate-400 tabular-nums dark:text-slate-500 sm:inline">
            {metaSummary}
          </span>
        )}
      </div>

      {checked && (
        <div
          id={contentId}
          className="border-t border-slate-100 px-5 pt-4 pb-5 dark:border-slate-800"
        >
          {children}
        </div>
      )}
    </section>
  );
}
