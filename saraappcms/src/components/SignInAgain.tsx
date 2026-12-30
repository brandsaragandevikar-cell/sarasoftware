import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { answerLogin, useLoginStore } from '../store/loginStore';
import { API_BASE } from '../utils/api';
import { errorText } from '../utils/notify';
import { Dialog, DialogButtons } from './Dialog';
import { PasswordInput } from './PasswordInput';

/** Asks the signed-in person for the password when the login has ended (loginStore). Stands once in App. */
export function SignInAgain() {
  const open = useLoginStore((s) => s.open);
  const { pathname } = useLocation();
  // Leaving the page, or signing out, is the same as Cancel
  useEffect(() => () => answerLogin(null), [pathname]);
  return open ? <PasswordForm /> : null;
}

function PasswordForm() {
  const { user, setAuth } = useAuthStore();
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const boxId = useId();

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return setProblem('Please enter your password');
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user?.email || user?.mobile, password }),
      });
      const json = await res.json().catch(() => ({}));
      const login = json.data ?? json;
      if (!res.ok || !login.access_token) throw new Error(res.status === 401 ? 'The password is not right' : json.message);
      setAuth(login.access_token, login.user ?? user);
      answerLogin(login.access_token);
    } catch (err) {
      setProblem(errorText(err, 'Sign in failed'));
      setBusy(false);
    }
  };

  return (
    <Dialog title="Please sign in again" busy={busy} onCancel={() => answerLogin(null)}>
      <form noValidate onSubmit={signIn}>
        <p className="mt-2 text-ink-300">
          A login ends after 60 minutes. Enter the password of <strong className="text-heading">{user?.name || user?.email}</strong> to go on. What you wrote is still here.
        </p>
        <div className="mt-4">
          <label htmlFor={boxId} className="mb-1 block text-ink-400">Password</label>
          <PasswordInput
            id={boxId}
            autoComplete="current-password"
            data-autofocus
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setProblem(null);
            }}
            aria-invalid={problem !== null}
            aria-describedby={problem ? `${boxId}-problem` : undefined}
            className="w-full rounded-lg border border-fg/10 bg-canvas px-3 py-2 text-heading outline-none focus:border-info-500 focus:ring-1 focus:ring-info-500"
          />
          {problem && <p id={`${boxId}-problem`} role="alert" className="mt-1 text-danger-400">{problem}</p>}
        </div>
        <DialogButtons yes={busy ? 'Signing in…' : 'Sign in'} busy={busy} onCancel={() => answerLogin(null)} />
      </form>
    </Dialog>
  );
}
