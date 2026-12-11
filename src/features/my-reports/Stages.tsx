// The reporter's four stages, drawn two ways: a vertical list (T03 Submitted) and a horizontal tracker
// (My Reports status). Done: solid green badge and green text. Current: blue ring. Not yet: grey circle.
import { Icon } from '../../components/icon/Icon';
import { formatTime } from '../../domain/time';
import type { StageStep } from './reporter';
import s from './Stages.module.css';

const when = (at?: string) => (at ? formatTime(at, { year: false }) : undefined);

function Mark({ state }: { state: StageStep['state'] }) {
  if (state === 'done')
    return (
      <span className={`${s.mark} ${s.done}`} aria-hidden="true">
        <Icon name="Check" size={16} />
      </span>
    );
  return <span className={`${s.mark} ${state === 'current' ? s.current : s.todo}`} aria-hidden="true" />;
}

const stateLabel = { done: 'done', current: 'current stage', todo: 'not yet' };

/** T03 Submitted: what happens next, with the stage reached so far. */
export function StageList({ steps, copy }: { steps: StageStep[]; copy: Record<string, string> }) {
  return (
    <ol className={s.list}>
      {steps.map((st) => (
        <li key={st.stage} className={s.listItem}>
          <Mark state={st.state} />
          <div>
            <p className={`t-body-medium-emphasized ${st.state === 'done' ? s.doneText : ''}`}>
              {st.stage}
              <span className="sr-only">, {stateLabel[st.state]}</span>
            </p>
            <p className={`t-body-small ${s.muted}`}>{st.state === 'done' && st.at ? `Done · ${when(st.at)}` : copy[st.stage]}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** My Reports status: four stages in a row with connecting lines (stacked on a phone). */
export function StageTracker({ steps }: { steps: StageStep[] }) {
  return (
    <ol className={s.tracker} aria-label="Progress of your report">
      {steps.map((st, i) => (
        <li key={st.stage} className={`${s.step} ${s[st.state]}`} aria-current={st.state === 'current' ? 'step' : undefined}>
          <div className={s.rail}>
            <Mark state={st.state} />
            {i < steps.length - 1 && <span className={`${s.line} ${steps[i + 1].state !== 'todo' ? s.lineDone : ''}`} aria-hidden="true" />}
          </div>
          <p className={`t-body-medium-emphasized ${s.stepName}`}>{st.stage}</p>
          <p className={`t-body-small ${s.muted}`}>
            {st.state === 'todo' ? 'Not yet' : st.state === 'current' ? `${when(st.at)} · current stage` : when(st.at)}
          </p>
        </li>
      ))}
    </ol>
  );
}
