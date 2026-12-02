import React, { useState } from 'react';
import { Brain, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';

interface ThinkingDrawerProps {
  thoughtText: string;
  isStreaming?: boolean;
  hasFinalAnswer?: boolean;
}

export const ThinkingDrawer: React.FC<ThinkingDrawerProps> = ({
  thoughtText,
  isStreaming = false,
  hasFinalAnswer = false,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!thoughtText && !isStreaming) return null;

  const isCurrentlyThinking = isStreaming && !hasFinalAnswer;

  return (
    <div className="mb-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          {isCurrentlyThinking ? (
            <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
          ) : (
            <Brain className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          )}
          <span className="truncate">
            {isCurrentlyThinking ? 'Thinking deeply...' : 'Thinking process'}
          </span>
        </span>
        {expanded ? (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-3.5 pb-3 pt-1 border-t border-slate-200/80 dark:border-slate-800/80 text-xs leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-wrap max-h-64 overflow-y-auto font-mono">
          {thoughtText || 'Reasoning in progress...'}
        </div>
      )}
    </div>
  );
};
