// The prototype's whole world: the incident log, the demo clock and the simulation switches (D-157).
// Saved in this browser so a reload keeps your changes; "Reset demo" returns to the start of the flow.
// Screens read with selectors and change data only through `run(command)`, which calls lifecycle.ts.
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { asOf, replay } from '../data/scenarios';
import { FLOW_START } from '../features/flow/flow';
import { addMinutes } from '../domain/time';
import { useSession, useCurrentPerson } from './session';
import { staff, type Person } from '../domain/people';
import type { AuditType, Db, Result } from '../domain/types';

/**
 * failNext: the next save fails once. slow / offline: every save waits or fails.
 * scripted: the first attempt at each key step of the flow fails once, then the retry works (D-174).
 */
export type Simulate = { failNext: boolean; slow: boolean; offline: boolean; scripted: boolean; scriptedDone: AuditType[] };
const noSimulate: Simulate = { failNext: false, slow: false, offline: false, scripted: false, scriptedDone: [] };
/** The key steps a scripted failure interrupts: report, triage, evidence, closure. */
export const SCRIPTED_STEPS: AuditType[] = ['incident.reported', 'incident.triaged', 'evidence.submitted', 'incident.closed'];

type DemoState = {
  db: Db;
  now: string;
  simulate: Simulate;
  /** Apply a lifecycle command as the signed-in person. Waits ~1.5 s when "Slow connection" is on. */
  run: (command: (db: Db, actor: Person, now: string) => Result) => Promise<Result>;
  /**
   * Apply a command that only touches this device (draft auto-save, the denied-access record):
   * no simulated network, and the demo clock doesn't move.
   */
  runLocal: (command: (db: Db, actor: Person, now: string) => Result) => Result;
  /** Back to the morning of 2 Dec with nothing reported, everyone signed out. */
  reset: () => void;
  setSimulate: (s: Partial<Simulate>) => void;
};

const SLOW_MS = 1500;
const NOT_SAVED = 'This wasn’t saved. Nothing you entered is lost. Try again.';
const fresh = () => ({ db: asOf(replay(0), FLOW_START), now: FLOW_START, simulate: noSimulate });

export const useDemo = create<DemoState>()(
  persist(
    (set, get) => ({
      ...fresh(),

      run: async (command) => {
        const { simulate } = get();
        if (simulate.slow) await new Promise((r) => setTimeout(r, SLOW_MS));
        if (simulate.offline || simulate.failNext) {
          if (simulate.failNext) set({ simulate: { ...simulate, failNext: false } });
          return { ok: false, code: 'unavailable', message: NOT_SAVED };
        }
        const before = get().db;
        const result = command(before, currentPerson(), get().now);
        if (result.ok && simulate.scripted) {
          const added = result.db.audit.slice(before.audit.length).map((e) => e.type);
          const step = SCRIPTED_STEPS.find((t) => added.includes(t) && !simulate.scriptedDone.includes(t));
          if (step) {
            set({ simulate: { ...simulate, scriptedDone: [...simulate.scriptedDone, step] } });
            return { ok: false, code: 'unavailable', message: NOT_SAVED };
          }
        }
        // Each saved change moves the clock on a minute, so the audit trail keeps its order.
        if (result.ok) set({ db: result.db, now: addMinutes(get().now, 1) });
        return result;
      },

      runLocal: (command) => {
        const result = command(get().db, currentPerson(), get().now);
        if (result.ok) set({ db: result.db });
        return result;
      },

      reset: () => {
        set(fresh());
        useSession.getState().clear();
      },

      setSimulate: (s) => set({ simulate: { ...get().simulate, ...s } }),
    }),
    {
      name: 'clarisk-demo',
      version: 4, // 2: drafts (P3); 3: P7 data; 4: the single flow (D-174). Older saved data starts the flow afresh
      storage: createJSONStorage(() => localStorage),
      migrate: () => fresh() as unknown as DemoState,
      // "Fail next save" is one-shot and never survives a reload.
      partialize: (s) => ({ db: s.db, now: s.now, simulate: { ...s.simulate, failNext: false } }),
    },
  ),
);

/** The signed-in person, read outside React (same lookup as useCurrentPerson). */
function currentPerson(): Person {
  const id = useSession.getState().personId;
  return staff.find((p) => p.id === id) ?? staff[0];
}

/* Selectors */
export const useDb = () => useDemo((s) => s.db);
export const useNow = () => useDemo((s) => s.now);
export { useCurrentPerson };

// Development only: lets test scripts drive the same store instance the app uses (never in a production build).
if (import.meta.env.DEV) (window as unknown as { __clarisk: unknown }).__clarisk = { useDemo, useSession };
