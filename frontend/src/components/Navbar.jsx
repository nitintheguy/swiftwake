import { Link, useLocation } from 'react-router-dom';
import { Package, LayoutDashboard, LogOut, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { isAuthenticated, user, role, logout } = useAuth();
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-slate-100 transition hover:opacity-90">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400 ring-1 ring-blue-500/30">
            <Package className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">Swiftwake</span>
        </Link>

        <nav className="flex items-center gap-3">
          {isAuthenticated ? (
            <>
              {location.pathname !== '/dashboard' && (
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-blue-500"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Console
                </Link>
              )}

              <div className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-300 sm:flex">
                <span className="font-medium text-slate-100">{user?.name || user?.email}</span>
                {role && (
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] uppercase tracking-wider text-blue-400">
                    {role}
                  </span>
                )}
              </div>

              <button
                onClick={logout}
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-500"
            >
              Operator Sign In
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}