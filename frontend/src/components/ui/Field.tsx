import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const control =
  "block w-full rounded-lg border bg-white px-3 text-sm text-charcoal-900 shadow-xs placeholder:text-charcoal-300 focus:outline-none focus:ring-2 focus:ring-wine-200 disabled:bg-charcoal-50 disabled:text-charcoal-400";

function borderFor(error?: string) {
  return error ? "border-danger-600 focus:border-danger-600" : "border-charcoal-200 focus:border-wine-400";
}

interface Common {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
}

function Wrapper({ id, label, error, hint, required, className = "", children }: Common & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-charcoal-700">
        {label}
        {required && (
          <span className="ml-0.5 text-wine-600" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} className="mt-1 text-xs text-danger-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-msg`} className="mt-1 text-xs text-charcoal-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  error,
  hint,
  required,
  className,
  id: idProp,
  ...input
}: Common & Omit<InputHTMLAttributes<HTMLInputElement>, "className">) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Wrapper id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <input
        id={id}
        required={required}
        aria-invalid={!!error || undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={`${control} h-10 ${borderFor(error)}`}
        {...input}
      />
    </Wrapper>
  );
}

/** Password input with a show/hide toggle (UX-01). The toggle's name avoids "password" so the field stays unique. */
export function PasswordField({
  label,
  error,
  hint,
  required,
  className,
  id: idProp,
  ...input
}: Common & Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type">) {
  const auto = useId();
  const id = idProp ?? auto;
  const [visible, setVisible] = useState(false);
  return (
    <Wrapper id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required={required}
          aria-invalid={!!error || undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          autoCapitalize="none"
          spellCheck={false}
          className={`${control} h-10 pr-16 ${borderFor(error)}`}
          {...input}
        />
        <button
          type="button"
          aria-controls={id}
          aria-label={visible ? "Hide characters" : "Show characters"}
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 rounded-r-lg px-3 text-xs font-medium text-wine-700 hover:text-wine-900"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </Wrapper>
  );
}

export function SelectField({
  label,
  error,
  hint,
  required,
  className,
  children,
  id: idProp,
  ...select
}: Common & Omit<SelectHTMLAttributes<HTMLSelectElement>, "className">) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Wrapper id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <select
        id={id}
        required={required}
        aria-invalid={!!error || undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={`${control} h-10 pr-8 ${borderFor(error)}`}
        {...select}
      >
        {children}
      </select>
    </Wrapper>
  );
}

export function TextAreaField({
  label,
  error,
  hint,
  required,
  className,
  id: idProp,
  ...area
}: Common & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className">) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Wrapper id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <textarea
        id={id}
        required={required}
        rows={3}
        aria-invalid={!!error || undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={`${control} py-2 ${borderFor(error)}`}
        {...area}
      />
    </Wrapper>
  );
}

export function CheckboxField({
  label,
  description,
  className = "",
  ...input
}: { label: ReactNode; description?: ReactNode; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  const id = useId();
  return (
    <div className={`flex items-start gap-3 ${className}`}>
      <input id={id} type="checkbox" className="mt-0.5 h-4 w-4 rounded border-charcoal-300 accent-wine-700" {...input} />
      <label htmlFor={id} className="text-sm text-charcoal-700">
        <span className="font-medium">{label}</span>
        {description && <span className="block text-xs text-charcoal-400">{description}</span>}
      </label>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-charcoal-200 bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-8 rounded-full px-3 text-sm font-medium transition-colors ${
            value === o.value ? "bg-brand text-white" : "text-charcoal-600 hover:bg-champagne-50"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
