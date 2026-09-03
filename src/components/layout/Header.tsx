import React from 'react';

interface HeaderProps {
  title: string;
  subtitle?: string;
  currentUser?: {
    full_name?: string;
    email?: string;
    role?: string;
  } | null;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ title, subtitle, currentUser, onLogout }) => {
  const fullName = currentUser?.full_name || 'Administrateur';
  const email = currentUser?.email || 'admin@campus360.app';
  const initials = fullName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'AD';

  return (
    <header className="h-16 flex items-center justify-between px-6 bg-white border-b border-gray-200 flex-shrink-0">
      {/* Left: title + subtitle */}
      <div>
        <h1 className="text-xl font-semibold text-campus-blue">{title}</h1>
        {subtitle && (
          <p className="text-sm text-gray-500 -mt-0.5">{subtitle}</p>
        )}
      </div>

      {/* Right: notification bell + user info + logout */}
      <div className="flex items-center gap-4">
        {/* User avatar + name */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-campus-blue text-white flex items-center justify-center text-xs font-semibold">
            {initials}
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-medium text-gray-900 leading-tight">{fullName}</p>
            <p className="text-xs text-gray-500 leading-tight">{email}</p>
          </div>
        </div>

        {/* Logout button */}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            title="Se déconnecter"
            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors duration-150"
            aria-label="Déconnexion"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        )}
      </div>
    </header>
  );
};
