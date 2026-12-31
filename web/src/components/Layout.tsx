import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

// ---------------------------------------------------------------------------
// apple.com-style global nav: one slim frosted bar, top-level entries open
// clean dropdown sheets with the section links inside. Groups and leaves are
// role-gated, so every role sees exactly its world — admin sees all of them,
// including the service queue and reports.
// ---------------------------------------------------------------------------

interface Roles {
  signed: boolean;
  staff: boolean;
  mis: boolean;
  admin: boolean;
  proc: boolean;
}

interface NavLeaf {
  to: string;
  label: string;
  desc: string;
  show: (r: Roles) => boolean;
  end?: boolean;
}

interface NavGroup {
  id: string;
  label: string;
  show: (r: Roles) => boolean;
  leaves: NavLeaf[];
}

const GROUPS: NavGroup[] = [
  {
    id: 'requests',
    label: 'Requests',
    show: (r) => !r.staff,
    leaves: [
      { to: '/portal', label: 'New request', desc: 'DMR, Wi-Fi, Share Folder, network & FortiClient forms', show: () => true },
      { to: '/my-requests', label: 'My requests', desc: 'Live status of everything you filed', show: (r) => r.signed },
    ],
  },
  {
    id: 'service',
    label: 'Service',
    show: (r) => r.mis,
    leaves: [
      { to: '/services', label: 'Service queue', desc: 'Open access requests & the MIS approval block', show: () => true },
      { to: '/history', label: 'DMR history', desc: 'Progress stepper & timeline of every DMR', show: () => true },
      { to: '/reports', label: 'Reports', desc: 'Done tasks, turnaround & CSV export', show: () => true },
    ],
  },
  {
    id: 'assets',
    label: 'Assets',
    show: (r) => r.admin || r.proc,
    leaves: [
      { to: '/', label: 'Asset register', desc: 'Search & filter every computer and device', show: (r) => r.admin, end: true },
      { to: '/ham', label: 'Hardware overview', desc: 'Lifecycle KPIs, warranty alerts & spend', show: (r) => r.admin },
      { to: '/procurement', label: 'Procurement', desc: 'Goods-receipt ledger — PO, invoice, warranty', show: (r) => r.admin || r.proc },
      { to: '/labels', label: 'Label sheet', desc: 'Print QR asset labels on the PD43 stock', show: (r) => r.admin },
      { to: '/labels/settings', label: 'Label profiles', desc: 'Stock size, dpi & the drag layout editor', show: (r) => r.admin },
    ],
  },
  {
    id: 'incidents',
    label: 'Incidents',
    show: (r) => r.admin,
    leaves: [
      { to: '/accident', label: 'Accident reports', desc: 'MIS-FORM-28 incident register, checklist & chronology', show: () => true },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    show: (r) => r.admin,
    leaves: [
      { to: '/ad-users', label: 'AD users', desc: 'Directory list matched by Global ID (GAY) and the asset each user holds', show: () => true },
      { to: '/import', label: 'Bulk CSV & AD sync', desc: 'Upsert users and assets from one CSV', show: () => true },
      { to: '/users', label: 'User management', desc: 'Logins & roles', show: () => true },
      { to: '/settings', label: 'Settings', desc: 'AD, SMTP, osTicket & label profiles', show: () => true },
    ],
  },
];

function Logo() {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-gradient-to-br from-[#0071e3] to-[#5e5ce6] text-[12px] font-bold text-white shadow-sm">
        M
      </span>
      <span className="hidden text-[14px] font-semibold tracking-tight text-[#1d1d1f] md:block">MIS INFRA FORM</span>
    </span>
  );
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg
    viewBox="0 0 10 6"
    className={`h-1.5 w-2.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
  >
    <path d="M1 1l4 4 4-4" />
  </svg>
);

export default function Layout() {
  const { account, isStaff, isAdmin, isMis, isProcurement, logout } = useAuth();
  const location = useLocation();
  const contentRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const closeTimer = useRef(0);

  const roles: Roles = { signed: !!account, staff: isStaff, mis: isMis, admin: isAdmin, proc: isProcurement };
  const groups = GROUPS.filter((g) => g.show(roles))
    .map((g) => ({ ...g, leaves: g.leaves.filter((l) => l.show(roles)) }))
    .filter((g) => g.leaves.length > 0);

  const isActiveLeaf = (l: NavLeaf) => (l.end ? location.pathname === l.to : location.pathname.startsWith(l.to) && l.to !== '/');
  const scheduleClose = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(null), 180);
  };
  const cancelClose = () => window.clearTimeout(closeTimer.current);

  useEffect(() => {
    setOpen(null);
  }, [location.pathname]);

  // Scroll-reveal: cards fade/slide in as they enter the viewport, staggered
  // by document order so each page loads like a keynote sequence.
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
    failOpen = window.setTimeout(() => revealPass(true), 10000);
    return () => {
      mo.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (timer) window.clearTimeout(timer);
      window.clearTimeout(failOpen);
    };
  }, [location.pathname]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const openGroup = groups.find((g) => g.id === open) ?? null;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="frosted sticky top-0 z-40 border-b border-black/5" onMouseLeave={scheduleClose}>
        <nav className="mx-auto flex h-12 w-full max-w-6xl items-center gap-1 overflow-x-auto px-4 sm:px-6" onMouseEnter={cancelClose}>
          <a href={isAdmin ? '/' : isMis ? '/services' : isProcurement ? '/procurement' : '/portal'} className="shrink-0 pr-2">
            <Logo />
          </a>

          {groups.map((g) =>
            g.leaves.length === 1 ? (
              <NavLink
                key={g.id}
                to={g.leaves[0].to}
                end={g.leaves[0].end}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium transition ${
                    isActive ? 'text-[#1d1d1f]' : 'text-[#1d1d1f]/60 hover:text-[#1d1d1f]'
                  }`
                }
              >
                {g.leaves[0].label}
              </NavLink>
            ) : (
              <button
                key={g.id}
                type="button"
                onMouseEnter={() => { cancelClose(); setOpen(g.id); }}
                onClick={() => setOpen(open === g.id ? null : g.id)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium transition ${
                  open === g.id || g.leaves.some(isActiveLeaf) ? 'text-[#1d1d1f]' : 'text-[#1d1d1f]/60 hover:text-[#1d1d1f]'
                }`}
              >
                {g.label}
                <Chevron open={open === g.id} />
              </button>
            ),
          )}

          <span className="mx-1 hidden h-4 w-px shrink-0 bg-black/10 sm:block" />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {account ? (
              <>
                <span className="hidden text-[12px] text-[#6e6e73] lg:block">
                  {account.displayName} · <span className="font-semibold text-[#0071e3]">{account.role}</span>
                </span>
                <button
                  onClick={logout}
                  className="whitespace-nowrap rounded-full border border-[#d2d2d7] px-3 py-1.5 text-[12px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <a
                href="/login"
                className="whitespace-nowrap rounded-full bg-[#0071e3] px-4 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#0077ed]"
              >
                Sign in
              </a>
            )}
          </div>
        </nav>

        {/* Dropdown sheet, apple.com style: full-width frosted panel under the bar */}
        <AnimatePresence>
          {openGroup && (
            <motion.div
              key={openGroup.id}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
              className="absolute inset-x-0 top-full border-b border-black/5 bg-white/95 shadow-[0_18px_40px_rgba(0,0,0,0.08)] backdrop-blur-xl"
            >
              <div className={`mx-auto grid max-w-6xl gap-1 px-4 py-5 sm:px-6 ${openGroup.leaves.length > 2 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'}`}>
                {openGroup.leaves.map((l) => (
                  <NavLink
                    key={l.to}
                    to={l.to}
                    end={l.end}
                    onClick={() => setOpen(null)}
                    className={({ isActive }) =>
                      `rounded-xl px-4 py-3 transition ${isActive ? 'bg-[#f5f5f7]' : 'hover:bg-[#f5f5f7]'}`
                    }
                  >
                    <span className="block text-[14px] font-medium text-[#1d1d1f]">{l.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-[#86868b]">{l.desc}</span>
                  </NavLink>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 sm:px-6">
        <motion.div
          key={location.pathname}
          ref={contentRef}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <Outlet />
        </motion.div>
      </main>

      <footer className="border-t border-black/5 bg-[#f5f5f7] py-6">
        <p className="mx-auto max-w-6xl px-4 text-[11px] leading-relaxed text-[#86868b] sm:px-6">
          MIS INFRA FORM — the IT/MIS portal: digital service forms (DMR 006, Wi-Fi 010, Network 012, FortiClient 024,
          Share Folder 027), infrastructure incident reports (028), hardware asset management and AD-preparation CSV
          sync. Every submission opens an osTicket job ticket; completed work lands in Reports.
        </p>
      </footer>
    </div>
  );
}
