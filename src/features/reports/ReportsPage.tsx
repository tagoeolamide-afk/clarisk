// T08 Reports & analytics (read-only). Two views on one page: Overview for trends and Recurring patterns for clusters
// of similar incidents (RP-04). One explorer re-cuts the chart and the table (RP-01); notes are pinned to the chart
// (RP-03); insights name the incidents behind them and suggested ones stay labelled until confirmed (D-062).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, DatePicker, FilterMenu, IconButton, Menu, Modal, Table, Tabs, Td, Textarea, Th, Tr, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { visibleIncidents } from '../../domain/access';
import { addAnnotation, decideInsight } from '../../domain/lifecycle';
import { branches, person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Incident } from '../../domain/types';
import { useDb, useDemo, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { breakdown, changeText, insights, matches, monthLabel, monthly, monthsOf, periods, readRScope, seriesKeys, shortMonth, DEFAULT_PERIOD, type Dim, type Insight, type RScope, OTHER, UNCLASSIFIED } from './reports';
import { PatternsTab, visiblePatterns } from './Patterns';
import { ReasonDialog } from './ReasonDialog';
import s from './Reports.module.css';

const severities = ['Critical', 'High', 'Medium', 'Low'];
/** One hue, dark to light, so the stack reads as parts of one total; the legend names every part. */
// Blues for named groups; grey is kept for the last group (Other branches, Not yet classified, Not set).
const ramp = ['var(--blue-900)', 'var(--blue-700)', 'var(--blue-500)', 'var(--blue-300)', 'var(--blue-200)', 'var(--blue-100)', 'var(--neutral-300)'];
const dims: { value: Dim; label: string }[] = [
  { value: 'category', label: 'Category' },
  { value: 'branch', label: 'Branch' },
  { value: 'severity', label: 'Severity' },
];
const TOP = 4;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function ReportsPage() {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const [params, setParams] = useSearchParams();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const scope = readRScope(params);
  const tab = params.get('tab') === 'patterns' ? 'patterns' : 'overview';
  const dim = (params.get('by') as Dim) || 'category';
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const all = useMemo(() => visibleIncidents(me, db), [me, db]);
  const months = monthsOf(scope.period, now);
  const filtered = useMemo(() => all.filter((i) => matches(i, scope)), [all, scope.severity, scope.branch]); // eslint-disable-line react-hooks/exhaustive-deps
  const inPeriod = filtered.filter((i) => months.includes(i.reportedAt.slice(0, 7)));
  const totalInPeriod = all.filter((i) => months.includes(i.reportedAt.slice(0, 7))).length;
  const patterns = visiblePatterns(db, scope, months);
  const filters = [scope.severity && `Severity: ${scope.severity}`, scope.branch && `Branch: ${scope.branch}`].filter(Boolean) as string[];
  const from = formatTime(`${months[0]}-01`, { year: months[0].slice(0, 4) !== now.slice(0, 4), time: false });
  const to = formatTime(now, { time: false });

  const rows = breakdown(inPeriod, filtered, dim, now);
  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const header = [dims.find((d) => d.value === dim)!.label, 'Incidents', 'Share %', 'Not closed', 'Median days to close', 'Previous quarter', 'This quarter'];
    const lines = rows.map((r) => [r.key, r.incidents, r.share, r.notClosed, r.medianDays ?? '', r.qPrev, r.qNow].map(esc).join(','));
    const blob = new Blob([[header.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reports-by-${dim}-${now.slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ status: 'success', message: `Exported ${plural(rows.length, 'row')} to CSV.` });
  };

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
            Reports
          </h1>
          <p className={`t-body-medium ${s.muted}`}>
            {tab === 'overview' ? `Explore trends · ${from} – ${to} · ${plural(inPeriod.length, 'incident')}` : `Clusters of similar incidents · ${scope.period.toLowerCase()}`}
          </p>
        </div>
        <div className={s.headFilters} role="group" aria-label="Filters">
          {/* The default period isn't a filter, so it doesn't look like one; it's the menu's first entry. */}
          <FilterMenu label="Period" value={scope.period === DEFAULT_PERIOD ? '' : scope.period} options={periods.filter((x) => x !== DEFAULT_PERIOD)} onChange={(v) => set('period', v)} allLabel={DEFAULT_PERIOD} />
          <FilterMenu label="Severity" value={scope.severity} options={severities} onChange={(v) => set('severity', v)} clearable />
          <FilterMenu label="Branch" value={scope.branch} options={branches} onChange={(v) => set('branch', v)} clearable />
          <Menu
            label="Report options"
            trigger={<IconButton icon="More" label="More options" variant="secondary" />}
            items={[
              { label: 'Export PDF', onSelect: () => toast({ status: 'info', message: 'PDF export is shown but not built in this prototype. Export CSV has the same numbers.' }) },
              { label: 'Export CSV', onSelect: exportCsv },
              {
                label: 'Copy link',
                onSelect: () => {
                  void navigator.clipboard?.writeText(`${location.origin}/reports?${params.toString()}`).catch(() => undefined);
                  toast({ status: 'success', message: 'Link copied. It opens this exact view.' });
                },
              },
              { note: me.role === 'executive' ? 'Exports follow your access: summaries only, no investigation detail.' : 'Exports follow the viewer’s access.' },
            ]}
          />
        </div>
      </header>

      {filters.length > 0 && (
        <p className={`t-body-medium ${s.scopeBar}`}>
          <span>
            Showing <strong>{filters.join(' · ')}</strong> — {inPeriod.length} of {totalInPeriod} incidents{me.role === 'executive' ? ' · summaries only' : ''}
          </span>
          <button type="button" className={`t-label-medium ${s.linkBtn}`} onClick={() => setParams(new URLSearchParams(scope.period !== DEFAULT_PERIOD ? { period: scope.period } : {}), { replace: true })}>
            Clear all
          </button>
        </p>
      )}

      <Tabs
        label="Report views"
        value={tab}
        onValueChange={(v) => set('tab', v === 'overview' ? '' : v)}
        tabs={[
          { value: 'overview', label: 'Overview', count: inPeriod.length, content: <Overview inPeriod={inPeriod} filtered={filtered} scope={scope} months={months} dim={dim} setDim={(d) => set('by', d === 'category' ? '' : d)} rows={rows} /> },
          { value: 'patterns', label: 'Recurring patterns', count: patterns.filter((p) => p.state === 'confirmed' || p.state === 'suggested').length, content: <PatternsTab patterns={patterns} /> },
        ]}
      />
    </div>
  );
}

function Overview({ inPeriod, filtered, scope, months, dim, setDim, rows }: { inPeriod: Incident[]; filtered: Incident[]; scope: RScope; months: string[]; dim: Dim; setDim: (d: Dim) => void; rows: ReturnType<typeof breakdown> }) {
  const db = useDb();
  const now = useNow();
  const [showAll, setShowAll] = useState(false);
  if (inPeriod.length === 0)
    return (
      <Card>
        <p className={`t-body-medium ${s.muted}`}>No incidents match this view. Remove a filter or choose a longer period.</p>
      </Card>
    );
  const list = insights(db, inPeriod, filtered, scope, now);
  const shown = showAll ? rows : rows.slice(0, TOP);
  const keys = seriesKeys(inPeriod, dim);
  const grey = [OTHER, UNCLASSIFIED, 'Not set'];
  const colour = (k: string) => (grey.includes(k) ? ramp[ramp.length - 1] : ramp[Math.min(keys.indexOf(k), ramp.length - 2)]);
  const dimLabel = dims.find((d) => d.value === dim)!.label;
  const plurals: Record<Dim, string> = { category: 'categories', branch: 'branches', severity: 'severity levels' };
  const registerLink = (k: string) => {
    const p = new URLSearchParams({ ...(scope.severity ? { severity: scope.severity } : {}), ...(scope.branch ? { branch: scope.branch } : {}), period: scope.period });
    if (dim === 'category' && k !== UNCLASSIFIED) p.set('category', k);
    if (dim === 'branch') p.set('branch', k);
    if (dim === 'severity' && k !== 'Not set') p.set('severity', k);
    return `/incidents?${p.toString()}`;
  };

  return (
    <div className={s.overview}>
      <div className={s.twoCol}>
        <MonthChart inPeriod={inPeriod} filtered={filtered} months={months} dim={dim} setDim={setDim} keys={keys} colour={colour} scope={scope} />
        <Insights list={list} />
      </div>
      <Card
        title={
          <>
            By {dimLabel.toLowerCase()}{' '}
            <span className={`t-body-small ${s.muted} ${s.titleNote}`}>
              {rows.length > TOP && !showAll ? `Top ${TOP} of ${rows.length}` : `All ${rows.length}`} · sorted by incidents
            </span>
          </>
        }
      >
        <Table caption={`Incidents by ${dimLabel.toLowerCase()}`} minWidth={760}>
          <thead>
            <tr>
              <Th>{dimLabel}</Th>
              <Th width={100} align="right">
                Incidents
              </Th>
              <Th width={80} align="right">
                Share
              </Th>
              <Th width={110} align="right">
                Not closed
              </Th>
              <Th width={130} align="right">
                Median days to close
              </Th>
              <Th width={190}>Change (quarter on quarter)</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <Tr key={r.key}>
                <Td>
                  <span className={s.keyCell}>
                    <span className={s.swatch} style={{ background: colour(r.key) }} aria-hidden="true" />
                    <Link to={registerLink(r.key)} className={`t-body-medium-emphasized ${s.rowLink}`}>
                      {r.key}
                    </Link>
                  </span>
                </Td>
                <Td type="number">
                  {r.incidents}
                </Td>
                <Td type="number">
                  {r.share}%
                </Td>
                <Td type="number">
                  {r.notClosed}
                </Td>
                <Td type="number">
                  {r.medianDays ?? '—'}
                </Td>
                <Td className="tabular">{changeText(r)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        {rows.length > TOP && (
          <button type="button" className={`t-label-medium ${s.toggle}`} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
            {showAll ? `Show top ${TOP}` : `Show all ${rows.length} ${plurals[dim]}`} <Icon name={showAll ? 'ChevronUp' : 'ChevronDown'} size={16} />
          </button>
        )}
      </Card>
    </div>
  );
}

function MonthChart({ inPeriod, filtered, months, dim, setDim, keys, colour, scope }: { inPeriod: Incident[]; filtered: Incident[]; months: string[]; dim: Dim; setDim: (d: Dim) => void; keys: string[]; colour: (k: string) => string; scope: RScope }) {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const [compare, setCompare] = useState(false);
  const [asTable, setAsTable] = useState(false);
  const [pinning, setPinning] = useState(false);
  const bars = monthly(inPeriod, months, dim, keys);
  const prevMonths = monthsOf(scope.period, now, 1);
  const prev = monthly(
    filtered.filter((i) => prevMonths.includes(i.reportedAt.slice(0, 7))),
    prevMonths,
    dim,
    keys,
  );
  const max = Math.max(1, ...bars.map((b) => b.total), ...(compare ? prev.map((b) => b.total) : []));
  const notes = db.annotations.filter((a) => months.includes(a.date.slice(0, 7))).sort((a, b) => a.date.localeCompare(b.date));
  const prevTotal = prev.reduce((n, b) => n + b.total, 0);
  const diff = inPeriod.length - prevTotal;
  const running = months[months.length - 1] === now.slice(0, 7);

  return (
    <Card
      title="Incidents per month"
      actions={
        <span className={s.chartTools}>
          <IconButton icon="Columns" variant="secondary" className={compare ? s.toolOn : undefined} size="sm" label={compare ? 'Stop comparing' : 'Compare with the previous period'} aria-pressed={compare} onClick={() => setCompare(!compare)} />
          {me.role === 'riskOfficer' && <IconButton icon="MapPin" variant="secondary" size="sm" label="Add an annotation" onClick={() => setPinning(true)} />}
          <IconButton icon={asTable ? 'Reports' : 'Register'} variant="secondary" size="sm" label={asTable ? 'Show as chart' : 'Show as table'} onClick={() => setAsTable(!asTable)} />
        </span>
      }
    >
      <div className={s.breakBy}>
        <span className={`t-body-small ${s.muted}`} id="breakby">
          Break down by
        </span>
        <div className={s.segmented} role="radiogroup" aria-labelledby="breakby">
          {dims.map((d) => (
            <button key={d.value} type="button" role="radio" aria-checked={dim === d.value} className={`t-label-medium ${s.segment}`} onClick={() => setDim(d.value)}>
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {asTable ? (
        <Table caption="Incidents per month" minWidth={120 + keys.length * 90}>
          <thead>
            <tr>
              <Th>Month</Th>
              {keys.map((k) => (
                <Th key={k} align="right">
                  {k}
                </Th>
              ))}
              <Th align="right">Total</Th>
              {compare && <Th align="right">Previous</Th>}
            </tr>
          </thead>
          <tbody>
            {bars.map((b, k) => (
              <Tr key={b.month}>
                <Td>{monthLabel(b.month, now)}</Td>
                {keys.map((key) => (
                  <Td key={key} type="number">
                    {b.parts[key]}
                  </Td>
                ))}
                <Td type="number">
                  <strong>{b.total}</strong>
                </Td>
                {compare && (
                  <Td type="number">
                    {prev[k].total}
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <figure className={s.chart} role="img" aria-label={`Incidents per month: ${bars.map((b, k) => `${monthLabel(b.month, now)} ${b.total}${compare ? ` (previous ${prev[k].total})` : ''}`).join(', ')}`}>
          <div className={s.columns}>
            {bars.map((b, k) => {
              const pinned = notes.filter((n) => n.date.startsWith(b.month));
              return (
                <div key={b.month} className={s.column}>
                  <div className={s.colBars}>
                    <div className={s.stackWrap}>
                      <span className={`t-label-small tabular ${s.total}`}>
                        {compare ? `${b.total} vs ${prev[k].total}` : b.total}
                        {pinned.length > 0 && <Icon name="MapPin" size={16} className={s.pin} />}
                      </span>
                      <div className={s.stack} style={{ height: `${(b.total / max) * 100}%` }}>
                        {keys.map((key) =>
                          b.parts[key] ? <span key={key} className={s.part} style={{ flexGrow: b.parts[key], background: colour(key) }} /> : null,
                        )}
                      </div>
                    </div>
                    {compare && <div className={s.prevBar} style={{ height: `${(prev[k].total / max) * 100}%` }} />}
                  </div>
                  <span className={`t-body-small ${s.muted} ${s.month}`}>{monthLabel(b.month, now)}</span>
                </div>
              );
            })}
          </div>
        </figure>
      )}

      <ul className={s.legend} aria-label="Legend">
        {keys.map((k) => (
          <li key={k} className="t-body-small">
            <span className={s.swatch} style={{ background: colour(k) }} aria-hidden="true" />
            {k}
          </li>
        ))}
        {compare && (
          <li className="t-body-small">
            <span className={`${s.swatch} ${s.swatchPrev}`} aria-hidden="true" />
            Previous {months.length} months
          </li>
        )}
      </ul>
      {compare && (
        <p className={`t-body-small ${s.muted}`}>
          {inPeriod.length} this period vs {prevTotal} the previous {months.length} months: {diff === 0 ? 'no change' : diff > 0 ? `+${diff}` : `−${-diff}`}. Dashed bars are the previous period.
          {running ? ` *${shortMonth(months[months.length - 1])} to the ${monthLabel(months[months.length - 1], now).match(/to (\w+)/)?.[1]}.` : ''}
        </p>
      )}
      {notes.length > 0 && (
        <ul className={s.notes}>
          {notes.map((n) => (
            <li key={n.id} className="t-body-small">
              <Icon name="MapPin" size={16} />
              <span>
                <strong>{formatTime(n.date, { year: false, time: false })}</strong> · {n.note}
              </span>
              <span className={s.muted}>pinned by {person(n.by).short}</span>
            </li>
          ))}
        </ul>
      )}
      {pinning && <AnnotateDialog onClose={() => setPinning(false)} />}
    </Card>
  );
}

function AnnotateDialog({ onClose }: { onClose: () => void }) {
  const now = useNow();
  const run = useDemo((st) => st.run);
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ date?: string; note?: string }>({});
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const today = now.slice(0, 10);
  const save = async () => {
    const e: typeof errors = {};
    if (!date) e.date = 'Choose a date';
    if (!note.trim()) e.note = 'Write a note';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const r = await run((d, a, n) => addAnnotation(d, a, n, { date, note }));
    setSaving(false);
    if (!r.ok) return r.code === 'unavailable' ? setFailed(true) : setErrors({ note: r.message });
    toast({ status: 'success', message: `Note pinned to ${formatTime(date, { year: false, time: false })}` });
    onClose();
  };
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Add an annotation" subtitle="Incidents per month" width={520} confirmLabel="Pin note" onConfirm={save} loading={saving} note="Visible to everyone who can see this report. Your name and the time are recorded.">
      <div className={s.dialogBody}>
        {failed && (
          <Alert status="error" title="Not pinned yet">
            Your date and note are kept. Select Pin note again.
          </Alert>
        )}
        <DatePicker label="Date" required value={date} onChange={setDate} max={today} today={today} error={errors.date} />
        <Textarea label="Note" required value={note} onChange={(e) => setNote(e.target.value)} error={errors.note} rows={3} placeholder="What happened on this date, and which incident it relates to." />
      </div>
    </Modal>
  );
}

function Insights({ list }: { list: Insight[] }) {
  const [more, setMore] = useState(false);
  const shown = more ? list : list.slice(0, 2);
  return (
    <Card
      title={
        <>
          Insights{' '}
          <span className={`t-body-small ${s.muted} ${s.titleNote}`}>
            {list.length > 2 && !more ? `2 of ${list.length}` : list.length} for this view
          </span>
        </>
      }
    >
      {list.length === 0 ? (
        <p className={`t-body-medium ${s.muted}`}>No insights for this view.</p>
      ) : (
        <div className={s.insights}>
          {shown.map((x) => (
            <InsightCard key={x.id} x={x} />
          ))}
          {list.length > 2 && (
            <button type="button" className={`t-label-medium ${s.toggle}`} aria-expanded={more} onClick={() => setMore(!more)}>
              {more ? 'Show fewer' : `Show ${list.length - 2} more ${list.length - 2 === 1 ? 'insight' : 'insights'}`} <Icon name={more ? 'ChevronUp' : 'ChevronDown'} size={16} />
            </button>
          )}
        </div>
      )}
    </Card>
  );
}

function InsightCard({ x }: { x: Insight }) {
  const now = useNow();
  const me = useCurrentPerson();
  const run = useDemo((st) => st.run);
  const [dismissing, setDismissing] = useState(false);
  const pending = x.kind === 'suggested' && !x.decision;
  const byline = x.decision ? `${person(x.decision.by).short} · ${formatTime(x.decision.at, { year: false, time: false })}` : x.kind === 'fact' ? `System · ${formatTime(now, { year: false, time: false })}` : 'Suggested by AI';
  const confirm = async () => {
    const r = await run((d, a, n) => decideInsight(d, a, n, x.id, 'confirm', x.text));
    toast(r.ok ? { status: 'success', message: 'Insight confirmed' } : { status: 'error', message: r.code === 'unavailable' ? 'Not confirmed yet. Select Confirm again.' : r.message });
  };
  return (
    <article className={`${s.insight} ${pending ? s.insightSuggested : ''}`}>
      <p className={s.insightTop}>
        <span className={`t-label-small-emphasized ${pending ? s.tagSuggested : s.tagConfirmed}`}>{pending ? 'AI suggested · not confirmed' : 'Confirmed'}</span>
        <span className={`t-body-small ${s.muted}`}>{byline}</span>
      </p>
      <p className="t-body-medium-emphasized">{x.text}</p>
      <Link to={x.evidence.to} className={`t-body-small ${s.evidence}`}>
        <Icon name="ExternalLink" size={16} /> {x.evidence.label}
      </Link>
      {pending && me.role === 'riskOfficer' && (
        <span className={s.insightActions}>
          <Button size="sm" variant="tertiary" onClick={() => setDismissing(true)}>
            Dismiss
          </Button>
          <Button size="sm" variant="secondary" onClick={confirm}>
            Confirm
          </Button>
        </span>
      )}
      {dismissing && (
        <ReasonDialog
          title="Dismiss this insight?"
          subtitle={x.text}
          confirmLabel="Dismiss insight"
          note="It leaves this view for everyone. The reason is recorded."
          onClose={() => setDismissing(false)}
          onSubmit={(reason) => run((d, a, n) => decideInsight(d, a, n, x.id, 'dismiss', x.text, reason))}
          done="Insight dismissed"
        />
      )}
    </article>
  );
}
