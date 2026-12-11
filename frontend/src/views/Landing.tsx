import { Building2, KeyRound, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import { useSignedIn } from '../api/hooks';
import type { Role } from '../api/types';
import { Logo } from '../components/Shell';
import { Button, CopyButton, Form, Input } from '../components/ui';

type Tab = 'signin' | 'register' | 'forgot';

const ROLES: { id: Role; label: string; note: string; icon: LucideIcon }[] = [
  { id: 'tenant_lease', label: 'Tenant', note: 'I rent a unit', icon: UserRound },
  { id: 'owner', label: '100-year owner', note: 'I hold a long lease', icon: KeyRound },
  { id: 'officer', label: 'Tenancy officer', note: 'I look after buildings', icon: Building2 },
  { id: 'manager', label: 'Property manager', note: 'I run the portfolio', icon: ShieldCheck }
];

const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD as string | undefined;
const DEMO = [
  { label: 'Manager', email: 'admin@estatehq.com' },
  { label: 'Officer', email: 'a.bello@estatehq.com' },
  { label: 'Owner', email: 's.okafor@estatehq.com' },
  { label: 'Tenant', email: 'k.murphy@estatehq.com' }
];

const signIn = (email: string | undefined, password: string | undefined) =>
  api('/auth/login', 'POST', { email, password });

function DemoAccounts() {
  const enter = useSignedIn();
  const [error, setError] = useState('');
  if (!DEMO_PASSWORD) return null;
  return (
    <div className="mt-6 border-t border-line pt-5">
      <p className="mb-2.5 text-[13px] font-semibold text-body">Local demo: open as</p>
      <div className="flex flex-wrap gap-2">
        {DEMO.map((account) => (
          <Button
            key={account.email}
            small
            onClick={() =>
              void signIn(account.email, DEMO_PASSWORD)
                .then(enter)
                .catch((problem: Error) => setError(problem.message))
            }
          >
            {account.label}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

function SignIn({ onForgot }: { onForgot: () => void }) {
  const enter = useSignedIn();
  return (
    <>
      <Form
        submit="Sign in"
        action={async (fields) => {
          await signIn(fields.email, fields.password);
          await enter();
        }}
      >
        <Input label="Email" name="email" type="email" autoComplete="username" required />
        <Input label="Password" name="password" type="password" autoComplete="current-password" required />
      </Form>
      <button type="button" onClick={onForgot} className="mt-3 min-h-11 text-sm font-semibold text-brand-deep hover:underline">
        Forgot your password?
      </button>
      <DemoAccounts />
    </>
  );
}

function Register() {
  const enter = useSignedIn();
  const [isPendingApproval, setIsPendingApproval] = useState(false);
  if (isPendingApproval) {
    return (
      <div role="status" className="rounded-2xl bg-brand-wash p-5 text-sm text-brand-deep">
        <b className="mb-1 block text-base">Account created</b>
        Staff accounts can see tenants’ records, so a Property Manager has to approve yours first. You will then
        get a link to choose a new password and sign in.
      </div>
    );
  }
  return (
    <Form
      submit="Create account"
      action={async (fields) => {
        const created = await api<{ pending_approval: boolean }>('/auth/register', 'POST', {
          full_name: fields.full_name,
          email: fields.email,
          password: fields.password,
          phone: fields.phone || null,
          role: fields.role
        });
        if (created.pending_approval) setIsPendingApproval(true);
        else await enter();
      }}
    >
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold text-body">I am a</legend>
        <div className="grid grid-cols-2 gap-2">
          {ROLES.map((role, index) => (
            <label key={role.id} className="cursor-pointer rounded-2xl p-3 ring-1 ring-line ring-inset hover:bg-well has-checked:bg-brand-wash has-checked:ring-2 has-checked:ring-brand has-focus-visible:outline-2 has-focus-visible:outline-brand">
              <input type="radio" name="role" value={role.id} defaultChecked={index === 0} className="sr-only" />
              <role.icon size={18} className="mb-1.5 text-brand" aria-hidden />
              <span className="block text-sm font-bold">{role.label}</span>
              <span className="block text-xs text-body">{role.note}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Input label="Full name" name="full_name" autoComplete="name" required minLength={2} maxLength={150} />
      <Input label="Email" name="email" type="email" autoComplete="username" required maxLength={180} />
      <Input label="Phone (optional)" name="phone" type="tel" autoComplete="tel" maxLength={40} />
      <Input label="Password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} hint="At least 10 characters." />
    </Form>
  );
}

function Forgot({ onBack }: { onBack: () => void }) {
  const [isSent, setIsSent] = useState(false);
  return (
    <div className="space-y-4">
      {isSent ? (
        <p role="status" className="rounded-2xl bg-brand-wash p-5 text-sm text-brand-deep">
          If that address has an account, a reset link is on its way. If nothing arrives, ask your Property Manager for a
          link.
        </p>
      ) : (
        <Form
          submit="Send reset link"
          action={async (fields) => {
            await api('/auth/forgot', 'POST', { email: fields.email });
            setIsSent(true);
          }}
        >
          <Input label="Email" name="email" type="email" autoComplete="username" required />
        </Form>
      )}
      <Button variant="quiet" onClick={onBack}>
        Back to sign in
      </Button>
    </div>
  );
}

/** Explains the product's one unusual idea, two tenancies on one unit, by showing it. */
function Showcase() {
  return (
    <div className="hidden gap-4 sm:grid sm:grid-cols-[1.15fr_1fr]">
      <div className="rounded-card bg-brand p-6 text-white shadow-card">
        <p className="text-2xl leading-tight font-bold">Know before a lease runs out</p>
        <p className="mt-2 text-sm text-white/85">Alerts at 90, 60 and 30 days, then on the day itself.</p>
      </div>
      <div className="rounded-card bg-officer-deep p-6 text-white shadow-card">
        <p className="text-2xl leading-tight font-bold">Receipts that add up</p>
        <p className="mt-2 text-sm text-white/90">A numbered PDF for every payment.</p>
      </div>
      <div className="rounded-card bg-white p-6 shadow-card sm:col-span-2">
        <p className="mb-4 font-bold">One unit, two leases, nothing lost</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-owner-wash p-4 text-owner-deep">
            <KeyRound size={18} aria-hidden />
            <p className="mt-2 text-sm font-bold">The 100-year owner</p>
            <p className="text-[13px]">stays on record for the full term</p>
          </div>
          <div className="rounded-2xl bg-officer-wash p-4 text-officer-deep">
            <UserRound size={18} aria-hidden />
            <p className="mt-2 text-sm font-bold">The sublet tenant</p>
            <p className="text-[13px]">has their own rent, dates and receipts</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Landing() {
  const [tab, setTab] = useState<Tab>('signin');
  const origin = window.location.origin;
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-white px-5 py-3 shadow-card">
        <Logo />
        <div className="flex items-center gap-3 text-[13px] text-body">
          <span className="hidden sm:inline">{window.location.host}</span>
          <CopyButton text={origin} label="Copy site link" />
        </div>
      </header>
      <main className="grid flex-1 items-center gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
        <div className="space-y-8">
          <div>
            <h1 className="max-w-[16ch] text-[clamp(2rem,1.2rem+3.4vw,3.9rem)] leading-[1.04] font-extrabold tracking-[-0.035em]">
              Every unit, lease and receipt in one place.
            </h1>
            <p className="mt-4 max-w-[52ch] text-body sm:text-lg">
              For the managers, officers, owners and tenants of our buildings in Lagos, Abuja, Rivers, Oyo and Enugu.
            </p>
          </div>
          <Showcase />
        </div>
        <section aria-label="Account" className="rounded-card bg-white p-5 shadow-card sm:p-7">
          {tab !== 'forgot' && (
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-well p-1">
              {(['signin', 'register'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                  className="min-h-11 rounded-full text-sm font-semibold text-body aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-sm"
                >
                  {id === 'signin' ? 'Sign in' : 'Create account'}
                </button>
              ))}
            </div>
          )}
          {tab === 'signin' && <SignIn onForgot={() => setTab('forgot')} />}
          {tab === 'register' && <Register />}
          {tab === 'forgot' && <Forgot onBack={() => setTab('signin')} />}
        </section>
      </main>
    </div>
  );
}
