// Suggestions under the top search box (D-186). They come only from records this person may open (the same
// selectors the lists use), ranked so a reference typed in full or in part comes first, then titles whose words
// start with what was typed, then any other match. Pure, so it's unit-tested.
import { canViewAction, ownReports, visibleIncidents } from '../../domain/access';
import { person, staff, type Person } from '../../domain/people';
import type { Db } from '../../domain/types';

export type Suggestion = { id: string; group: 'Incidents' | 'Actions' | 'Your reports' | 'People'; ref: string; title: string; meta: string; to: string };

/** Suggestions start at this many characters, so one letter doesn't fill the list with noise. */
export const MIN_CHARS = 2;
const PER_GROUP = 4;

function rank(q: string, ref: string, texts: string[]): number {
  const r = ref.toLowerCase();
  if (r === q || r.replace(/^[a-z]+-/, '') === q) return 0;
  if (r.startsWith(q) || r.replace(/^[a-z]+-/, '').startsWith(q)) return 1;
  if (texts.some((t) => t.toLowerCase().split(/[\s,·/-]+/).some((w) => w.startsWith(q)))) return 2;
  if (r.includes(q) || texts.some((t) => t.toLowerCase().includes(q))) return 3;
  return -1;
}

function top<T extends { score: number; s: Suggestion }>(xs: T[]): Suggestion[] {
  return xs
    .filter((x) => x.score >= 0)
    .sort((a, b) => a.score - b.score || b.s.ref.localeCompare(a.s.ref))
    .slice(0, PER_GROUP)
    .map((x) => x.s);
}

export function suggest(db: Db, me: Person, text: string): Suggestion[] {
  const q = text.trim().toLowerCase();
  if (q.length < MIN_CHARS) return [];
  const out: Suggestion[] = [];

  if (me.role === 'employee') {
    out.push(
      ...top(
        ownReports(me, db).map((i) => ({
          score: rank(q, i.ref, [i.title]),
          s: { id: `r-${i.ref}`, group: 'Your reports' as const, ref: i.ref, title: i.title, meta: i.branch, to: `/my-reports/${i.ref}` },
        })),
      ),
    );
    return out;
  }

  if (me.role === 'riskOfficer' || me.role === 'deptHead' || me.role === 'executive') {
    out.push(
      ...top(
        visibleIncidents(me, db).map((i) => ({
          score: rank(q, i.ref, [i.title, person(i.reportedBy).name, i.branch]),
          s: { id: `i-${i.ref}`, group: 'Incidents' as const, ref: i.ref, title: i.title, meta: `${i.status} · ${i.branch}`, to: `/incidents/${i.ref}` },
        })),
      ),
    );
  }

  if (me.role === 'riskOfficer' || me.role === 'deptHead' || me.role === 'actionOwner') {
    out.push(
      ...top(
        Object.values(db.actions)
          .filter((a) => canViewAction(me, a))
          .map((a) => ({
            score: rank(q, a.id, [a.title, person(a.ownerId).name]),
            s: { id: `a-${a.id}`, group: 'Actions' as const, ref: a.id, title: a.title, meta: `${a.status} · ${person(a.ownerId).short}`, to: `/actions/${a.id}` },
          })),
      ),
    );
  }

  if (me.role === 'admin') {
    out.push(
      ...top(
        staff.map((p) => ({
          score: rank(q, p.name, [p.name, p.roleLabel, p.department]),
          s: { id: `p-${p.id}`, group: 'People' as const, ref: p.name, title: p.roleLabel, meta: p.department, to: `/admin/users?q=${encodeURIComponent(p.name)}` },
        })),
      ),
    );
  }
  return out;
}

/** Splits text around the first match, so the typed part can be shown in bold. */
export function highlight(text: string, q: string): [string, string, string] {
  const at = q.trim() ? text.toLowerCase().indexOf(q.trim().toLowerCase()) : -1;
  if (at < 0) return [text, '', ''];
  const n = q.trim().length;
  return [text.slice(0, at), text.slice(at, at + n), text.slice(at + n)];
}
