import { useState, type ComponentProps } from 'react';
import { Eye, EyeOff, type LucideIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

/** An input with an icon at its start. Left to right in every language: what goes in it (a username, a password) is mostly Latin. */
export function IconInput({ icon: Icon, className, children, ...props }: ComponentProps<'input'> & { icon: LucideIcon }) {
  return (
    <div dir="ltr" className="relative">
      <Icon className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" aria-hidden />
      <Input className={cn('h-11 ps-10 text-sm', className)} {...props} />
      {children}
    </div>
  );
}

/** A password with an eye button that shows what was typed. */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<typeof IconInput>, 'type' | 'children'>) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const label = t(shown ? 'auth.hidePassword' : 'auth.showPassword');
  const EyeIcon = shown ? EyeOff : Eye;
  return (
    // Edge draws an eye of its own in password inputs: one is enough.
    <IconInput {...props} type={shown ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={cn('pe-11 [&::-ms-reveal]:hidden', className)}>
      <button
        type="button"
        title={label}
        className="absolute inset-y-0 end-0 flex w-11 cursor-pointer items-center justify-center rounded-control text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        onMouseDown={(event) => event.preventDefault()} // the focus stays where it was, in the input
        onClick={() => setShown(!shown)}
      >
        <EyeIcon className="size-4" aria-hidden />
        {/* Text, not `aria-label`: «find by label: Password» must keep finding only the input. */}
        <span className="sr-only">{label}</span>
      </button>
    </IconInput>
  );
}
