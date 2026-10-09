import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Building2, Users, Car, Ticket, BarChart3, Settings, Bell, HelpCircle, Menu, ChevronDown, MenuSquare, } from 'lucide-react';
const SUPER_NAV = [
    ['/admin', 'Dashboard', LayoutDashboard],
    ['/admin/organizations', 'Organizations', Building2],
    ['/admin/users', 'Users', Users],
    ['/admin/rides', 'Rides', Car],
    ['/admin/bookings', 'Bookings', Ticket],
    ['/admin/reports', 'Reports', BarChart3],
    ['/admin/analytics', 'Analytics', BarChart3],
    ['/admin/settings', 'Settings', Settings],
];
const ORG_NAV = [
    ['/org', 'Dashboard', LayoutDashboard],
    ['/org/organizations', 'Organizations', Building2],
    ['/org/users', 'Users', Users],
    ['/org/rides', 'Rides', Car],
    ['/org/bookings', 'Bookings', Ticket],
    ['/org/reports', 'Reports', BarChart3],
    ['/org/analytics', 'Analytics', BarChart3],
    ['/org/settings', 'Settings', Settings],
];
export default function Layout({ role }) {
    const [collapsed, setCollapsed] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [bellOpen, setBellOpen] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const items = role === 'super' ? SUPER_NAV : ORG_NAV;
    const isSuper = role === 'super';
    const crumbs = location.pathname.split('/').filter(Boolean);
    return (_jsxs("div", { className: "flex h-screen overflow-hidden bg-slate-900 text-slate-200", children: [_jsxs("aside", { className: `flex flex-col h-full bg-slate-950 ${collapsed ? 'w-16' : 'w-64'} transition-all duration-300`, children: [_jsxs("div", { className: "flex items-center gap-2 px-4 py-4", children: [_jsx("div", { className: "w-9 h-9 shrink-0 rounded-lg bg-gradient-to-br from-teal-500 to-purple-600 flex items-center justify-center font-bold text-white", children: "R" }), !collapsed && (_jsxs("div", { children: [_jsx("p", { className: "font-semibold leading-tight text-white", children: "RideLoop" }), _jsx("p", { className: "text-xs text-slate-400", children: isSuper ? 'Platform Administration' : 'MIET Jammu Administration' })] }))] }), !collapsed && (_jsx("div", { className: `mx-3 mb-2 rounded-lg px-3 py-2 text-xs font-medium ${isSuper
                            ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
                            : 'bg-teal-600/20 text-teal-300 border border-teal-500/30'}`, children: isSuper ? 'Platform Overview · Global scope' : 'MIET Jammu · Single organization' })), _jsx("nav", { className: "flex-1 space-y-1 overflow-y-auto px-2", "aria-label": "Main", children: items.map(([to, label, Icon]) => (_jsxs(NavLink, { to: to, end: to === '/admin' || to === '/org', title: label, onClick: () => setDrawerOpen(false), className: ({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-all ${isActive
                                ? 'bg-white/10 text-white shadow-sm border border-white/10'
                                : 'hover:bg-white/5 text-slate-400 hover:text-white'}`, children: [_jsx(Icon, { size: 18 }), !collapsed && _jsx("span", { children: label })] }, to))) }), _jsxs("div", { className: "flex items-center gap-2 border-t border-white/10 p-3", children: [_jsx("div", { className: "w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-xs font-semibold text-white", children: isSuper ? 'SA' : 'SA' }), !collapsed && (_jsxs("div", { className: "text-xs", children: [_jsx("p", { className: "font-medium text-white", children: isSuper ? 'Super Admin' : 'Organization Admin' }), _jsx("p", { className: "text-slate-400", children: isSuper ? 'Global access' : 'Organization scoped' })] }))] })] }), drawerOpen && (_jsxs("div", { className: "fixed inset-0 z-40 md:hidden", onClick: () => setDrawerOpen(false), children: [_jsx("div", { className: "absolute inset-0 bg-black/60 backdrop-blur-sm" }), _jsxs("div", { className: "relative h-full w-64 bg-slate-950 border-r border-white/10", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center gap-2 px-4 py-4 border-b border-white/10", children: [_jsx("div", { className: "w-9 h-9 shrink-0 rounded-lg bg-gradient-to-br from-teal-500 to-purple-600 flex items-center justify-center font-bold text-white", children: "R" }), _jsxs("div", { children: [_jsx("p", { className: "font-semibold leading-tight text-white", children: "RideLoop" }), _jsx("p", { className: "text-xs text-slate-400", children: isSuper ? 'Platform Administration' : 'MIET Jammu' })] }), _jsx("button", { className: "ml-auto text-slate-400 hover:text-white", onClick: () => setDrawerOpen(false), children: "\u00D7" })] }), _jsx("nav", { className: "flex-1 space-y-1 overflow-y-auto px-2 py-4", children: items.map(([to, label, Icon]) => (_jsxs(NavLink, { to: to, end: to === '/admin' || to === '/org', className: ({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive
                                        ? 'bg-indigo-500/20 text-white border border-indigo-500/30'
                                        : 'text-slate-400 hover:text-white hover:bg-white/5'}`, onClick: () => setDrawerOpen(false), children: [_jsx(Icon, { size: 18 }), _jsx("span", { children: label })] }, to))) })] })] })), _jsxs("div", { className: "flex min-w-0 flex-1 flex-col", children: [_jsxs("header", { className: "flex items-center gap-3 border-b border-white/10 bg-slate-950 px-4 py-2.5", children: [_jsx("button", { className: "flex items-center justify-center w-9 h-9 bg-slate-800/50 rounded-lg hover:bg-slate-700/50 transition-colors md:hidden", onClick: () => setDrawerOpen(true), "aria-label": "Open menu", children: _jsx(Menu, { size: 18 }) }), _jsx("button", { className: "hidden md:flex items-center justify-center w-9 h-9 bg-slate-800/50 rounded-lg hover:bg-slate-700/50 transition-colors", onClick: () => setCollapsed(!collapsed), "aria-label": "Toggle sidebar", children: collapsed ? _jsx(MenuSquare, { size: 18 }) : _jsx(ChevronDown, { size: 18 }) }), _jsx("nav", { "aria-label": "Breadcrumb", className: "hidden md:block", children: _jsxs("span", { className: "text-sm text-slate-400", children: ["RideLoop /", ' ', crumbs.map((c, i) => (_jsxs(React.Fragment, { children: [i > 0 && ' / ', _jsx("span", { className: "capitalize text-slate-200", children: c === 'org' ? 'MIET Jammu' : c === 'admin' ? 'Platform' : c })] }, i)))] }) }), _jsxs("div", { className: "ml-auto flex items-center gap-2", children: [_jsx("button", { className: "p-2 rounded-lg hover:bg-slate-800/50 transition-colors text-slate-400 hover:text-white", title: "Help", "aria-label": "Help", children: _jsx(HelpCircle, { size: 18 }) }), _jsxs("div", { className: "relative", children: [_jsxs("button", { className: "p-2 rounded-lg hover:bg-slate-800/50 transition-colors text-slate-400 hover:text-white", title: "Notifications", "aria-label": "Notifications", onClick: () => setBellOpen(!bellOpen), children: [_jsx(Bell, { size: 18 }), _jsx("span", { className: "absolute top-1 right-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-slate-900" })] }), bellOpen && (_jsxs("div", { className: "absolute right-0 top-full mt-2 w-72 bg-slate-900 border border-white/10 rounded-xl shadow-xl p-3 z-50", children: [_jsx("p", { className: "mb-2 font-medium text-sm", children: "Notifications" }), [
                                                        'New safety report filed',
                                                        'Booking B-9012 cancelled',
                                                        '3 new users registered',
                                                    ].map((notification, i) => (_jsx("p", { className: "border-t border-white/5 py-2 text-sm", children: notification }, i)))] }))] }), _jsxs("div", { className: "relative", children: [_jsxs("button", { className: "flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-800/50 transition-colors text-sm", onClick: () => setMenuOpen(!menuOpen), "aria-haspopup": "menu", "aria-expanded": menuOpen, children: [_jsx("span", { children: isSuper ? 'Super Admin' : 'Org Admin' }), _jsx(ChevronDown, { size: 14 })] }), menuOpen && (_jsxs("div", { role: "menu", className: "absolute right-0 top-full mt-2 w-60 bg-slate-900 border border-white/10 rounded-xl shadow-xl p-2 z-50", children: [_jsxs("p", { className: "flex items-center gap-1 px-2 py-1 text-xs text-slate-500", children: [_jsx(MenuSquare, { size: 12 }), " Switch demo role"] }), _jsxs("button", { role: "menuitem", className: "block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 transition-colors flex items-center justify-between", onClick: () => {
                                                            setMenuOpen(false);
                                                            navigate('/admin');
                                                        }, children: ["Super Admin", ' ', _jsx("span", { className: `text-xs ${isSuper ? 'text-green-400' : 'text-slate-600'}`, children: isSuper ? '✓' : '' })] }), _jsxs("button", { role: "menuitem", className: "block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 transition-colors flex items-center justify-between", onClick: () => {
                                                            setMenuOpen(false);
                                                            navigate('/org');
                                                        }, children: ["Organization Admin", ' ', _jsx("span", { className: `text-xs ${!isSuper ? 'text-green-400' : 'text-slate-600'}`, children: !isSuper ? '✓' : '' })] })] }))] })] })] }), _jsx("main", { className: "flex-1 overflow-y-auto p-4 md:p-6", children: _jsx(Outlet, {}) })] })] }));
}
