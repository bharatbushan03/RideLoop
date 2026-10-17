import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { useAdmin } from '../auth';
import { supabase } from '../lib/supabase';
import {
  LayoutDashboard,
  Building2,
  Users,
  Car,
  Ticket,
  BarChart3,
  Settings,
  Bell,
  HelpCircle,
  Menu,
  ChevronDown,
  MenuSquare,
} from 'lucide-react';

const SUPER_NAV = [
  ['/admin', 'Dashboard', LayoutDashboard],
  ['/admin/organizations', 'Organizations', Building2],
  ['/admin/users', 'Users', Users],
  ['/admin/rides', 'Rides', Car],
  ['/admin/bookings', 'Bookings', Ticket],
  ['/admin/reports', 'Reports', BarChart3],
  ['/admin/analytics', 'Analytics', BarChart3],
  ['/admin/settings', 'Settings', Settings],
] as const;

export default function Layout({ role }: { role: 'super' | 'org' }) {
  const admin = useAdmin();
  const orgScope = admin?.organizationId;
  const orgNav = [
    [orgScope ? `/org/users/${orgScope}` : '/org/users', 'Users', Users],
    [orgScope ? `/org/rides/${orgScope}` : '/org/rides', 'Rides', Car],
    [orgScope ? `/org/bookings/${orgScope}` : '/org/bookings', 'Bookings', Ticket],
    [orgScope ? `/org/reports/${orgScope}` : '/org/reports', 'Reports', BarChart3],
    [orgScope ? `/org/analytics/${orgScope}` : '/org/analytics', 'Analytics', BarChart3],
  ] as const;
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const items = role === 'super' ? SUPER_NAV : orgNav;
  const isSuper = role === 'super';
  const crumbs = location.pathname.split('/').filter(Boolean);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-900 text-slate-200">
      {/* Sidebar */}
      <aside
        className={`flex flex-col h-full bg-slate-950 ${collapsed ? 'w-16' : 'w-64'} transition-all duration-300`}
      >
        <div className="flex items-center gap-2 px-4 py-4">
          <div className="w-9 h-9 shrink-0 rounded-lg bg-gradient-to-br from-teal-500 to-purple-600 flex items-center justify-center font-bold text-white">
            R
          </div>
          {!collapsed && (
            <div>
              <p className="font-semibold leading-tight text-white">RideLoop</p>
              <p className="text-xs text-slate-400">
                {isSuper ? 'Platform Administration' : 'MIET Jammu Administration'}
              </p>
            </div>
          )}
        </div>

        {!collapsed && (
          <div
            className={`mx-3 mb-2 rounded-lg px-3 py-2 text-xs font-medium ${
              isSuper
                ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
                : 'bg-teal-600/20 text-teal-300 border border-teal-500/30'
            }`}
          >
            {isSuper ? 'Platform Overview · Global scope' : 'MIET Jammu · Single organization'}
          </div>
        )}

        <nav className="flex-1 space-y-1 overflow-y-auto px-2" aria-label="Main">
          {items.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin' || to === '/org'}
              title={label}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-all ${
                  isActive
                    ? 'bg-white/10 text-white shadow-sm border border-white/10'
                    : 'hover:bg-white/5 text-slate-400 hover:text-white'
                }`
              }
            >
              <Icon size={18} />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
          {isSuper && (
            <Link
              to="/organizations/create"
              onClick={() => setDrawerOpen(false)}
              className="mt-3 flex items-center gap-3 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-2 text-sm text-teal-300 transition-colors hover:bg-teal-500/20 hover:text-teal-200"
            >
              <Building2 size={18} />
              {!collapsed && <span>+ Create organization</span>}
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 border-t border-white/10 p-3">
          <div className="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-xs font-semibold text-white">
            {isSuper ? 'SA' : 'SA'}
          </div>
          {!collapsed && (
            <div className="text-xs">
              <p className="font-medium text-white">
                {isSuper ? 'Super Admin' : 'Organization Admin'}
              </p>
              <p className="text-slate-400">{isSuper ? 'Global access' : 'Organization scoped'}</p>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setDrawerOpen(false)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className="relative h-full w-64 bg-slate-950 border-r border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-4 py-4 border-b border-white/10">
              <div className="w-9 h-9 shrink-0 rounded-lg bg-gradient-to-br from-teal-500 to-purple-600 flex items-center justify-center font-bold text-white">
                R
              </div>
              <div>
                <p className="font-semibold leading-tight text-white">RideLoop</p>
                <p className="text-xs text-slate-400">
                  {isSuper ? 'Platform Administration' : 'MIET Jammu'}
                </p>
              </div>
              <button
                className="ml-auto text-slate-400 hover:text-white"
                onClick={() => setDrawerOpen(false)}
              >
                &times;
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-4">
              {items.map(([to, label, Icon]) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/admin' || to === '/org'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                      isActive
                        ? 'bg-indigo-500/20 text-white border border-indigo-500/30'
                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                    }`
                  }
                  onClick={() => setDrawerOpen(false)}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </NavLink>
              ))}
              {isSuper && (
                <Link
                  to="/organizations/create"
                  onClick={() => setDrawerOpen(false)}
                  className="mt-3 flex items-center gap-3 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-2 text-sm text-teal-300"
                >
                  <Building2 size={18} />
                  <span>+ Create organization</span>
                </Link>
              )}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-white/10 bg-slate-950 px-4 py-2.5">
          <button
            className="flex items-center justify-center w-9 h-9 bg-slate-800/50 rounded-lg hover:bg-slate-700/50 transition-colors md:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <button
            className="hidden md:flex items-center justify-center w-9 h-9 bg-slate-800/50 rounded-lg hover:bg-slate-700/50 transition-colors"
            onClick={() => setCollapsed(!collapsed)}
            aria-label="Toggle sidebar"
          >
            {collapsed ? <MenuSquare size={18} /> : <ChevronDown size={18} />}
          </button>
          <nav aria-label="Breadcrumb" className="hidden md:block">
            <span className="text-sm text-slate-400">
              RideLoop /{' '}
              {crumbs.map((c, i) => (
                <React.Fragment key={i}>
                  {i > 0 && ' / '}
                  <span className="capitalize text-slate-200">
                    {c === 'org' ? 'MIET Jammu' : c === 'admin' ? 'Platform' : c}
                  </span>
                </React.Fragment>
              ))}
            </span>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button
              className="p-2 rounded-lg hover:bg-slate-800/50 transition-colors text-slate-400 hover:text-white"
              title="Help"
              aria-label="Help"
            >
              <HelpCircle size={18} />
            </button>
            <div className="relative">
              <button
                className="p-2 rounded-lg hover:bg-slate-800/50 transition-colors text-slate-400 hover:text-white"
                title="Notifications"
                aria-label="Notifications"
                onClick={() => setBellOpen(!bellOpen)}
              >
                <Bell size={18} />
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-slate-900" />
              </button>
              {bellOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-slate-900 border border-white/10 rounded-xl shadow-xl p-3 z-50">
                  <p className="mb-2 font-medium text-sm">Notifications</p>
                  {[
                    'New safety report filed',
                    'Booking B-9012 cancelled',
                    '3 new users registered',
                  ].map((notification, i) => (
                    <p key={i} className="border-t border-white/5 py-2 text-sm">
                      {notification}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <div className="relative">
              <button
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-800/50 transition-colors text-sm"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <span>{isSuper ? 'Super Admin' : 'Org Admin'}</span>
                <ChevronDown size={14} />
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-60 bg-slate-900 border border-white/10 rounded-xl shadow-xl p-2 z-50"
                >
                  <p className="flex items-center gap-1 px-2 py-1 text-xs text-slate-500">
                    <MenuSquare size={12} /> Switch demo role
                  </p>
                  <button
                    role="menuitem"
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 transition-colors flex items-center justify-between"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/admin');
                    }}
                  >
                    Super Admin{' '}
                    <span className={`text-xs ${isSuper ? 'text-green-400' : 'text-slate-600'}`}>
                      {isSuper ? '✓' : ''}
                    </span>
                  </button>
                  <button
                    role="menuitem"
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 transition-colors flex items-center justify-between"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/org');
                    }}
                  >
                    Organization Admin{' '}
                    <span className={`text-xs ${!isSuper ? 'text-green-400' : 'text-slate-600'}`}>
                      {!isSuper ? '✓' : ''}
                    </span>
                  </button>
                  <button
                    role="menuitem"
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 transition-colors"
                    onClick={() => supabase.auth.signOut()}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
