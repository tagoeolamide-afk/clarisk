import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, Navigate, useLocation } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { Icon } from '../icon/Icon';
import { navByRole } from '../../domain/people';
import { useCurrentPerson, useSession } from '../../store/session';
import { useDb, useNow } from '../../store/demo';
import { buildQueue, queueTotal } from '../../features/review/queue';
import { CountBadge } from '../ui/Badges';
import { Logo } from './Logo';
import { ProfileMenu } from './ProfileMenu';
import { Notifications, TopSearch } from './TopBarTools';
import { Toaster, Tooltip } from '../ui/Feedback';
import styles from './AppShell.module.css';

/**
 * Responsive shell, using the three Layout modes from the Figma variables:
 * - Desktop (≥1024 px): full 240 px sidebar with labels.
 * - Tablet (768–1023 px): 72 px icon rail; labels become tooltips.
 * - Mobile (<768 px): no sidebar; a menu button opens the same navigation in a drawer.
 */
function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const person = useCurrentPerson();
  const db = useDb();
  const now = useNow();
  const queueCount = queueTotal(buildQueue(db, person, now));
  // The drawer always shows labels; the sidebar hides them only as the 768–1023 px icon rail.
  const rail = useMedia('(min-width: 768px) and (max-width: 1023px)') && !onNavigate;
  return (
    <>
      <Link to="/" className={styles.brand} aria-label="Clarisk home" onClick={onNavigate}>
        <Logo />
      </Link>
      <Tooltip content="Report incident" side="right" disabled={!rail}>
        <Link to="/report" className={styles.report} aria-label="Report incident" onClick={onNavigate}>
          <Icon name="Plus" size={16} />
          <span className={styles.label}>Report incident</span>
        </Link>
      </Tooltip>
      <ul className={styles.items}>
        {navByRole[person.role].map((n) => (
          <li key={n.to}>
            {/* In the icon rail the label is hidden, so it appears as a tooltip; elsewhere it's on screen. */}
            <Tooltip content={n.to === '/review' && queueCount > 0 ? `${n.label} · ${queueCount} waiting` : n.label} side="right" disabled={!rail}>
              <NavLink
                to={n.to}
                onClick={onNavigate}
                className={styles.item}
              >
                <Icon name={n.icon} size={20} />
                <span className={`t-label-medium ${styles.label}`}>{n.label}</span>
                {n.to === '/review' && queueCount > 0 && (
                  <span className={styles.navCount}>
                    <CountBadge count={queueCount} label={`${queueCount} items waiting`} />
                  </span>
                )}
              </NavLink>
            </Tooltip>
          </li>
        ))}
      </ul>
    </>
  );
}

export function AppShell() {
  const signedIn = useSession((s) => s.signedIn);
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  // Signed out: every address goes to Sign in (D-174).
  if (!signedIn) return <Navigate to="/sign-in" replace />;
  return (
    // Focus mode: on a phone the report form replaces the top bar with its own (✕, title, Saved), as in T03 Mobile.
    <div className={styles.shell} data-focus={location.pathname === '/report' || undefined}>
      <a href="#main" className={styles.skip}>
        Skip to main content
      </a>
      <nav className={styles.nav} aria-label="Main">
        <NavContent />
      </nav>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <Dialog.Root open={drawer} onOpenChange={setDrawer}>
            <Dialog.Trigger asChild>
              <button type="button" className={`${styles.iconBtn} ${styles.menuBtn}`} aria-label="Open menu">
                <Icon name="Menu" size={20} />
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className={styles.scrim} />
              <Dialog.Content className={styles.drawer} aria-describedby={undefined}>
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <Dialog.Close asChild>
                  <button type="button" className={`${styles.iconBtn} ${styles.drawerClose}`} aria-label="Close menu">
                    <Icon name="Close" size={20} />
                  </button>
                </Dialog.Close>
                <nav className={styles.drawerNav} aria-label="Main">
                  <NavContent key={location.pathname} onNavigate={() => setDrawer(false)} />
                </nav>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          <TopSearch />
          <div className={styles.topRight}>
            <Notifications />
            <ProfileMenu />
          </div>
        </header>
        <main id="main" className={styles.content} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  );
}
