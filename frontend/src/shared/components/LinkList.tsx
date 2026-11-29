import type { NavLink } from '../lib/navMenus';

/** Plain list of external links (page fallback for the header dropdowns, e.g. on touch devices). */
export function LinkList({ links }: { links: NavLink[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {links.map((l) => (
        <li key={l.href}>
          <a
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            dir="ltr"
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-brand-700 shadow-sm transition hover:border-brand-200 hover:bg-brand-50"
          >
            <span className="truncate">{l.label}</span>
            <span aria-hidden className="ms-3 text-slate-400">↗</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
