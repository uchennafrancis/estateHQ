import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useSignedIn } from '../api/hooks';
import { Logo } from '../components/Shell';
import { ErrorNote, Form, Input } from '../components/ui';

export function SetPassword() {
  // The token sits after the #, so browsers never send it to a server or a log.
  const [token] = useState(() => window.location.hash.slice(1));
  const enter = useSignedIn();
  const navigate = useNavigate();
  useEffect(() => window.history.replaceState(null, '', '/set-password'), []);
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 p-4">
      <Logo />
      <div className="rounded-card bg-white p-6 shadow-card">
        <h1 className="mb-5 text-2xl font-extrabold tracking-tight">Choose your password</h1>
        {token ? (
          <Form
            submit="Save and sign in"
            action={async (fields) => {
              if (fields.password !== fields.repeat) throw new Error('The two passwords do not match.');
              await api('/auth/set-password', 'POST', { token, password: fields.password });
              await enter();
              await navigate('/');
            }}
          >
            <Input label="New password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} hint="At least 10 characters." />
            <Input label="Repeat it" name="repeat" type="password" autoComplete="new-password" required />
          </Form>
        ) : (
          <ErrorNote message="This link is incomplete. Open it again from the message you received." />
        )}
        <Link to="/" className="mt-4 inline-block text-sm font-semibold text-brand-deep hover:underline">
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
