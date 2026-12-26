import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CircleAlert, KeyRound, LoaderCircle, LockKeyhole, User } from 'lucide-react';
import { LocaleSwitch, ThemeSwitch } from '@/app/preferences';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { IconInput, PasswordInput } from '@/components/ui/password-input';
import { useLocale } from '@/i18n';
import { ApiError, api } from '@/lib/api';
import { runtimeConfig } from '@/lib/config';
import { useSession } from '@/lib/queries';
import { safeNext, setCsrfToken, setViewingAs } from '@/lib/session';

function brandName(locale: string): string {
  const name = runtimeConfig.branding.name;
  if (name === undefined) return runtimeConfig.title;
  if (typeof name === 'string') return name;
  return name[locale] ?? name[runtimeConfig.locale] ?? Object.values(name)[0] ?? runtimeConfig.title;
}

/** Sign-in (spec §7): username and password, then back to where the user was going (`?next=`). */
export function LoginPage() {
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'), runtimeConfig.basePath);
  const session = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  // After a right password for an account with two-factor sign-in: the code (or a recovery code).
  const [step, setStep] = useState<'password' | 'otp'>('password');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (session.isSuccess) return <Navigate to={next} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError(t('auth.required'));
      return;
    }
    if (step === 'otp' && !otp.trim()) {
      setError(t('auth.otpRequired'));
      return;
    }
    setPending(true);
    setError(null);
    try {
      const signedIn = await api.login(username.trim(), password, step === 'otp' ? otp.trim() : undefined);
      setCsrfToken(signedIn.csrfToken);
      setViewingAs(undefined);
      // Nothing cached from before the sign-in (another user, or nobody) is shown to this user.
      queryClient.clear();
      queryClient.setQueryData(['session'], signedIn);
      navigate(next, { replace: true });
    } catch (failure) {
      if (failure instanceof ApiError && failure.body.code === 'TWO_FACTOR_REQUIRED') {
        // The first answer only asks for the code; later ones say it was wrong.
        setError(step === 'otp' ? t('auth.wrongCode') : null);
        setStep('otp');
        setOtp('');
        return;
      }
      setStep('password');
      setOtp('');
      setPassword('');
      // The adapter's reasons are in the server's language; the page says them in the reader's own (a 404, no sign-in at all, keeps the adapter's words).
      setError(
        !(failure instanceof ApiError) ? t('auth.failed')
        : failure.status === 401 ? t('auth.wrong')
        : failure.status === 429 ? t('auth.tooMany')
        : failure.status === 404 ? failure.message
        : t('auth.failed'),
      );
    } finally {
      setPending(false);
    }
  }

  const logo = runtimeConfig.branding.logo;
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-background">
      {/* A soft light in the admin's accent colour, behind the card. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(40rem_28rem_at_50%_42%,color-mix(in_oklab,var(--primary)_16%,transparent),transparent)]"
      />
      <div className="flex justify-end gap-2 p-4">
        <LocaleSwitch />
        <ThemeSwitch />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pt-4 pb-20">
        <form onSubmit={submit} noValidate className="flex w-full max-w-[26rem] flex-col gap-5 rounded-2xl border bg-card p-6 shadow-xl shadow-black/5 sm:p-9 dark:shadow-black/40" aria-labelledby="login-title">
          <div className="mb-1 flex flex-col items-center text-center">
            <span className="mb-4 flex size-16 items-center justify-center rounded-2xl border bg-background shadow-sm">
              <img src={logo ?? 'favicon.svg'} alt="" className="size-10 rounded-md object-contain" />
            </span>
            <h1 id="login-title" className="text-2xl font-bold">
              {t(step === 'otp' ? 'auth.otpTitle' : 'auth.title')}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{brandName(locale)}</p>
          </div>
          {error && (
            <div className="flex items-start gap-2 rounded-control border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p role="alert">{error}</p>
            </div>
          )}
          {step === 'otp' ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-otp">{t('auth.otp')}</Label>
              <IconInput
                icon={KeyRound}
                id="login-otp"
                autoComplete="one-time-code"
                inputMode="text"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                maxLength={40}
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                aria-describedby="login-otp-help"
              />
              <p id="login-otp-help" className="text-sm text-muted-foreground">
                {t('auth.otpHelp')}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="login-username">{t('auth.username')}</Label>
                <IconInput icon={User} id="login-username" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus value={username} onChange={(event) => setUsername(event.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="login-password">{t('auth.password')}</Label>
                <PasswordInput icon={LockKeyhole} id="login-password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </div>
            </>
          )}
          <Button type="submit" disabled={pending} className="mt-1 h-11 text-sm">
            {pending && <LoaderCircle className="motion-safe:animate-spin" aria-hidden />}
            {t(pending ? 'auth.signingIn' : step === 'otp' ? 'auth.verify' : 'auth.signIn')}
          </Button>
          {step === 'otp' && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setStep('password');
                setOtp('');
                setPassword('');
                setError(null);
              }}
            >
              {t('auth.startOver')}
            </Button>
          )}
        </form>
      </div>
    </main>
  );
}
