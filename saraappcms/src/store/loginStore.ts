import { create } from 'zustand';

/**
 * A login ends after 60 minutes. Then a small window (SignInAgain) asks for the password, and the request that was
 * refused is sent once more, so nothing that was typed is lost.
 */
export const useLoginStore = create<{ open: boolean }>(() => ({ open: false }));

let waiting: ((token: string | null) => void)[] = [];

/** The new token, or null when the person cancels. Several requests at once share one window. */
export const askLogin = () =>
  new Promise<string | null>((settle) => {
    waiting.push(settle);
    useLoginStore.setState({ open: true });
  });

export function answerLogin(token: string | null): void {
  const settled = waiting;
  waiting = [];
  useLoginStore.setState({ open: false });
  settled.forEach((settle) => settle(token));
}

/** Sends a request; when the login has ended, asks for it and sends the request once more. `latest` is the token of now. */
export async function withLogin(token: string, send: (token: string) => Promise<Response>, latest: () => string): Promise<Response> {
  const first = await send(token);
  if (first.status !== 401) return first;
  // The page may still hold the token from before the last login
  const newer = latest();
  const second = newer && newer !== token ? await send(newer) : first;
  if (second.status !== 401) return second;
  const signedIn = await askLogin();
  return signedIn ? send(signedIn) : second;
}
