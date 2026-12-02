import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Code2,
  Loader2,
  Menu,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
} from 'lucide-react';
import type {
  ChatMessage,
  ConversationSession,
  ExtractedCodeBlock,
  MessageAttachment,
  WorkspaceSection,
} from './types/chat';
import { extractCodeBlocks } from './utils/codeExtractor';
import { Sidebar } from './components/Sidebar';
import { ChatComposer } from './components/ChatComposer';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import { ThinkingDrawer } from './components/ThinkingDrawer';
import { CodingWorkbench } from './components/CodingWorkbench';
import { GeminiMark } from './components/GeminiMark';
import { GeminiPrismScene } from './components/GeminiPrismScene';

const STORAGE_KEY = 'gemini_workspace_sessions_v1';
const THEME_STORAGE_KEY = 'gemini_workspace_theme_v1';

const CHAT_STARTERS = [
  {
    title: 'Explain simply',
    prompt: 'Explain how modern AI reasoning models work in clear everyday language.',
    accent: 'from-blue-500 to-cyan-500',
    border: 'border-blue-200 dark:border-blue-900/70 hover:border-blue-400 dark:hover:border-blue-700',
  },
  {
    title: 'Roman Urdu & English',
    prompt: 'Muje ek professional email likh do client ko project update dene ke liye.',
    accent: 'from-violet-500 to-fuchsia-500',
    border: 'border-violet-200 dark:border-violet-900/70 hover:border-violet-400 dark:hover:border-violet-700',
  },
  {
    title: 'Brainstorm ideas',
    prompt: 'Give me 5 practical micro-SaaS ideas I can build over a weekend.',
    accent: 'from-rose-500 to-amber-500',
    border: 'border-rose-200 dark:border-rose-900/70 hover:border-rose-400 dark:hover:border-rose-700',
  },
  {
    title: 'Summarize & structure',
    prompt: 'Create a 4-week structured study plan for mastering system design.',
    accent: 'from-emerald-500 to-teal-500',
    border: 'border-emerald-200 dark:border-emerald-900/70 hover:border-emerald-400 dark:hover:border-emerald-700',
  },
];

const CODING_STARTERS = [
  {
    title: 'Interactive HTML UI',
    prompt: 'Build a clean, single-file HTML/CSS/JS interactive Pomodoro timer with dark mode.',
    accent: 'from-emerald-500 to-cyan-500',
    border: 'border-emerald-200 dark:border-emerald-900/70 hover:border-emerald-400 dark:hover:border-emerald-700',
  },
  {
    title: 'Debug async race',
    prompt: 'Show a common React useEffect race condition during search filtering and fix it with AbortController.',
    accent: 'from-blue-500 to-indigo-500',
    border: 'border-blue-200 dark:border-blue-900/70 hover:border-blue-400 dark:hover:border-blue-700',
  },
  {
    title: 'REST API middleware',
    prompt: 'Write an Express TypeScript rate-limiter and request validation middleware with clean error handling.',
    accent: 'from-violet-500 to-purple-500',
    border: 'border-violet-200 dark:border-violet-900/70 hover:border-violet-400 dark:hover:border-violet-700',
  },
  {
    title: 'SQL optimization',
    prompt: 'Write an indexed PostgreSQL query to paginate and aggregate monthly user retention cohorts.',
    accent: 'from-amber-500 to-orange-500',
    border: 'border-amber-200 dark:border-amber-900/70 hover:border-amber-400 dark:hover:border-amber-700',
  },
];

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function readInitialSessions(): ConversationSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((session: ConversationSession) => ({
      ...session,
      messages: Array.isArray(session.messages)
        ? session.messages.map((m) => ({ ...m, isStreaming: false }))
        : [],
    }));
  } catch {
    return [];
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('chat');
  const [sessions, setSessions] = useState<ConversationSession[]>(readInitialSessions);
  const [activeSessionIds, setActiveSessionIds] = useState<Record<WorkspaceSection, string | null>>({
    chat: null,
    coding: null,
  });

  const [input, setInput] = useState('');
  const [thinkingMode, setThinkingMode] = useState(false);
  const [codingLanguage, setCodingLanguage] = useState('Auto');
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [workbenchOpen, setWorkbenchOpen] = useState(true);
  const [mobileWorkbenchOpen, setMobileWorkbenchOpen] = useState(false);
  const [selectedCodeBlockId, setSelectedCodeBlockId] = useState<string | null>(null);
  const [manualInspectBlock, setManualInspectBlock] = useState<ExtractedCodeBlock | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      const compact = sessions.map((s) => ({
        ...s,
        messages: s.messages.map((m) => ({
          ...m,
          isStreaming: false,
          attachments: m.attachments?.map((att) => ({
            id: att.id,
            name: att.name,
            mimeType: att.mimeType,
            data: att.data.length > 200_000 ? '' : att.data,
          })),
        })),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore quota exceeded
    }
  }, [sessions]);

  const activeSession = useMemo(() => {
    const targetId = activeSessionIds[activeSection];
    if (!targetId) return null;
    return sessions.find((s) => s.id === targetId && s.section === activeSection) ?? null;
  }, [sessions, activeSessionIds, activeSection]);

  const messages = activeSession?.messages ?? [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, messages[messages.length - 1]?.text, messages[messages.length - 1]?.thoughtText]);

  const extractedWorkbenchBlocks = useMemo(() => {
    if (activeSection !== 'coding') return [];
    const modelMessages = messages.filter((m) => m.role === 'model' && m.text.trim());
    if (modelMessages.length === 0) {
      return manualInspectBlock ? [manualInspectBlock] : [];
    }
    const latestModel = modelMessages[modelMessages.length - 1];
    const blocks = extractCodeBlocks(latestModel.text);
    if (manualInspectBlock && !blocks.some((b) => b.code === manualInspectBlock.code)) {
      return [...blocks, manualInspectBlock];
    }
    return blocks;
  }, [activeSection, messages, manualInspectBlock]);

  const handleSelectSection = (section: WorkspaceSection) => {
    setActiveSection(section);
    setManualInspectBlock(null);
    setSelectedCodeBlockId(null);
  };

  const handleNewSession = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveSessionIds((prev) => ({ ...prev, [activeSection]: null }));
    setManualInspectBlock(null);
    setSelectedCodeBlockId(null);
    setInput('');
    setAttachments([]);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    setActiveSessionIds((prev) => {
      const next = { ...prev };
      if (next.chat === id) next.chat = null;
      if (next.coding === id) next.coding = null;
      return next;
    });
  };

  const handleAddAttachments = async (files: FileList) => {
    const maxToAdd = Math.max(0, 4 - attachments.length);
    const selected = Array.from(files).slice(0, maxToAdd);
    const loaded: MessageAttachment[] = [];

    for (const file of selected) {
      if (file.size > 8 * 1024 * 1024) continue;
      try {
        const base64 = await fileToBase64(file);
        const mimeType = file.type || 'text/plain';
        const previewUrl = mimeType.startsWith('image/')
          ? `data:${mimeType};base64,${base64}`
          : undefined;

        loaded.push({
          id: createId('att'),
          name: file.name,
          mimeType,
          data: base64,
          previewUrl,
        });
      } catch {
        // skip unreadable file
      }
    }

    if (loaded.length > 0) {
      setAttachments((prev) => [...prev, ...loaded]);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleStop = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    if (activeSession) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                messages: s.messages.map((m) =>
                  m.isStreaming ? { ...m, isStreaming: false } : m
                ),
              }
            : s
        )
      );
    }
  };

  const sendPrompt = async (overridePrompt?: string) => {
    const textToSend = (overridePrompt ?? input).trim();
    const currentAttachments = overridePrompt ? [] : attachments;

    if ((!textToSend && currentAttachments.length === 0) || isStreaming) {
      return;
    }

    const sectionAtSend = activeSection;
    const useThinkingAtSend = thinkingMode;
    const langAtSend = codingLanguage;

    let sessionId = activeSessionIds[sectionAtSend];
    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      text: textToSend,
      attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
      createdAt: Date.now(),
    };

    const assistantMsgId = createId('msg');
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'model',
      text: '',
      thoughtText: '',
      usedThinking: useThinkingAtSend,
      isStreaming: true,
      createdAt: Date.now(),
    };

    let historyForApi: ChatMessage[] = [];

    if (!sessionId) {
      sessionId = createId('sess');
      const titleSource = textToSend || currentAttachments[0]?.name || 'New session';
      const title =
        titleSource.length > 42 ? `${titleSource.slice(0, 42).trim()}...` : titleSource;

      const newSession: ConversationSession = {
        id: sessionId,
        section: sectionAtSend,
        title,
        codingLanguage: sectionAtSend === 'coding' ? langAtSend : undefined,
        messages: [userMsg, assistantPlaceholder],
        updatedAt: Date.now(),
      };

      historyForApi = [userMsg];
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionIds((prev) => ({ ...prev, [sectionAtSend]: sessionId }));
    } else {
      const existing = sessions.find((s) => s.id === sessionId);
      const priorMessages = existing ? existing.messages.filter((m) => !m.error) : [];
      historyForApi = [...priorMessages, userMsg];

      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                messages: [...s.messages, userMsg, assistantPlaceholder],
                updatedAt: Date.now(),
              }
            : s
        )
      );
    }

    if (!overridePrompt) {
      setInput('');
      setAttachments([]);
    }
    setManualInspectBlock(null);
    setSelectedCodeBlockId(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const updateAssistantMessage = (updater: (msg: ChatMessage) => ChatMessage) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                updatedAt: Date.now(),
                messages: s.messages.map((m) =>
                  m.id === assistantMsgId ? updater(m) : m
                ),
              }
            : s
        )
      );
    };

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          section: sectionAtSend,
          thinkingMode: useThinkingAtSend,
          codingLanguage: sectionAtSend === 'coding' ? langAtSend : undefined,
          messages: historyForApi.map((m) => ({
            role: m.role,
            text: m.text,
            attachments: m.attachments?.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              data: a.data,
            })),
          })),
        }),
      });

      if (!response.ok || !response.body) {
        let errMessage = 'Unable to connect to the assistant.';
        try {
          const errJson = await response.json();
          if (errJson?.error) errMessage = errJson.error;
        } catch {
          // ignore JSON parse failure
        }
        updateAssistantMessage((m) => ({
          ...m,
          isStreaming: false,
          error: errMessage,
        }));
        setIsStreaming(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedAnyContent = false;
      let receivedError = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const line = rawEvent
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!line) continue;

          try {
            const payload = JSON.parse(line.slice(6)) as {
              type: 'thought' | 'chunk' | 'done' | 'error';
              text?: string;
              error?: string;
            };

            if (payload.type === 'thought' && payload.text) {
              receivedAnyContent = true;
              updateAssistantMessage((m) => ({
                ...m,
                thoughtText: (m.thoughtText || '') + payload.text,
              }));
            } else if (payload.type === 'chunk' && payload.text) {
              receivedAnyContent = true;
              updateAssistantMessage((m) => ({
                ...m,
                text: m.text + payload.text,
              }));
            } else if (payload.type === 'error') {
              receivedError = true;
              updateAssistantMessage((m) => ({
                ...m,
                isStreaming: false,
                error: payload.error || 'Failed to generate response.',
              }));
            } else if (payload.type === 'done') {
              updateAssistantMessage((m) => ({
                ...m,
                isStreaming: false,
              }));
            }
          } catch {
            // ignore malformed SSE frame
          }
        }
      }

      updateAssistantMessage((m) => ({
        ...m,
        isStreaming: false,
        ...(!receivedAnyContent && !receivedError && !m.text && !m.error
          ? { error: 'No response was received from the AI service. Please try again.' }
          : {}),
      }));
    } catch (err: unknown) {
      if ((err as Error)?.name !== 'AbortError') {
        updateAssistantMessage((m) => ({
          ...m,
          isStreaming: false,
          error: 'Network error while streaming response. Please try again.',
        }));
      } else {
        updateAssistantMessage((m) => ({ ...m, isStreaming: false }));
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleInspectCode = (language: string, code: string) => {
    const matching = extractedWorkbenchBlocks.find((b) => b.code === code);
    if (matching) {
      setSelectedCodeBlockId(matching.id);
    } else {
      const customBlock: ExtractedCodeBlock = {
        id: `custom_${Date.now()}`,
        language: language || 'text',
        code,
        filename: `snippet.${language || 'txt'}`,
      };
      setManualInspectBlock(customBlock);
      setSelectedCodeBlockId(customBlock.id);
    }
    setWorkbenchOpen(true);
    setMobileWorkbenchOpen(true);
  };

  const starters = activeSection === 'coding' ? CODING_STARTERS : CHAT_STARTERS;
  const isCoding = activeSection === 'coding';

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Navigation Sidebar */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        sessions={sessions}
        activeSessionId={activeSessionIds[activeSection]}
        onSelectSession={(id) => {
          setActiveSessionIds((prev) => ({ ...prev, [activeSection]: id }));
          setManualInspectBlock(null);
          setSelectedCodeBlockId(null);
        }}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((prev) => !prev)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Workspace Area */}
      <div className="relative flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        {/* Ambient Colorful Gradient Field + 3D Prism Backdrop during active chat */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            className={`absolute -top-32 -left-24 w-96 h-96 rounded-full opacity-20 dark:opacity-25 ${
              isCoding ? 'bg-emerald-400' : 'bg-blue-500'
            }`}
            style={{ filter: 'blur(90px)' }}
          />
          <div
            className={`absolute top-1/3 -right-24 w-96 h-96 rounded-full opacity-15 dark:opacity-25 ${
              isCoding ? 'bg-cyan-400' : 'bg-fuchsia-500'
            }`}
            style={{ filter: 'blur(90px)' }}
          />
          <div
            className="absolute -bottom-32 left-1/3 w-96 h-96 rounded-full bg-amber-400 opacity-15 dark:opacity-15"
            style={{ filter: 'blur(100px)' }}
          />
        </div>

        {/* Top Header */}
        <header className="relative z-10 h-14 px-4 sm:px-6 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4 shrink-0 bg-white/95 dark:bg-slate-950/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              {isCoding ? (
                <Code2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <MessageSquare className="w-4 h-4 text-blue-500 shrink-0" />
              )}
              <span
                className={`font-display font-bold whitespace-nowrap shrink-0 bg-gradient-to-r bg-clip-text text-transparent ${
                  isCoding
                    ? 'from-emerald-600 to-cyan-500 dark:from-emerald-400 dark:to-cyan-400'
                    : 'from-blue-600 via-indigo-600 to-rose-500 dark:from-sky-400 dark:via-indigo-400 dark:to-rose-400'
                }`}
              >
                {isCoding ? 'Coding Studio' : 'Chat'}
              </span>
              {activeSession && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    /
                  </span>
                  <span className="text-slate-600 dark:text-slate-400 truncate max-w-[220px] sm:max-w-md">
                    {activeSession.title}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCoding && (
              <>
                <button
                  type="button"
                  onClick={() => setWorkbenchOpen((prev) => !prev)}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-white dark:bg-slate-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors whitespace-nowrap shrink-0"
                >
                  {workbenchOpen ? (
                    <>
                      <PanelRightClose className="w-3.5 h-3.5" />
                      <span>Hide Workbench</span>
                    </>
                  ) : (
                    <>
                      <PanelRightOpen className="w-3.5 h-3.5" />
                      <span>Show Workbench</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileWorkbenchOpen(true)}
                  className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-white dark:bg-slate-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors whitespace-nowrap shrink-0"
                >
                  <PanelRightOpen className="w-3.5 h-3.5" />
                  <span>Workbench</span>
                </button>
              </>
            )}

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewSession}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </header>

        {/* Split Content Container */}
        <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
          {/* Conversation Column */}
          <div className="relative flex-1 min-w-0 flex flex-col h-full">
            {/* Persistent Ambient 3D Scene behind active conversation */}
            {messages.length > 0 && (
              <div className="pointer-events-none absolute inset-0 opacity-25 dark:opacity-35">
                <GeminiPrismScene
                  section={activeSection}
                  isStreaming={isStreaming}
                  thinkingMode={thinkingMode}
                  darkMode={darkMode}
                  interactive={false}
                />
              </div>
            )}

            <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5">
              {messages.length === 0 ? (
                <div className="min-h-full max-w-3xl mx-auto flex flex-col justify-center py-4">
                  {/* Interactive 3D Hero Stage */}
                  <div className="relative w-full h-[230px] sm:h-[260px] mb-5 rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-gradient-to-b from-slate-100/80 via-white/70 to-slate-100/80 dark:from-slate-900/90 dark:via-slate-950/90 dark:to-slate-900/90 overflow-hidden shadow-[0_8px_0_0_rgba(148,163,184,0.14)] dark:shadow-[0_8px_0_0_rgba(2,6,23,0.65)]">
                    <GeminiPrismScene
                      section={activeSection}
                      isStreaming={isStreaming}
                      thinkingMode={thinkingMode}
                      darkMode={darkMode}
                      interactive={true}
                    />
                    <div className="pointer-events-none absolute bottom-3 right-4 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Drag to rotate 3D core
                    </div>
                  </div>

                  {/* Hero Heading */}
                  <div className="mb-6 text-center sm:text-left">
                    <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance bg-gradient-to-r from-blue-600 via-violet-600 to-rose-500 dark:from-sky-400 dark:via-violet-400 dark:to-rose-400 bg-clip-text text-transparent">
                      {isCoding
                        ? 'What are we building today?'
                        : 'Hello, how can I help you today?'}
                    </h1>
                    <p className="mt-2 text-[15px] text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                      {isCoding
                        ? 'Write clean code, debug tricky issues, design architectures, or preview HTML components directly in the Code Workbench.'
                        : 'Ask questions, analyze images or files, or switch on Deep Thinking for complex problems.'}
                    </p>
                  </div>

                  {/* Colorful 3D Tactile Starter Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {starters.map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => sendPrompt(item.prompt)}
                        className={`group text-left rounded-2xl border bg-white/95 dark:bg-slate-900/95 overflow-hidden transition-all hover:-translate-y-0.5 active:translate-y-[1px] shadow-[0_5px_0_0_rgba(148,163,184,0.18)] dark:shadow-[0_5px_0_0_rgba(2,6,23,0.65)] ${item.border}`}
                      >
                        <div className={`h-1.5 w-full bg-gradient-to-r ${item.accent}`} />
                        <div className="p-4">
                          <div className="text-xs font-bold text-slate-900 dark:text-white mb-1">
                            {item.title}
                          </div>
                          <div className="text-[13px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {item.prompt}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto space-y-6 pb-4">
                  {messages.map((msg) => (
                    <div key={msg.id} className="w-full">
                      {msg.role === 'user' ? (
                        <div className="flex justify-end">
                          <div
                            className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-white ${
                              isCoding
                                ? 'bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 shadow-[0_5px_0_0_rgba(17,94,89,0.45)]'
                                : 'bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 shadow-[0_5px_0_0_rgba(55,48,163,0.45)]'
                            }`}
                          >
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="flex flex-wrap gap-2 mb-2.5">
                                {msg.attachments.map((att) =>
                                  att.previewUrl && att.mimeType.startsWith('image/') ? (
                                    <img
                                      key={att.id}
                                      src={att.previewUrl}
                                      alt={att.name}
                                      referrerPolicy="no-referrer"
                                      className="max-h-40 rounded-lg border border-white/25 object-cover"
                                    />
                                  ) : (
                                    <span
                                      key={att.id}
                                      className="text-xs font-mono text-white/90"
                                    >
                                      {att.name}
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                            <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                              {msg.text}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-3.5">
                          <div className="w-8 h-8 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 flex items-center justify-center shrink-0 mt-0.5 shadow-[0_3px_0_0_rgba(99,102,241,0.2)]">
                            <GeminiMark className="w-4 h-4" />
                          </div>

                          <div className="flex-1 min-w-0 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-5 py-4 shadow-[0_5px_0_0_rgba(148,163,184,0.12)] dark:shadow-[0_5px_0_0_rgba(2,6,23,0.55)]">
                            {msg.usedThinking && (
                              <ThinkingDrawer
                                thoughtText={msg.thoughtText || ''}
                                isStreaming={msg.isStreaming}
                                hasFinalAnswer={msg.text.trim().length > 0}
                              />
                            )}

                            {msg.error ? (
                              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
                                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                                <div className="space-y-1">
                                  <p className="font-medium">Unable to complete request</p>
                                  <p className="text-xs leading-relaxed opacity-90">{msg.error}</p>
                                </div>
                              </div>
                            ) : msg.text ? (
                              <MarkdownRenderer
                                content={msg.text}
                                onInspectCode={isCoding ? handleInspectCode : undefined}
                              />
                            ) : msg.isStreaming ? (
                              <div className="flex items-center gap-2 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Generating response...</span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Bottom Prompt Dock */}
            <div className="relative z-10 px-4 sm:px-6 pb-4 pt-2 shrink-0">
              <div className="max-w-3xl mx-auto">
                <ChatComposer
                  section={activeSection}
                  input={input}
                  onInputChange={setInput}
                  thinkingMode={thinkingMode}
                  onToggleThinkingMode={() => setThinkingMode((prev) => !prev)}
                  codingLanguage={codingLanguage}
                  onChangeCodingLanguage={setCodingLanguage}
                  attachments={attachments}
                  onAddAttachments={handleAddAttachments}
                  onRemoveAttachment={handleRemoveAttachment}
                  isStreaming={isStreaming}
                  onSubmit={() => sendPrompt()}
                  onStop={handleStop}
                />
              </div>
            </div>
          </div>

          {/* Right Split Code Workbench (Coding Section Desktop) */}
          {isCoding && workbenchOpen && (
            <div className="hidden md:block w-[44%] max-w-[640px] min-w-[360px] h-full shrink-0">
              <CodingWorkbench
                blocks={extractedWorkbenchBlocks}
                selectedBlockId={selectedCodeBlockId}
                onSelectBlock={(id) => setSelectedCodeBlockId(id)}
                onClose={() => setWorkbenchOpen(false)}
              />
            </div>
          )}

          {/* Mobile Code Workbench Overlay */}
          {isCoding && mobileWorkbenchOpen && (
            <div className="fixed inset-0 z-50 md:hidden bg-white dark:bg-slate-950">
              <CodingWorkbench
                blocks={extractedWorkbenchBlocks}
                selectedBlockId={selectedCodeBlockId}
                onSelectBlock={(id) => setSelectedCodeBlockId(id)}
                onClose={() => setMobileWorkbenchOpen(false)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
