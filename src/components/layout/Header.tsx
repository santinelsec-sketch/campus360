import React from 'react';

interface HeaderProps {
  title: string;
  subtitle?: string;
}

export const Header: React.FC<HeaderProps> = ({ title, subtitle }) => {
  return (
    <header className="h-16 flex items-center justify-between px-6 bg-white border-b border-gray-200 flex-shrink-0">
      {/* Left: title + subtitle */}
      <div>
        <h1 className="text-xl font-semibold text-campus-blue">{title}</h1>
        {subtitle && (
          <p className="text-sm text-gray-500 -mt-0.5">{subtitle}</p>
        )}
      </div>

      {/* Right: notification bell + admin avatar */}
      <div className="flex items-center gap-4">
        {/* Notification bell */}
        <button
          type="button"
          className="relative p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors duration-150"
          aria-label="Notifications"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
          {/* Notification dot */}
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
        </button>

        {/* Admin avatar + name */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-campus-green flex items-center justify-center text-white text-xs font-semibold">
            AD
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-medium text-gray-900 leading-tight">Administrateur</p>
            <p className="text-xs text-gray-500 leading-tight">admin@campus360.app</p>
          </div>
        </div>
      </div>
    </header>
  );
};
