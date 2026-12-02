import React, { useRef } from 'react';
import {
  ArrowUp,
  Brain,
  FileText,
  Paperclip,
  Square,
  X,
} from 'lucide-react';
import type { MessageAttachment, WorkspaceSection } from '../types/chat';

interface ChatComposerProps {
  section: WorkspaceSection;
  input: string;
  onInputChange: (value: string) => void;
  thinkingMode: boolean;
  onToggleThinkingMode: () => void;
  codingLanguage: string;
  onChangeCodingLanguage: (lang: string) => void;
  attachments: MessageAttachment[];
  onAddAttachments: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  isStreaming: boolean;
  onSubmit: () => void;
  onStop: () => void;
}

const CODING_LANGUAGES = [
  'Auto',
  'TypeScript / React',
  'Python',
  'Node.js / Express',
  'HTML / CSS',
  'SQL',
  'Go / Rust',
];

export const ChatComposer: React.FC<ChatComposerProps> = ({
  section,
  input,
  onInputChange,
  thinkingMode,
  onToggleThinkingMode,
  codingLanguage,
  onChangeCodingLanguage,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  isStreaming,
  onSubmit,
  onStop,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const canSend = (input.trim().length > 0 || attachments.length > 0) && !isStreaming;
  const isCoding = section === 'coding';

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onInputChange(e.target.value);
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    }
  };

  return (
    <div className="w-full">
      <div
        className={`rounded-2xl border bg-white/95 dark:bg-slate-900/95 transition-all shadow-[0_6px_0_0_rgba(148,163,184,0.16),0_14px_32px_-12px_rgba(59,130,246,0.18)] dark:shadow-[0_6px_0_0_rgba(2,6,23,0.7),0_14px_32px_-12px_rgba(37,99,235,0.22)] ${
          isCoding
            ? 'border-emerald-200 dark:border-emerald-900/70 focus-within:border-emerald-500 dark:focus-within:border-emerald-400'
            : 'border-indigo-200 dark:border-indigo-900/70 focus-within:border-blue-500 dark:focus-within:border-blue-400'
        }`}
      >
        {/* Attached Files Preview */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3.5 pt-3">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 max-w-[200px]"
              >
                {att.previewUrl && att.mimeType.startsWith('image/') ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded object-cover shrink-0"
                  />
                ) : (
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label={`Remove ${att.name}`}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          placeholder={
            isCoding
              ? 'Describe what to build, debug, or refactor...'
              : 'Ask anything in English, Urdu, or Roman Urdu...'
          }
          className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none max-h-[180px]"
        />

        {/* Toolbar Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.txt,.md,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.yml,.yaml"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddAttachments(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image or code file"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Paperclip className="w-3.5 h-3.5 text-sky-500" />
              <span>Attach</span>
            </button>

            <button
              type="button"
              onClick={onToggleThinkingMode}
              aria-pressed={thinkingMode}
              title="Enable Deep Thinking mode for complex reasoning"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 border ${
                thinkingMode
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 border-violet-500 text-white shadow-[0_3px_0_0_rgba(112,26,117,0.5)] -translate-y-[1px]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Brain className={`w-3.5 h-3.5 ${thinkingMode ? 'text-white' : 'text-violet-500'}`} />
              <span>Deep Thinking</span>
            </button>

            {isCoding && (
              <label className="inline-flex items-center">
                <span className="sr-only">Target stack</span>
                <select
                  value={codingLanguage}
                  onChange={(e) => onChangeCodingLanguage(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 focus:outline-none focus:border-emerald-500"
                >
                  {CODING_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop response"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-[0_3px_0_0_rgba(159,18,57,0.6)] active:translate-y-[1px] transition-all whitespace-nowrap shrink-0"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={!canSend}
                aria-label="Send message"
                className={`inline-flex items-center justify-center w-9 h-9 rounded-xl transition-all shrink-0 ${
                  canSend
                    ? isCoding
                      ? 'bg-gradient-to-tr from-emerald-500 to-cyan-500 hover:from-emerald-600 hover:to-cyan-600 text-white shadow-[0_3px_0_0_rgba(14,116,144,0.6)] active:translate-y-[1px]'
                      : 'bg-gradient-to-tr from-blue-600 via-indigo-600 to-fuchsia-600 hover:from-blue-700 hover:to-fuchsia-700 text-white shadow-[0_3px_0_0_rgba(67,56,202,0.6)] active:translate-y-[1px]'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                }`}
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
