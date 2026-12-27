import { useId } from 'react';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  mono?: boolean;
  type?: 'text' | 'password';
  error?: string | null;
  hint?: string | null;
  autoComplete?: string;
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  mono = false,
  type = 'text',
  error,
  hint,
  autoComplete = 'off',
}: TextFieldProps) {
  const inputId = useId();
  const feedbackId = `${inputId}-feedback`;

  return (
    <div className="min-w-0">
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
      >
        {label}
      </label>
      <input
        id={inputId}
        type={type}
        value={value}
        autoComplete={autoComplete}
        spellCheck={false}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? feedbackId : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-lg border bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-blue-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900 dark:focus-visible:outline-blue-400 ${
          mono ? 'font-mono text-[13px] tabular-nums' : ''
        } ${
          error
            ? 'border-red-400 bg-red-50/40 focus-visible:outline-red-600 dark:border-red-500/70 dark:bg-red-950/30 dark:focus-visible:outline-red-400'
            : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
        }`}
      />
      {(error || hint) && (
        <p
          id={feedbackId}
          className={`mt-1 text-xs leading-snug ${
            error ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
