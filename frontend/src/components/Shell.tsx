import {
  Bell,
  Building2,
  Camera,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  ReceiptText,
  Search,
  Settings,
  Users,
  X,
  type LucideIcon
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAlerts, useLogout } from '../api/hooks';
import type { Role, User } from '../api/types';
import { isStaffRole, ROLE_LABELS } from './domain';
import { useModal } from './forms/modals';
import { Avatar, Button } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
}

const STAFF: Role[] = ['manager', 'officer'];
const SEARCHABLE = ['/properties', '/leases'];

const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/properties', label: 'Properties & units', icon: Building2, roles: [...STAFF, 'owner'] },
  { to: '/leases', label: 'Leases & sublets', icon: FileText },
  { to: '/billing', label: 'Billing & receipts', icon: ReceiptText },
  { to: '/alerts', label: 'Alerts & arrears', icon: Bell },
  { to: '/photos', label: 'Condition photos', icon: Camera },
  { to: '/inbox', label: 'Office inbox', icon: MessageSquare },
  { to: '/people', label: 'People', icon: Users, roles: ['manager'] },
  { to: '/settings', label: 'Settings & audit', icon: Settings }
];

const allowed = (item: NavItem, role: Role) => !item.roles || item.roles.includes(role);
const labelFor = (item: NavItem, role: Role) =>
  item.to === '/settings' && !isStaffRole(role) ? 'Settings' : item.label;

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
      <img src="/favicon.svg" alt="" width="32" height="32" />
      <span>
        estateHQ<span className="text-[13px] font-semibold text-muted">(ptms)</span>
      </span>
    </span>
  );
}

function NavList({ role }: { role: Role }) {
  return (
    <nav aria-label="Main">
      <ul className="space-y-0.5">
        {NAV.filter((item) => allowed(item, role)).map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-full px-4 text-sm transition-colors ${
                  isActive ? 'bg-selected font-bold text-ink' : 'font-medium text-body hover:bg-well hover:text-ink'
                }`
              }
            >
              <item.icon size={18} aria-hidden />
              {labelFor(item, role)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function QuickActions({ role }: { role: Role }) {
  const open = useModal();
  if (!isStaffRole(role)) return null;
  return (
    <div className="space-y-2.5">
      {role === 'manager' && (
        <Button variant="dark" icon={Plus} className="w-full" onClick={() => open({ kind: 'property' })}>
          Add property
        </Button>
      )}
      <Button icon={FileText} className="w-full" onClick={() => open({ kind: 'lease' })}>
        Register lease
      </Button>
      <Button icon={ReceiptText} className="w-full" onClick={() => open({ kind: 'payment' })}>
        Log payment
      </Button>
    </div>
  );
}

function SearchBox() {
  const [params, setParams] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isLive = SEARCHABLE.includes(pathname);
  const fromUrl = isLive ? (params.get('q') ?? '') : '';
  const [text, setText] = useState(fromUrl);
  useEffect(() => setText(fromUrl), [fromUrl, pathname]);

  function change(value: string) {
    setText(value);
    if (!isLive) return;
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true });
  }

  return (
    <form
      role="search"
      className="relative min-w-0 flex-1 sm:max-w-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isLive) void navigate(`/properties?q=${encodeURIComponent(text)}`);
      }}
    >
      <Search size={17} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-muted sm:left-4" />
      <input
        type="search"
        aria-label="Search units, people and buildings"
        placeholder={window.matchMedia('(min-width: 640px)').matches ? 'Search units, people, buildings' : 'Search'}
        value={text}
        onChange={(event) => change(event.target.value)}
        className="min-h-11 w-full rounded-full bg-well pr-2 pl-9 sm:pr-4 sm:pl-11 max-sm:[&::-webkit-search-cancel-button]:hidden text-sm ring-1 ring-line ring-inset placeholder:text-muted"
      />
    </form>
  );
}

function TopBar({ user, isMenuOpen, onMenu }: { user: User; isMenuOpen: boolean; onMenu: () => void }) {
  const alerts = useAlerts().data ?? [];
  const urgent = alerts.filter((alert) => alert.window === 'overdue' || alert.window === 'today').length;
  return (
    <header className="sticky top-3 z-20 flex items-center gap-3 rounded-card bg-white px-3 py-2.5 shadow-card sm:px-5">
      <Link to="/" className="lg:hidden" aria-label="estateHQ dashboard">
        <img src="/favicon.svg" alt="" width="36" height="36" />
      </Link>
      {isStaffRole(user.role) && <SearchBox />}
      <div className="ml-auto flex items-center gap-2">
        <Link
          to="/alerts"
          aria-label={`Alerts, ${urgent} urgent`}
          className="relative grid size-11 place-items-center rounded-full text-body ring-1 ring-line ring-inset hover:bg-well"
        >
          <Bell size={19} aria-hidden />
          {urgent > 0 && (
            <span aria-hidden className="tnum absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[11px] font-bold text-white">
              {urgent}
            </span>
          )}
        </Link>
        <Link to="/settings" className="flex items-center gap-2.5 rounded-full sm:pl-2" aria-label={`${user.full_name}, ${ROLE_LABELS[user.role]}. Open settings`}>
          <Avatar name={user.full_name} />
          <span className="hidden pr-2 md:block">
            <span className="block text-[13px] leading-tight font-bold">{user.full_name}</span>
            <span className="block text-xs text-muted">{ROLE_LABELS[user.role]}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={onMenu}
          aria-expanded={isMenuOpen}
          aria-label="Menu"
          className="grid size-11 place-items-center rounded-full bg-ink text-white lg:hidden"
        >
          {isMenuOpen ? <X size={19} aria-hidden /> : <Menu size={19} aria-hidden />}
        </button>
      </div>
    </header>
  );
}

function SidePanel({ role }: { role: Role }) {
  const logout = useLogout();
  return (
    <>
      <div className="rounded-card bg-white p-3 shadow-card">
        <div className="hidden px-3 pt-3 pb-4 lg:block">
          <Logo />
        </div>
        <NavList role={role} />
        <button
          type="button"
          onClick={() => logout.mutate()}
          className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-full px-4 text-sm font-medium text-body hover:bg-well hover:text-ink"
        >
          <LogOut size={18} aria-hidden /> Sign out
        </button>
      </div>
      <QuickActions role={role} />
    </>
  );
}

export function Shell({ user }: { user: User }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const shownPath = useRef(pathname);
  useEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    setIsMenuOpen(false);
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true }); // so screen readers announce the new page
  }, [pathname]);
  return (
    <div className="mx-auto max-w-[1480px] p-3 sm:p-5">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-white">
        Skip to content
      </a>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-4">
        <div className="min-w-0 space-y-4">
          <TopBar user={user} isMenuOpen={isMenuOpen} onMenu={() => setIsMenuOpen(!isMenuOpen)} />
          {isMenuOpen && (
            <div className="space-y-3 lg:hidden">
              <SidePanel role={user.role} />
            </div>
          )}
          <main id="main" ref={main} tabIndex={-1} className="space-y-4 pb-10 outline-none">
            <Outlet />
          </main>
        </div>
        <aside className="sticky top-5 hidden space-y-3 self-start lg:block">
          <SidePanel role={user.role} />
        </aside>
      </div>
    </div>
  );
}
