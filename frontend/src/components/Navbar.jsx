import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ onQuickTrack }) {
  const { isAuthenticated, user, role, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const navRef = useRef(null);
  const [openMenu, setOpenMenu] = useState(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    }
    function handleEscape(e) {
      if (e.key === 'Escape') setOpenMenu(null);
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
  }, [location.pathname]);

  function triggerQuickTrack(trackingNumber) {
    setOpenMenu(null);
    if (location.pathname === '/' && typeof onQuickTrack === 'function') {
      onQuickTrack(trackingNumber);
      return;
    }
    navigate('/', { state: { quickTrack: trackingNumber } });
  }

  function goToConsole(section = null) {
    setOpenMenu(null);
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
            navigate('/');
          },
        },
        {
          title: 'Sample Tracking: SWIFT-1001',
          subtitle: 'Quick demo lookup',
          onSelect: () => triggerQuickTrack('SWIFT-1001'),
        },
        {
          title: 'Sample Tracking: SWIFT-1002',
          subtitle: 'Quick demo lookup',
          onSelect: () => triggerQuickTrack('SWIFT-1002'),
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
            navigate(isAuthenticated ? '/dashboard' : '/login');
          },
        },
        {
          title: 'Role Permissions',
          subtitle: 'Dispatcher, driver, and customer access',
          onSelect: () => {
            setOpenMenu(null);
            navigate(isAuthenticated ? '/dashboard' : '/login');
          },
        },
      ],
    },
  ];

  return (
    <header ref={navRef} className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-7">
          <Link to="/" className="flex items-center gap-2.5 text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
              S
            </span>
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
                    <div className="absolute left-0 top-full pt-1.5">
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

        <div className="flex items-center gap-3">
          {isAuthenticated ? (
            <>
              {location.pathname !== '/dashboard' && (
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-emerald-700"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Console
                </Link>
              )}

              <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 sm:flex">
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}