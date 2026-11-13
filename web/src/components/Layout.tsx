import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

interface NavItem {
  to: string;
  label: string;
  staffOnly?: boolean;
  adminOnly?: boolean;
  misOnly?: boolean;
  end?: boolean;
}

const NAV: NavItem[] = [
  // Public submission form — hidden once staff are signed in
  { to: '/portal', label: 'Submit DMR' },
  { to: '/', label: 'Assets', staffOnly: true, end: true },
  { to: '/ham', label: 'Hardware', staffOnly: true },
  { to: '/procurement', label: 'Procurement', staffOnly: true },
  { to: '/history', label: 'History & Progress', staffOnly: true, misOnly: true },
  { to: '/import', label: 'Bulk CSV', staffOnly: true, adminOnly: true },
  { to: '/users', label: 'Users', staffOnly: true, adminOnly: true },
  { to: '/settings', label: 'Settings', staffOnly: true, adminOnly: true },
];

function Logo() {
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-gradient-to-br from-[#0071e3] to-[#5e5ce6] text-[12px] font-bold text-white shadow-sm">
        D
      </span>
      <span className="text-[14px] font-semibold tracking-tight text-[#1d1d1f]">DMR Digitalized</span>
    </span>
  );
}

export default function Layout() {
  const { account, isStaff, isAdmin, isMis, logout } = useAuth();
  const location = useLocation();
  const contentRef = useRef<HTMLDivElement>(null);
  const nav = NAV.filter(
    (n) =>
      (!n.staffOnly || isStaff) &&
      (!n.adminOnly || isAdmin) &&
      (!n.misOnly || isMis) &&
      !(n.to === '/portal' && isStaff),
  );

  // Scroll-reveal: cards fade/slide in as they enter the viewport, staggered
  // by document order so each page loads like a keynote sequence.
  // Deliberately observer-free (rAF + scroll/resize + MutationObserver) so
  // effect re-runs (React StrictMode in dev) can never orphan hidden cards.
  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    let timer = 0;
    let failOpen = 0;

    const revealPass = (force = false) => {
      timer = 0;
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      let i = 0;
      root.querySelectorAll<HTMLElement>('.apple-card.will-reveal:not(.is-visible)').forEach((el) => {
        // force / unknown viewport: never leave content hidden
        if (force || !vh || el.getBoundingClientRect().top < vh * 0.92) {
          el.style.setProperty('--reveal-delay', `${Math.min(i * 90, 450)}ms`);
          el.classList.add('is-visible');
          i++;
        }
      });
    };

    const schedule = (ms: number) => {
      if (!timer) timer = window.setTimeout(() => revealPass(false), ms);
    };

    // Above-the-fold cards animate in via keyframes (staggered); below-the-fold
    // cards wait hidden and transition in when scrolled into view.
    const tag = () => {
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      let inView = 0;
      root.querySelectorAll<HTMLElement>('.apple-card:not(.will-reveal):not(.is-visible):not(.card-anim)').forEach((el) => {
        if (vh && el.getBoundingClientRect().top < vh * 0.92) {
          el.style.setProperty('--reveal-delay', `${inView * 110}ms`);
          el.classList.add('card-anim');
          inView++;
        } else {
          el.classList.add('will-reveal');
        }
      });
      if (inView === 0) schedule(80);
    };

    tag();
    const mo = new MutationObserver(tag);
    mo.observe(root, { childList: true, subtree: true });
    const onScroll = () => schedule(30);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    // Safety net: after 10s reveal anything still hidden (broken scroll events etc.)
    failOpen = window.setTimeout(() => revealPass(true), 10000);
    return () => {
      mo.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (timer) window.clearTimeout(timer);
      window.clearTimeout(failOpen);
    };
  }, [location.pathname]);

  // Fresh route = fresh page entrance
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Frosted sticky navigation, apple.com style */}
      <header className="frosted sticky top-0 z-40 border-b border-black/5">
        <nav className="mx-auto flex h-12 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href={isStaff ? '/' : '/portal'} className="shrink-0">
            <Logo />
          </a>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-1 overflow-x-auto sm:gap-2">
            {nav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium transition ${
                    isActive ? 'bg-[#1d1d1f] text-white' : 'text-[#1d1d1f]/70 hover:bg-black/5 hover:text-[#1d1d1f]'
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
            <span className="mx-1 hidden h-4 w-px bg-black/10 sm:block" />
            {account ? (
              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden text-[12px] text-[#6e6e73] sm:block">
                  {account.displayName} · <span className="font-semibold text-[#0071e3]">{account.role}</span>
                </span>
                <button
                  onClick={logout}
                  className="whitespace-nowrap rounded-full border border-[#d2d2d7] px-3 py-1.5 text-[12px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <a
                href="/login"
                className="shrink-0 whitespace-nowrap rounded-full bg-[#0071e3] px-4 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#0077ed]"
              >
                Staff sign in
              </a>
            )}
          </div>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 sm:px-6">
        <div key={location.pathname} ref={contentRef} className="page-enter">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-black/5 bg-[#f5f5f7] py-6">
        <p className="mx-auto max-w-6xl px-4 text-[11px] leading-relaxed text-[#86868b] sm:px-6">
          DMR Digitalized — MIS-FORM-006 (Data Maintenance Request) and hardware asset management for PC, NoteBook, monitors, printers and UPS.
          User submissions are public; asset completion, bulk maintenance and settings require a staff account.
        </p>
      </footer>
    </div>
  );
}
