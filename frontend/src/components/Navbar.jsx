import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/logoMain.png';

export default function Navbar({ onQuickTrack }) {
  const { isAuthenticated, user, role, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const navRef = useRef(null);
  const [openMenu, setOpenMenu] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    }
    function handleEscape(e) {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    setOpenMenu(null);
    setMobileOpen(false);
  }, [location.pathname]);

  function triggerQuickTrack(trackingNumber) {
    setOpenMenu(null);
    setMobileOpen(false);
    if (location.pathname === '/' && typeof onQuickTrack === 'function') {
      onQuickTrack(trackingNumber);
      return;
    }
    navigate('/', { state: { quickTrack: trackingNumber } });
  }

  function goToSection(sectionId, serviceTier = null) {
    setOpenMenu(null);
    setMobileOpen(false);

    if (location.pathname === '/') {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
      if (serviceTier) {
        window.dispatchEvent(new CustomEvent('swiftwake:select-service', { detail: serviceTier }));
      }
      return;
    }

    navigate('/', { state: { scrollTo: sectionId, serviceTier } });
  }

  function goToConsole(section = null) {
    setOpenMenu(null);
    setMobileOpen(false);
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    navigate('/dashboard', { state: section ? { consoleSection: section } : undefined });
  }

  const menus = [
    {
      id: 'tracking',
      label: 'Tracking',
      items: [
        {
          title: 'Track a Shipment',
          subtitle: 'Check live status by tracking ID',
          onSelect: () => {
            setOpenMenu(null);
            setMobileOpen(false);
            navigate('/');
          },
        },
      ],
    },
    {
      id: 'services',
      label: 'Services',
      items: [
        {
          title: 'Ship a Box (Standard)',
          subtitle: 'Door-to-door parcel delivery with hub scans',
          onSelect: () => goToSection('services', 'standard'),
        },
        {
          title: 'Express Overnight',
          subtitle: 'Next-day priority dispatch for urgent boxes',
          onSelect: () => goToSection('services', 'express'),
        },
        {
          title: 'Bulk & Freight',
          subtitle: 'Multi-box commercial and pallet shipments',
          onSelect: () => goToSection('services', 'freight'),
        },
        {
          title: 'Shipping Rate Calculator',
          subtitle: 'Estimate cost & delivery window by weight',
          onSelect: () => goToSection('services'),
        },
      ],
    },
    {
      id: 'operations',
      label: 'Operations',
      items: [
        {
          title: 'All Shipments',
          subtitle: 'View and filter active shipments',
          onSelect: () => goToConsole('list'),
        },
        {
          title: 'Create Shipment',
          subtitle: 'Book a new dispatch order',
          onSelect: () => goToConsole('create'),
        },
        {
          title: 'Update Hub Scan',
          subtitle: 'Record pickup, transit, or delivery',
          onSelect: () => goToConsole('scan'),
        },
      ],
    },
    {
      id: 'activity',
      label: 'Updates',
      items: [
        {
          title: 'Latest Hub Update',
          subtitle: 'Most recent checkpoint for a parcel',
          onSelect: () => goToConsole('latest-scan'),
        },
        {
          title: 'Full Journey Log',
          subtitle: 'Every scan from dispatch to delivery',
          onSelect: () => goToConsole('history'),
        },
      ],
    },
    {
      id: 'account',
      label: 'Account',
      items: [
        {
          title: isAuthenticated ? 'Console Overview' : 'Sign In',
          subtitle: isAuthenticated
            ? `Signed in as ${role || 'user'}`
            : 'For dispatchers, drivers, and customers',
          onSelect: () => {
            setOpenMenu(null);
            setMobileOpen(false);
            navigate(isAuthenticated ? '/dashboard' : '/login');
          },
        },
        {
          title: 'Role Permissions',
          subtitle: 'Dispatcher, driver, and customer access',
          onSelect: () => {
            setOpenMenu(null);
            setMobileOpen(false);
            navigate(isAuthenticated ? '/dashboard' : '/login');
          },
        },
      ],
    },
  ];

  return (
    <header ref={navRef} className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-7">
          <Link to="/" className="flex items-center">
            <img
              src={logo}
              alt="Swiftwake"
              className="h-20 w-auto object-contain"
            />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {menus.map((menu) => {
              const isOpen = openMenu === menu.id;
              return (
                <div
                  key={menu.id}
                  className="relative"
                  onMouseEnter={() => setOpenMenu(menu.id)}
                  onMouseLeave={() => setOpenMenu(null)}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenMenu(isOpen ? null : menu.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isOpen
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span>{menu.label}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full z-50 pt-1.5">
                      <ul className="w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                        {menu.items.map((item) => (
                          <li key={item.title}>
                            <button
                              type="button"
                              onClick={item.onSelect}
                              className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition hover:bg-slate-50"
                            >
                              <span className="text-sm font-medium text-slate-900">
                                {item.title}
                              </span>
                              <span className="mt-0.5 text-xs text-slate-500">
                                {item.subtitle}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {isAuthenticated ? (
            <>
              {location.pathname !== '/dashboard' && (
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-emerald-700"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  <span className="hidden sm:inline">Console</span>
                </Link>
              )}

              <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 lg:flex">
                <span>{user?.name || user?.email}</span>
                {role && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-medium uppercase text-slate-700">
                    {role}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={logout}
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 md:inline-flex"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Sign In/Login
            </Link>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 shadow-lg md:hidden">
          <div className="space-y-4">
            {menus.map((menu) => (
              <div key={menu.id}>
                <p className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {menu.label}
                </p>
                <ul className="mt-1 space-y-0.5">
                  {menu.items.map((item) => (
                    <li key={item.title}>
                      <button
                        type="button"
                        onClick={item.onSelect}
                        className="flex w-full flex-col rounded-lg px-2 py-2 text-left transition hover:bg-slate-50"
                      >
                        <span className="text-sm font-medium text-slate-900">{item.title}</span>
                        <span className="text-xs text-slate-500">{item.subtitle}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {isAuthenticated && (
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <div className="text-xs text-slate-600">
                  <span className="font-medium text-slate-900">{user?.name || user?.email}</span>
                  {role && (
                    <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium uppercase text-slate-700">
                      {role}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    logout();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}