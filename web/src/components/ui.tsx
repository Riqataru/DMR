import { forwardRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Controller, type Control, type Path } from 'react-hook-form';

// Apple-style UI primitives shared by every page.

export function Field({ label, required, children, className = '' }: { label: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[12px] font-medium text-[#6e6e73]">
        {label}
        {required && <span className="ml-0.5 text-[#ff3b30]">*</span>}
      </span>
      {children}
    </label>
  );
}

export const inputCls =
  'w-full rounded-xl border border-[#d2d2d7] bg-white px-4 py-2.5 text-[15px] text-[#1d1d1f] shadow-[0_1px_2px_rgba(0,0,0,0.03)] outline-none transition-[border-color,box-shadow,background-color] duration-300 placeholder:text-[#aeaeb2] focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15 disabled:bg-[#f5f5f7] disabled:text-[#86868b] disabled:cursor-not-allowed disabled:shadow-none';

// forwardRef is required: react-hook-form's register() passes a ref that must
// reach the underlying DOM node, otherwise field values are never read.
export const TextInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function TextInput(props, ref) {
    const { className, ...rest } = props;
    return <input {...rest} ref={ref} className={`${inputCls} ${className ?? ''}`} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select(props, ref) {
    const { className, ...rest } = props;
    return <select {...rest} ref={ref} className={`${inputCls} ${className ?? ''}`} />;
  },
);

export const TextArea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextArea(props, ref) {
    const { className, ...rest } = props;
    return <textarea {...rest} ref={ref} className={`${inputCls} ${className ?? ''}`} />;
  },
);

/**
 * defaultValue-based field: fully resets state when the element remounts
 * (key change), avoiding stale React value-tracker state. Pair with a `key`
 * on the parent when hydrating from loaded data.
 */
export function UncontrolledInput({
  defaultValue = '',
  onValue,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { defaultValue?: string; onValue?: (v: string) => void }) {
  return (
    <input
      {...rest}
      defaultValue={defaultValue}
      onChange={(e) => {
        onValue?.(e.target.value);
        rest.onChange?.(e);
      }}
      className={`${inputCls} ${rest.className ?? ''}`}
    />
  );
}

export function UncontrolledTextArea({
  defaultValue = '',
  onValue,
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { defaultValue?: string; onValue?: (v: string) => void }) {
  return (
    <textarea
      {...rest}
      defaultValue={defaultValue}
      onChange={(e) => {
        onValue?.(e.target.value);
        rest.onChange?.(e);
      }}
      className={`${inputCls} ${rest.className ?? ''}`}
    />
  );
}

export function Check({ label, checked, onChange, disabled }: { label: string; checked?: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label
      className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[14px] font-medium transition-all duration-300 ${
        checked ? 'border-[#0071e3]/40 bg-[#0071e3]/5 text-[#0071e3]' : 'border-[#d2d2d7] bg-white text-[#1d1d1f] hover:border-[#0071e3]/50'
      } ${disabled ? 'opacity-60' : 'cursor-pointer hover:-translate-y-px active:translate-y-0'}`}
    >
      <input
        type="checkbox"
        checked={!!checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
        className="h-4 w-4 accent-[#0071e3]"
      />
      <span>{label}</span>
    </label>
  );
}

/** Checkbox bound to react-hook-form state. */
export function RHFCheck<T extends object>({ control, name, label }: { control: Control<T>; name: Path<T>; label: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => <Check label={label} checked={!!field.value} onChange={field.onChange} />}
    />
  );
}

export function SectionCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="apple-card p-6 sm:p-8">
      <div className="mb-5">
        <h3 className="text-[17px] font-semibold tracking-tight text-[#1d1d1f]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[13px] text-[#6e6e73]">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

/** Apple-style page header. `highlight` renders as gradient text. */
export function PageHero({
  eyebrow,
  title,
  highlight,
  subtitle,
  align = 'left',
  children,
}: {
  eyebrow?: string;
  title: string;
  highlight?: string;
  subtitle?: string;
  align?: 'left' | 'center';
  children?: ReactNode;
}) {
  const center = align === 'center';
  return (
    <div className={`${center ? 'text-center' : ''} pt-8 pb-2 sm:pt-12`}>
      {eyebrow && (
        <p className="hero-a text-[12px] font-semibold uppercase tracking-[0.18em] text-[#6e6e73]">{eyebrow}</p>
      )}
      <h1 className={`hero-b mt-2 text-4xl font-semibold tracking-tight text-[#1d1d1f] sm:text-5xl ${center ? 'mx-auto' : ''}`}>
        {title} {highlight && <span className="apple-gradient-text">{highlight}</span>}
      </h1>
      {subtitle && (
        <p className={`hero-c mt-3 max-w-2xl text-[17px] leading-relaxed text-[#6e6e73] ${center ? 'mx-auto' : ''}`}>{subtitle}</p>
      )}
      {children && <div className={`hero-d mt-6 flex flex-wrap gap-3 ${center ? 'justify-center' : ''}`}>{children}</div>}
    </div>
  );
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  const styles = {
    primary: 'bg-[#0071e3] text-white hover:bg-[#0077ed] shadow-[0_1px_2px_rgba(0,0,0,0.12)]',
    secondary: 'border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:border-[#0071e3]/60 hover:text-[#0071e3]',
    danger: 'bg-[#ff3b30] text-white hover:bg-[#e0342b]',
    ghost: 'text-[#0071e3] hover:underline',
  }[variant];
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-[14px] font-medium transition-all duration-200 ease-out hover:-translate-y-px active:translate-y-0 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 ${styles} ${className}`}
    />
  );
}

export function Badge({ tone = 'slate', children }: { tone?: 'green' | 'amber' | 'red' | 'blue' | 'slate'; children: ReactNode }) {
  const tones = {
    green: 'bg-[#e8f7ec] text-[#1b7e3b]',
    amber: 'bg-[#fff4e0] text-[#b25000]',
    red: 'bg-[#ffeceb] text-[#c62828]',
    blue: 'bg-[#e8f1fd] text-[#0071e3]',
    slate: 'bg-[#ececee] text-[#6e6e73]',
  }[tone];
  return <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold ${tones}`}>{children}</span>;
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm sm:p-10"
          onMouseDown={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            className={`w-full ${wide ? 'max-w-4xl' : 'max-w-xl'} rounded-3xl bg-white p-6 shadow-2xl sm:p-8`}
            onMouseDown={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 36, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: 'spring', bounce: 0.22, duration: 0.5 }}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="text-[22px] font-semibold tracking-tight text-[#1d1d1f]">{title}</h2>
              <button onClick={onClose} className="rounded-full bg-[#f5f5f7] px-2.5 py-1 text-[13px] text-[#6e6e73] transition-all duration-200 hover:rotate-90 hover:bg-[#e8e8ed]">
                ✕
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function statusTone(status: string): 'green' | 'amber' | 'red' | 'blue' | 'slate' {
  switch (status) {
    case 'ACTIVE':
    case 'COMPLETED':
      return 'green';
    case 'IN_REPAIR':
    case 'IN_PROGRESS':
    case 'PENDING':
      return 'amber';
    case 'REPLACED':
    case 'RETIRED':
    case 'REJECTED':
    case 'DISPOSED':
    case 'LOST':
      return 'red';
    case 'IN_STOCK':
      return 'slate';
    default:
      return 'blue';
  }
}
