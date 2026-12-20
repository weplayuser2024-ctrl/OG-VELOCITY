import React from 'react';
import { Compass, Home, MessageCircle, Mic, User } from 'lucide-react';
import type { NavSection } from '../types';

interface BottomNavProps {
  activeSection: NavSection;
  unreadChats: number;
  onNavigate: (section: NavSection) => void;
}

const BOTTOM_ITEMS: { id: NavSection; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <Home className="h-[18px] w-[18px]" /> },
  { id: 'rooms', label: 'Voice Room', icon: <Mic className="h-[18px] w-[18px]" /> },
  { id: 'chat', label: 'Chat', icon: <MessageCircle className="h-[18px] w-[18px]" /> },
  { id: 'discover', label: 'Discover', icon: <Compass className="h-[18px] w-[18px]" /> },
  { id: 'me', label: 'Me', icon: <User className="h-[18px] w-[18px]" /> },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeSection,
  unreadChats,
  onNavigate,
}) => {
  return (
    <nav
      aria-label="Bottom Navigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[85] px-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4"
    >
      <div
        className="pointer-events-auto mx-auto grid w-full max-w-xl grid-cols-5 items-center gap-0.5 rounded-[22px] border border-purple-400/20 bg-[#11152c]/95 px-1.5 py-1 shadow-[0_8px_28px_rgba(0,0,0,0.72)] backdrop-blur-md"
      >
        {BOTTOM_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-1 rounded-[16px] px-0.5 pt-1 pb-2 text-[9.5px] leading-none font-semibold tracking-tight whitespace-nowrap transition-colors sm:px-1 sm:text-[10.5px] ${
                isActive
                  ? 'text-violet-300'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <div className="relative flex h-[18px] w-[18px] items-center justify-center">
                {item.icon}
                {item.id === 'chat' && unreadChats > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 flex h-3.5 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono-tabular text-[8.5px] font-extrabold text-white shadow-sm">
                    {unreadChats > 99 ? '99+' : unreadChats}
                  </span>
                )}
              </div>
              <span className={`max-w-full truncate ${isActive ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 left-1/2 h-[2.5px] w-5 -translate-x-1/2 rounded-full bg-violet-400 sm:w-6"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
