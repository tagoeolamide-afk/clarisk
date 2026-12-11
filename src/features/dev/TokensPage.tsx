// P0 check: every colour role, the type scale, spacing, radius and elevation, rendered from tokens.css,
// so they can be compared side by side with the Figma Design System page.
import tokens from '../../../scripts/figma-tokens.json';
import { Icon } from '../../components/icon/Icon';
import { icons, type IconName } from '../../components/icon/icons';
import styles from './TokensPage.module.css';

const cssVar = (name: string) => `var(--${name.replace(/\//g, '-')})`;
const color = tokens.collections.find((c) => c.name === 'Color')!;
const dims = tokens.collections.find((c) => c.name === 'Dimension')!;
const groups = Array.from(new Set(color.vars.map((v) => (v[0] as string).split('/')[0])));

export function TokensPage() {
  return (
    <div className={styles.page}>
      <header>
        <h1 className="t-headline-medium">Design tokens</h1>
        <p className={`t-body-medium ${styles.sub}`}>
          Generated from the Figma variables by <code>npm run tokens</code>. {color.vars.length} colour roles · {tokens.text.length} text styles ·{' '}
          {Object.keys(icons).length} icons.
        </p>
      </header>

      {groups.map((g) => (
        <section key={g} className={styles.card}>
          <h2 className="t-title-medium">{g}</h2>
          <div className={styles.swatches}>
            {color.vars
              .filter((v) => (v[0] as string).startsWith(g + '/'))
              .map((v) => (
                <div key={v[0] as string} className={styles.swatch}>
                  <span className={styles.chip} style={{ background: cssVar(v[0] as string) }} />
                  <span className="t-label-small">{(v[0] as string).slice(g.length + 1)}</span>
                  <span className={`t-body-small ${styles.sub}`}>
                    {typeof v[2] === 'object' ? (v[2] as { alias: string }).alias : (v[2] as string)}
                  </span>
                </div>
              ))}
          </div>
        </section>
      ))}

      <section className={styles.card}>
        <h2 className="t-title-medium">Typography</h2>
        <div className={styles.type}>
          {tokens.text.map(([name, style, size, lh]) => (
            <div key={name as string} className={styles.typeRow}>
              <span className={`t-body-small ${styles.sub}`}>
                {name} · {style} {size}/{lh}
              </span>
              <span className={`t-${(name as string).toLowerCase().replace('/', '-')}`}>Payment processing failure at Branch 04</span>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.card}>
        <h2 className="t-title-medium">Spacing, radius and elevation</h2>
        <div className={styles.spacing}>
          {dims.vars
            .filter((v) => (v[0] as string).startsWith('spacing/') && (v[2] as number) > 0)
            .map((v) => (
              <div key={v[0] as string} className={styles.spaceRow}>
                <span className={`t-body-small ${styles.sub}`}>{v[0] as string}</span>
                <span className={styles.bar} style={{ width: cssVar(v[0] as string) }} />
                <span className="t-body-small">{v[2] as number}px</span>
              </div>
            ))}
        </div>
        <div className={styles.boxes}>
          {['radius/050', 'radius/075', 'radius/100', 'radius/full'].map((r) => (
            <div key={r} className={styles.box} style={{ borderRadius: cssVar(r) }}>
              <span className="t-body-small">{r}</span>
            </div>
          ))}
          {['elevation/overlay', 'elevation/modal', 'focus/ring'].map((e) => (
            <div key={e} className={styles.box} style={{ boxShadow: cssVar(e) }}>
              <span className="t-body-small">{e}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.card}>
        <h2 className="t-title-medium">Icons</h2>
        <div className={styles.icons}>
          {(Object.keys(icons) as IconName[]).map((n) => (
            <div key={n} className={styles.icon}>
              <Icon name={n} size={20} />
              <span className="t-body-small">{n}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
