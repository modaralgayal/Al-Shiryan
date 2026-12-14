import { useEffect, useState } from 'react';
import { NAV_MENUS } from '../lib/navMenus';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../lib/useAuth';
import { LanguageToggle } from './LanguageToggle';
import { clearDrafts } from '../lib/usePersistedState';
import { SiteFooter } from './SiteFooter';

// Public portal sections (every visitor).
const PORTAL_NAV = [
  { to: '/portals', key: 'portals' },
  { to: '/journals', key: 'journals', menu: 'journals' },
  { to: '/medical-education-platform', key: 'medicalEducationPlatform' },
  { to: '/authorities', key: 'authorities', menu: 'authorities' },
  { to: '/events', key: 'events' },
  { to: '/links', key: 'links', menu: 'links' },
] as const;

// Staff workspace (role-gated). Shown on its own row so the public nav stays readable.
const WORKSPACE_NAV = [
  { to: '/', key: 'dashboard', roles: ['doctor'] as const },
  { to: '/patients', key: 'patients', roles: ['doctor', 'admin'] as const },
  // Doctors reach prescriptions from the EHR chart. Admins keep this as their oversight view.
  { to: '/patient-prescriptions', key: 'findPatient', roles: ['admin'] as const },
  { to: '/prescriptions/new', key: 'writePrescription', roles: ['doctor'] as const },
  { to: '/fulfill', key: 'fulfill', roles: ['pharmacist'] as const },
  { to: '/admin', key: 'adminPanel', roles: ['admin'] as const },
  { to: '/access-requests', key: 'accessRequests', roles: ['admin'] as const },
  { to: '/admin/portal-access', key: 'portalAccessLog', roles: ['admin'] as const },
];

export function Layout({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Each page starts at the top. Without this, navigating (e.g. to the homepage via Dashboard)
  // keeps the previous scroll position and lands partway down the page.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  const isActive = (to: string) => pathname === to || (to !== '/' && pathname.startsWith(to + '/'));

  // The home page opens with a full-screen video, so its header floats transparently over it.
  const overHero = pathname === '/';

  // Which header dropdown (if any) is open. Closes on navigation and on Escape.
  const [openMenu, setOpenMenu] = useState<'journals' | 'authorities' | 'links' | null>(null);
  useEffect(() => setOpenMenu(null), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenMenu(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Drive the document direction + language so the ENTIRE page flips for Arabic.
  useEffect(() => {
    document.documentElement.setAttribute('dir', i18n.dir());
    document.documentElement.setAttribute('lang', i18n.language);
  }, [i18n.language]);

  const workspaceLinks = user ? WORKSPACE_NAV.filter((n) => (n.roles as readonly string[]).includes(user.role)) : [];

  const linkTone = (active: boolean) =>
    active
      ? overHero
        ? 'bg-white/20 font-semibold text-white'
        : 'bg-brand-50 font-semibold text-brand-700'
      : overHero
        ? 'text-white/90 hover:bg-white/15'
        : 'text-slate-600 hover:bg-slate-100';

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-slate-50 text-slate-900">
      <header
        className={
          overHero
            ? 'absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-slate-900/70 to-transparent text-white'
            : 'relative z-30 border-b bg-white'
        }
        onMouseLeave={() => setOpenMenu(null)}
      >
        {/* One aligned row on desktop: brand | portal sections (centred) | language and account.
            Stacks on phones: brand and controls on top, portal sections below. */}
        <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 md:grid-cols-[1fr_auto_1fr]">
          <Link to="/" className="flex items-center gap-2 justify-self-start text-lg font-bold tracking-tight md:col-start-1 md:row-start-1">
            <img src="/brand/aorta-logo.png" alt="" className="h-14 w-14 rounded-full bg-white object-contain" />
            {t('brand')}
          </Link>
          <div className="flex items-center justify-self-end gap-4 text-sm md:col-start-3 md:row-start-1">
            <LanguageToggle />
            {user ? (
              <button
                onClick={async () => {
                  clearDrafts(''); // don't leave one account's unsent prescription for the next user
                  await logout();
                  navigate('/');
                }}
                className={`rounded-full border px-3 py-1 ${overHero ? 'border-white/60 hover:bg-white/15' : 'border-slate-300 hover:bg-slate-100'}`}
              >
                {t('logout')}
              </button>
            ) : (
              <Link
                to="/login"
                className={`rounded-full border px-3 py-1 ${overHero ? 'border-white/60 hover:bg-white/15' : 'border-slate-300 hover:bg-slate-100'}`}
              >
                {t('login')}
              </Link>
            )}
          </div>
        <nav aria-label={t('mainNav')} className="order-last col-span-2 flex flex-wrap items-center justify-center gap-1 md:order-none md:col-span-1 md:col-start-2 md:row-start-1 md:flex-nowrap">
          {PORTAL_NAV.map((n) => {
            const menu = 'menu' in n ? n.menu : undefined;
            if (!menu) {
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  onMouseEnter={() => setOpenMenu(null)}
                  className={`rounded px-2.5 py-1.5 transition ${linkTone(isActive(n.to))}`}
                >
                  {t(n.key)}
                </Link>
              );
            }
            const open = openMenu === menu;
            return (
              <button
                key={n.to}
                type="button"
                aria-expanded={open}
                aria-controls={`menu-${menu}`}
                onMouseEnter={() => setOpenMenu(menu)}
                onClick={() => setOpenMenu(open ? null : menu)}
                className={`flex items-center gap-1 rounded px-2.5 py-1.5 transition ${
                  open
                    ? 'bg-brand-600 font-semibold text-white'
                    : overHero
                      ? 'text-white/90 hover:bg-white/15'
                      : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t(n.key)}
                <svg viewBox="0 0 20 20" className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="m5 8 5 5 5-5" />
                </svg>
              </button>
            );
          })}
        </nav>
        </div>


        {/* Row 3 (staff only): workspace bar, visually separate from the public sections. */}
        {workspaceLinks.length > 0 && (
          <nav
            aria-label={t('workspaceNav')}
            className={`flex flex-wrap items-center justify-center gap-1 border-t px-4 py-2 text-sm sm:px-6 ${
              overHero ? 'border-white/20 bg-black/25' : 'border-slate-200 bg-brand-50/50'
            }`}
          >
            <span className={`me-2 text-xs font-semibold uppercase tracking-wide ${overHero ? 'text-white/70' : 'text-slate-400'}`}>
              {t('workspace')}
            </span>
            {workspaceLinks.map((n) => (
              <Link key={n.to} to={n.to} className={`rounded px-2.5 py-1.5 transition ${linkTone(isActive(n.to))}`}>
                {t(n.key)}
              </Link>
            ))}
          </nav>
        )}

        {openMenu && (
          <div
            id={`menu-${openMenu}`}
            className={
              overHero
                ? 'absolute inset-x-0 top-full z-20 bg-black/30 text-white backdrop-blur-md'
                : 'absolute inset-x-0 top-full z-20 bg-brand-600 text-white shadow-lg'
            }
          >
            <ul className="mx-auto max-w-6xl columns-1 gap-12 px-4 py-8 sm:columns-2 lg:columns-3">
              {NAV_MENUS[openMenu].map((l) => (
                <li key={l.href} className="break-inside-avoid">
                  <a
                    href={l.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="block border-b border-white/80 py-3 text-start font-semibold hover:opacity-80"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      {/* On the home page the hero runs edge to edge, so the page content has no top padding. */}
      <main className={overHero ? 'mx-auto w-full max-w-6xl flex-1 px-4 pb-8' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8'}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
