// Who is signed in. The prototype has a mock sign-in (D-174): every demo account uses one shared demo password,
// and three attempts that don't match lock the account until the demo is reset.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { staff, type Person } from '../domain/people';

export const DEMO_PASSWORD = 'clarisk-demo';
export const MAX_ATTEMPTS = 3;
export const emailOf = (p: Person) => `${p.name.toLowerCase().replace(/[^a-z]+/g, '.')}@bank.example`;
export const personByEmail = (email: string) => staff.find((p) => emailOf(p) === email.trim().toLowerCase());

export type SignInResult = { ok: true; person: Person } | { ok: false; field: 'email' | 'password' | 'form'; message: string };

type SessionState = {
  personId: string;
  signedIn: boolean;
  attempts: Record<string, number>;
  setPerson: (id: string) => void;
  signIn: (email: string, password: string) => SignInResult;
  signOut: () => void;
  clear: () => void;
};

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      personId: 'chidi',
      signedIn: false,
      attempts: {},
      /** Switch user (prototype testing): signs straight in as someone else. */
      setPerson: (personId) => set({ personId, signedIn: true }),
      signIn: (email, password) => {
        if (!email.trim()) return { ok: false, field: 'email', message: 'Enter your work email' };
        const p = personByEmail(email);
        if (!p) return { ok: false, field: 'email', message: 'There’s no account with this email. Check it, or choose a demo account below.' };
        const tries = get().attempts[p.id] ?? 0;
        if (tries >= MAX_ATTEMPTS) return { ok: false, field: 'form', message: 'locked' };
        if (!password) return { ok: false, field: 'password', message: 'Enter your password' };
        if (password !== DEMO_PASSWORD) {
          const n = tries + 1;
          set({ attempts: { ...get().attempts, [p.id]: n } });
          if (n >= MAX_ATTEMPTS) return { ok: false, field: 'form', message: 'locked' };
          const left = MAX_ATTEMPTS - n;
          return { ok: false, field: 'password', message: `That password doesn’t match. ${left} ${left === 1 ? 'try' : 'tries'} left before the account is locked.` };
        }
        set({ personId: p.id, signedIn: true, attempts: { ...get().attempts, [p.id]: 0 } });
        return { ok: true, person: p };
      },
      signOut: () => set({ signedIn: false }),
      clear: () => set({ personId: 'chidi', signedIn: false, attempts: {} }),
    }),
    { name: 'clarisk-session', version: 2, migrate: () => ({ personId: 'chidi', signedIn: false, attempts: {} }) as unknown as SessionState },
  ),
);

/** Anyone in the data can be signed in as, so Switch user can follow whoever was picked (D-174). */
export const useCurrentPerson = (): Person => useSession((s) => staff.find((p) => p.id === s.personId) ?? staff[0]);
