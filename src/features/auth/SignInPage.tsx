// Sign in (D-174). A mock: the demo accounts share one password, and the errors are the real ones a person meets:
// an unknown email, a password that doesn't match (with tries left) and a locked account.
import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Alert, Button, Select, TextInput, toast } from '../../components/ui';
import { Logo } from '../../components/shell/Logo';
import { homeByRole, staff } from '../../domain/people';
import { DEMO_PASSWORD, emailOf, MAX_ATTEMPTS, personByEmail, useSession } from '../../store/session';
import { useDemo } from '../../store/demo';
import { flowTasks, roleName, roleOrder } from '../flow/flow';
import s from './SignIn.module.css';

const accounts = roleOrder.flatMap((r) =>
  staff.filter((p) => p.role === r).map((p) => ({ value: emailOf(p), label: `${p.name} · ${p.roleLabel}`, group: roleName[r] })),
);

export function SignInPage() {
  const { signedIn, signIn, attempts } = useSession();
  const db = useDemo((st) => st.db);
  const reset = useDemo((st) => st.reset);
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [locked, setLocked] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  if (signedIn && !done.current) return <Navigate to="/" replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setLocked('');
    const r = signIn(email, password);
    if (r.ok) {
      done.current = true;
      setErrors({});
      // Straight to this person's step in the flow, if it's their turn; otherwise their home.
      const task = flowTasks(db).find((t) => t.personId === r.person.id && t.next);
      navigate(task?.path ?? homeByRole[r.person.role], { replace: true });
      toast({ status: 'success', message: `Signed in as ${r.person.name}.` });
      return;
    }
    if (r.field === 'form') {
      setErrors({});
      setLocked(personByEmail(email)?.name ?? 'This account');
      return;
    }
    setErrors({ [r.field]: r.message });
    (r.field === 'email' ? emailRef : passwordRef).current?.focus();
  };

  const tries = (() => {
    const p = personByEmail(email);
    return p ? (attempts[p.id] ?? 0) : 0;
  })();

  return (
    <main id="main" className={s.page}>
      <div className={s.column}>
        <div className={s.brand}>
          <Logo />
        </div>
        <form className={s.card} onSubmit={submit} noValidate aria-labelledby="sign-in-title">
          <div>
            <h1 id="sign-in-title" className="t-title-large">
              Sign in
            </h1>
            <p className={`t-body-medium ${s.muted}`}>Use your work email to report and follow incidents.</p>
          </div>
          {locked && (
            <Alert status="error" title="This account is locked">
              {MAX_ATTEMPTS} passwords in a row didn’t match, so we locked the account to keep it safe. Ask your administrator to unlock it, or sign in with another account.
            </Alert>
          )}
          <TextInput
            ref={emailRef}
            label="Work email"
            type="email"
            autoComplete="username"
            required
            value={email}
            error={errors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              setErrors((x) => ({ ...x, email: undefined }));
            }}
          />
          <TextInput
            ref={passwordRef}
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            error={errors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors((x) => ({ ...x, password: undefined }));
            }}
          />
          <Button type="submit" className={s.submit}>
            Sign in
          </Button>
        </form>

        <section className={s.demo} aria-labelledby="demo-accounts">
          <p id="demo-accounts" className={s.tag}>
            Prototype testing
          </p>
          <Select
            label="Demo account"
            hint={`Fills the email and the shared demo password (${DEMO_PASSWORD}). Type another password to see the errors.`}
            placeholder="Choose an account"
            options={accounts}
            value={accounts.some((a) => a.value === email) ? email : ''}
            onChange={(v) => {
              setEmail(v);
              setPassword(DEMO_PASSWORD);
              setErrors({});
              setLocked('');
            }}
          />
          {(locked || tries > 0) && (
            <Button
              variant="tertiary"
              size="sm"
              icon="Refresh"
              onClick={() => {
                reset();
                setEmail('');
                setPassword('');
                setLocked('');
                setErrors({});
                toast({ status: 'info', message: 'Demo reset. Locked accounts are unlocked and the flow starts again.' });
              }}
            >
              Reset demo
            </Button>
          )}
        </section>
      </div>
    </main>
  );
}
