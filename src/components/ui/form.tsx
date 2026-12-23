import { useId, type ComponentProps, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

const control = 'w-full rounded-md border bg-card px-3 text-foreground placeholder:text-muted-foreground/80 aria-invalid:border-red disabled:opacity-60'

export const Input = ({ className, ...props }: ComponentProps<'input'>) => <input className={cn(control, 'min-h-11 file:mr-3 file:border-0 file:bg-transparent file:font-semibold', className)} {...props} />
export const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => <textarea rows={4} className={cn(control, 'py-2.5 leading-relaxed', className)} {...props} />
export const Select = ({ className, children, ...props }: ComponentProps<'select'>) => (
  <span className={cn('relative block', className)}>
    <select className={cn(control, 'min-h-11 appearance-none pr-9')} {...props}>{children}</select>
    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
  </span>
)

type FieldProps = { label: ReactNode; hint?: ReactNode; error?: string; required?: boolean; className?: string; children: (props: { id: string; 'aria-invalid': boolean | undefined; 'aria-describedby': string | undefined }) => ReactNode }

/** Label, control, hint and error wired together for screen readers. */
export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId()
  const note = error || hint
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <label htmlFor={id} className="font-medium">{label}{required && <span className="text-red" aria-hidden> *</span>}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={cn('text-[0.95rem] leading-snug', error ? 'font-medium text-red' : 'text-muted-foreground')}>{note}</p>}
    </div>
  )
}
