import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  Building2,
  Camera,
  Check,
  ChevronRight,
  CreditCard,
  FileText,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X
} from 'lucide-react';
import type {
  NavSection,
  PortfolioState,
  Role,
  UnitRecord,
  UserAccount
} from '../../types/ptms';

interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

interface AppShellProps {
  activeAccount: UserAccount;
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedStateFilter: PortfolioState;
  onSelectStateFilter: (state: PortfolioState) => void;
  expiringUnits: UnitRecord[];
  pendingSubletsCount: number;
  pendingRoomsCount: number;
  messagesCount: number;
  onOpenUnitDossier: (unitId: string) => void;
  onOpenLoginModal: () => void;
  onSignOut: () => void;
  onOpenAddProperty: () => void;
  onOpenRegisterSublet: () => void;
  onShowHelp: () => void;
  onOpenLatestReceipt: () => void;
  children: ReactNode;
}

const STATES: PortfolioState[] = ['All States', 'Lagos', 'Abuja', 'Rivers', 'Oyo', 'Enugu'];

function getNavItems(
  role: Role,
  pendingSubletsCount: number,
  pendingRoomsCount: number,
  messagesCount: number
): NavItemConfig[] {
  if (role === 'manager') {
    return [
      { id: 'overview', label: 'Portfolio Overview', icon: LayoutDashboard },
      { id: 'properties', label: 'Buildings & Officers', icon: Building2 },
      { id: 'tenants', label: 'Tenants & Owners', icon: Users },
      { id: 'leasing', label: 'Leasing & Sublets', icon: FileText, badge: pendingSubletsCount || undefined },
      { id: 'maintenance', label: 'Condition Photos', icon: Camera, badge: pendingRoomsCount || undefined },
      { id: 'payments', label: 'Split Billing & Receipts', icon: CreditCard },
      { id: 'inbox', label: 'Office Inbox', icon: MessageSquare, badge: messagesCount || undefined }
    ];
  }
  if (role === 'officer') {
    return [
      { id: 'overview', label: 'Building Overview', icon: LayoutDashboard },
      { id: 'tenants', label: 'Assigned Tenants', icon: Users },
      { id: 'leasing', label: 'Leases & Sublets', icon: FileText },
      { id: 'maintenance', label: 'Photo Audits', icon: Camera, badge: pendingRoomsCount || undefined },
      { id: 'payments', label: 'Payments & Receipts', icon: CreditCard },
      { id: 'inbox', label: 'Building Inbox', icon: MessageSquare, badge: messagesCount || undefined }
    ];
  }
  if (role === 'owner') {
    return [
      { id: 'overview', label: 'Estate Overview', icon: LayoutDashboard },
      { id: 'leasing', label: 'My 100-Yr Units', icon: Home },
      { id: 'payments', label: 'Maint. & Receipts', icon: CreditCard },
      { id: 'inbox', label: 'Office Inbox', icon: MessageSquare, badge: messagesCount || undefined }
    ];
  }
  return [
    { id: 'overview', label: 'My Apartment', icon: LayoutDashboard },
    { id: 'payments', label: 'Bills & Receipts', icon: CreditCard },
    { id: 'maintenance', label: 'Condition Photos', icon: Camera, badge: pendingRoomsCount || undefined },
    { id: 'inbox', label: 'Office Inbox', icon: MessageSquare, badge: messagesCount || undefined }
  ];
}

export function AppShell({
  activeAccount,
  activeNav,
  onSelectNav,
  searchQuery,
  onSearchChange,
  selectedStateFilter,
  onSelectStateFilter,
  expiringUnits,
  pendingSubletsCount,
  pendingRoomsCount,
  messagesCount,
  onOpenUnitDossier,
  onOpenLoginModal,
  onSignOut,
  onOpenAddProperty,
  onOpenRegisterSublet,
  onShowHelp,
  onOpenLatestReceipt,
  children
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const navItems = getNavItems(
    activeAccount.role,
    pendingSubletsCount,
    pendingRoomsCount,
    messagesCount
  );

  const totalAlerts = expiringUnits.length + pendingSubletsCount;

  // Working ⌘+/ or Ctrl+/ shortcut to focus global search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const roleScopeCopy =
    activeAccount.role === 'manager'
      ? { title: 'Multi-State Portfolio', sub: '50 estates · 5 states · Dual tenure' }
      : activeAccount.role === 'officer'
      ? { title: 'Assigned Building Scope', sub: 'Scoped leases, billing & photo audits' }
      : activeAccount.role === 'owner'
      ? { title: '100-Yr Statutory Lease', sub: 'Renewal & relocation sublets active' }
      : { title: 'Verified Occupancy', sub: 'Split bills, receipts & room checks' };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between gap-5">
      <div className="space-y-5">
        {/* Single Authoritative Brand Mark */}
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-[#141517] text-white font-display font-bold text-lg flex items-center justify-center shadow-xs">
              P
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display text-lg font-bold tracking-tight text-[#141517]">
                  PropHQ
                </span>
                <span className="text-[10px] font-mono-num font-semibold px-1.5 py-0.5 rounded-md bg-[#F1EFEA] text-slate-600 border border-[#E6E3DC]">
                  PTMS
                </span>
              </div>
              <p className="text-[10px] font-medium text-slate-500 -mt-0.5">
                Estate &amp; Tenancy Ledger
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-xl text-slate-500 hover:bg-[#F1EFEA] cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#141517] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-[#F1EFEA] hover:text-[#141517]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`font-mono-num text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#F1EFEA] text-[#141517] border border-[#E6E3DC]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* System & Utility Links */}
        <div className="pt-3 border-t border-[#E6E3DC] space-y-1">
          <button
            type="button"
            onClick={() => {
              onSelectNav('settings');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
              activeNav === 'settings'
                ? 'bg-[#141517] text-white'
                : 'text-slate-600 hover:bg-[#F1EFEA] hover:text-[#141517]'
            }`}
          >
            <Settings
              className={`w-4 h-4 ${activeNav === 'settings' ? 'text-white' : 'text-slate-400'}`}
            />
            {activeAccount.role === 'manager' ? 'System Policy & Audit' : 'Settings & Alerts'}
          </button>

          <button
            type="button"
            onClick={() => {
              onShowHelp();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-slate-600 hover:bg-[#F1EFEA] hover:text-[#141517] transition cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-slate-400" />
            Help &amp; Support
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-[#C2415E] transition cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-slate-400" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Bottom Scope Badge & Primary Contextual Action */}
      <div className="space-y-3">
        <div className="p-3.5 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC]">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-[#1D6F72] text-white flex items-center justify-center shrink-0">
              <Check className="w-3 h-3" />
            </span>
            <p className="text-xs font-bold text-[#141517]">{roleScopeCopy.title}</p>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{roleScopeCopy.sub}</p>
        </div>

        <div className="space-y-2">
          {activeAccount.role === 'manager' && (
            <button
              type="button"
              onClick={onOpenAddProperty}
              className="w-full py-3 px-4 rounded-2xl bg-[#4338CA] hover:bg-[#3730A3] text-white text-xs font-bold shadow-xs flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Property / Unit
            </button>
          )}
          {(activeAccount.role === 'officer' || activeAccount.role === 'owner') && (
            <button
              type="button"
              onClick={onOpenRegisterSublet}
              className="w-full py-3 px-4 rounded-2xl bg-[#4338CA] hover:bg-[#3730A3] text-white text-xs font-bold shadow-xs flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />{' '}
              {activeAccount.role === 'owner' ? 'Request Relocation Sublet' : 'Register Lease'}
            </button>
          )}
          {activeAccount.role === 'tenant' && (
            <button
              type="button"
              onClick={() => onSelectNav('maintenance')}
              className="w-full py-3 px-4 rounded-2xl bg-[#4338CA] hover:bg-[#3730A3] text-white text-xs font-bold shadow-xs flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Camera className="w-4 h-4" /> Upload Room Photo
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              activeAccount.role === 'tenant' ? onOpenLatestReceipt() : onSelectNav('settings')
            }
            className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-[#F6F5F1] text-[#141517] text-xs font-bold border border-[#E6E3DC] flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            {activeAccount.role === 'tenant' ? 'Latest Receipt' : 'Customise Policy'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#141517] flex">
      {/* Desktop Left Architectural Rail */}
      <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col p-4 pr-0 sticky top-0 h-screen no-print">
        <div className="bg-white rounded-3xl border border-[#E6E3DC] p-4 h-full shadow-xs overflow-y-auto">
          {renderSidebarContent()}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#141517]/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full p-4 shadow-2xl overflow-y-auto">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 px-4 sm:px-6 py-4 max-w-[1360px] mx-auto">
        {/* Top Command Header */}
        <header className="bg-white rounded-3xl px-4 sm:px-5 py-3 border border-[#E6E3DC] shadow-xs flex flex-wrap items-center justify-between gap-3 mb-5 no-print">
          <div className="flex items-center gap-3 flex-1 min-w-[220px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-2xl bg-[#F6F5F1] text-[#141517] hover:bg-[#E6E3DC]/60 cursor-pointer"
              aria-label="Open Navigation"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search units, tenants, owners, or states..."
                aria-label="Search units, tenants, owners, or states"
                className="w-full pl-10 pr-16 py-2 bg-[#F6F5F1] rounded-2xl text-xs text-[#141517] placeholder-slate-400 border border-transparent focus:border-[#4338CA]/40 focus:bg-white focus:outline-none transition"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#141517] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono-num font-semibold text-slate-400 bg-white px-1.5 py-0.5 rounded-md border border-[#E6E3DC]">
                  ⌘ + /
                </span>
              )}
            </div>

            {activeAccount.role === 'manager' && (
              <div className="hidden xl:flex items-center gap-1 bg-[#F6F5F1] p-1 rounded-2xl border border-[#E6E3DC]/70">
                {STATES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onSelectStateFilter(st)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                      selectedStateFilter === st
                        ? 'bg-[#141517] text-white'
                        : 'text-slate-600 hover:text-[#141517]'
                    }`}
                  >
                    {st === 'All States' ? 'All' : st}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2 sm:gap-2.5 relative">
            <button
              type="button"
              onClick={() => onSelectNav('inbox')}
              className="p-2.5 rounded-full bg-[#F6F5F1] text-slate-600 hover:bg-[#E6E3DC]/70 hover:text-[#141517] transition cursor-pointer"
              title="Open Office Inbox"
              aria-label="Open Office Inbox"
            >
              <MessageSquare className="w-4 h-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2.5 rounded-full bg-[#F6F5F1] text-slate-600 hover:bg-[#E6E3DC]/70 hover:text-[#141517] transition cursor-pointer"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#C2415E] text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                    {totalAlerts}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-3xl border border-[#E6E3DC] shadow-xl p-4 z-40 animate-fade-up">
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#E6E3DC]">
                    <p className="text-xs font-bold text-[#141517]">Active Portfolio Alerts</p>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-slate-400 hover:text-[#141517] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 space-y-2 max-h-64 overflow-y-auto">
                    {expiringUnits.length === 0 && pendingSubletsCount === 0 ? (
                      <p className="text-xs text-slate-500 py-3 text-center">
                        No urgent lease or sublet alerts in your scope.
                      </p>
                    ) : (
                      <>
                        {expiringUnits.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onOpenUnitDossier(u.id);
                            }}
                            className="w-full p-2.5 rounded-2xl bg-[#F6F5F1] hover:bg-[#E6E3DC]/60 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div>
                              <p className="text-xs font-bold text-[#141517]">
                                {u.unitNumber} expires in {u.daysToExpiry}d
                              </p>
                              <p className="text-[11px] text-slate-500">{u.tenantName}</p>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                        ))}
                        {pendingSubletsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onSelectNav('leasing');
                            }}
                            className="w-full p-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100/70 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div>
                              <p className="text-xs font-bold text-[#3B33A6]">
                                {pendingSubletsCount} Relocation Sublet Pending
                              </p>
                              <p className="text-[11px] text-[#4338CA]/80">
                                Review and approve 100-yr owner sublet
                              </p>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-[#4338CA] shrink-0" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 pl-2.5 border-l border-[#E6E3DC]">
              <div
                className={`w-9 h-9 rounded-full ${activeAccount.avatarBg} text-white font-bold text-xs flex items-center justify-center shrink-0`}
              >
                {activeAccount.initials}
              </div>
              <div className="hidden sm:block leading-tight">
                <p className="text-xs font-bold text-[#141517]">{activeAccount.name}</p>
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-[#1D6F72]" />
                  {activeAccount.roleTitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenLoginModal}
              className="px-3.5 py-2 rounded-2xl bg-[#141517] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Switch Role</span>
            </button>
          </div>
        </header>

        {/* Active Page Canvas */}
        <main className="space-y-5">{children}</main>
      </div>
    </div>
  );
}
