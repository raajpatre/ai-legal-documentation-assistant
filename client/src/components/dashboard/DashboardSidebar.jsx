import { Link, useLocation } from 'react-router-dom';
import { Scale, X } from 'lucide-react';
import { dashboardNavigation, dashboardPath, rolePresentation, activeDashboardSection } from './dashboardNavigation';

export default function DashboardSidebar({ role, mobileOpen, onClose }) {
  const { pathname, search } = useLocation();
  const nav = dashboardNavigation[role];
  const presentation = rolePresentation[role];
  const activeSection = activeDashboardSection(role, pathname, search);

  return (
    <>
      {mobileOpen && <button type="button" aria-label="Close navigation" onClick={onClose} className="fixed inset-0 z-40 bg-[#172018]/35 backdrop-blur-[1px] md:hidden" />}
      <aside className={`dashboard-sidebar fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col border-r border-[#e6e7df] bg-[#fbfaf7] transition-[width,transform,box-shadow] duration-200 md:z-40 md:h-screen md:translate-x-0 dark:border-[#303a31] dark:bg-[#171e18] ${mobileOpen ? 'visible translate-x-0 shadow-2xl' : 'invisible -translate-x-full md:visible md:translate-x-0'}`}>
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-[#e9e9e2] px-5 dark:border-[#303a31]">
          <Link to={dashboardPath(role)} onClick={onClose} aria-label="SaralDocs dashboard" className="dashboard-sidebar-brand flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#31583b] text-white dark:bg-[#779779] dark:text-[#101a12]"><Scale size={17} /></span>
            <span className="dashboard-sidebar-label text-sm font-bold tracking-tight text-[#29332a] dark:text-[#e8ece6]">Saral<span className="font-normal text-[#78977b]">Docs</span></span>
          </Link>
          <button type="button" onClick={onClose} aria-label="Close navigation" className="flex h-8 w-8 items-center justify-center rounded-full text-[#879084] hover:bg-[#eff2ec] md:hidden"><X size={16} /></button>
        </div>
          <div className="dashboard-sidebar-role overflow-hidden whitespace-nowrap px-5 pb-2 pt-5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#97a092]">{presentation.label} workspace</p>
          </div>
        <nav aria-label={`${presentation.label} dashboard navigation`} className="flex-1 overflow-y-auto px-3 py-3">
          {nav.map(({ label, icon: Icon, path }) => {
            const href = dashboardPath(role, path);
            const active = activeSection === path;
            return (
              <Link
                key={path || 'dashboard'}
                to={href}
                onClick={onClose}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={`dashboard-sidebar-link group mb-1 flex min-h-10 items-center gap-3 rounded-xl px-3 text-[11px] font-medium transition-colors ${active ? 'bg-[#eaf0e8] text-[#31583b] dark:bg-[#29382b] dark:text-[#c0d3bd]' : 'text-[#667067] hover:bg-[#f0f2ed] hover:text-[#29332a] dark:text-[#aeb7ad] dark:hover:bg-[#222b23] dark:hover:text-[#e8ece6]'}`}
              >
                <Icon size={16} strokeWidth={1.8} className="shrink-0" />
                <span className="dashboard-sidebar-label min-w-0 py-2 leading-4">{label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
