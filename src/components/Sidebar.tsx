import React from 'react';
import {
  Code2,
  MessageSquare,
  Moon,
  Plus,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { ConversationSession, WorkspaceSection } from '../types/chat';
import { GeminiMark } from './GeminiMark';

interface SidebarProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  sessions: ConversationSession[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession: (id: string) => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  darkMode,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}) => {
  const sectionSessions = sessions
    .filter((s) => s.section === activeSection)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const isCoding = activeSection === 'coding';

  const sidebarBody = (
    <div className="flex flex-col h-full w-64 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
      {/* Brand Row */}
      <div className="flex items-center justify-between gap-3 px-4 h-14 border-b border-slate-200/80 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <GeminiMark className="w-5 h-5 shrink-0" />
          <span className="font-display font-bold text-base tracking-tight bg-gradient-to-r from-blue-600 via-violet-600 to-rose-500 dark:from-sky-400 dark:via-violet-400 dark:to-rose-400 bg-clip-text text-transparent whitespace-nowrap truncate">
            Gemini Workspace
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 2-Section 3D Switcher: Chat | Coding */}
      <div className="p-3 border-b border-slate-200/80 dark:border-slate-800/80 space-y-3 shrink-0">
        <div
          role="tablist"
          aria-label="Workspace sections"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'chat'}
            onClick={() => {
              onSelectSection('chat');
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              activeSection === 'chat'
                ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_3px_0_0_rgba(49,46,129,0.55)] -translate-y-[1px]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'coding'}
            onClick={() => {
              onSelectSection('coding');
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              activeSection === 'coding'
                ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-[0_3px_0_0_rgba(17,94,89,0.55)] -translate-y-[1px]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Code2 className="w-3.5 h-3.5 shrink-0" />
            <span>Coding</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onNewSession();
            onCloseMobile();
          }}
          className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-white text-xs font-semibold transition-all active:translate-y-[1px] whitespace-nowrap shrink-0 ${
            isCoding
              ? 'bg-gradient-to-r from-emerald-500 to-cyan-600 hover:from-emerald-600 hover:to-cyan-700 shadow-[0_4px_0_0_rgba(14,116,144,0.65)] active:shadow-[0_2px_0_0_rgba(14,116,144,0.65)]'
              : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-rose-500 hover:from-blue-700 hover:via-indigo-700 hover:to-rose-600 shadow-[0_4px_0_0_rgba(67,56,202,0.65)] active:shadow-[0_2px_0_0_rgba(67,56,202,0.65)]'
          }`}
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>{isCoding ? 'New Coding Session' : 'New Chat'}</span>
        </button>
      </div>

      {/* History List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3">
        <div className="px-2 pb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          {isCoding ? 'Coding history' : 'Recent chats'}
        </div>

        {sectionSessions.length === 0 ? (
          <div className="px-2 py-4 text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
            {isCoding
              ? 'No saved coding sessions yet. Start a prompt to generate code.'
              : 'No saved chats yet. Ask a question to begin.'}
          </div>
        ) : (
          <ul className="space-y-1">
            {sectionSessions.map((session) => {
              const isActive = session.id === activeSessionId;
              return (
                <li key={session.id} className="group relative flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSession(session.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 pr-8 rounded-lg text-left text-[13px] transition-colors ${
                      isActive
                        ? isCoding
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-medium border border-emerald-200/80 dark:border-emerald-800/70'
                          : 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-medium border border-blue-200/80 dark:border-blue-800/70'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    {isCoding ? (
                      <Code2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    )}
                    <span className="truncate">{session.title}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(session.id);
                    }}
                    aria-label={`Delete ${session.title}`}
                    className="absolute right-1.5 p-1 rounded-md text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bottom Theme Toggle */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 shadow-[0_2px_0_0_rgba(148,163,184,0.2)] transition-colors"
        >
          <span className="flex items-center gap-2">
            {darkMode ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-500" />
            )}
            <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="hidden lg:block h-full shrink-0">{sidebarBody}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
};
