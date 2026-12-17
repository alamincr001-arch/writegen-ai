import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Copy,
  FilePlus2,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { markdownToHtml } from '../lib/exportUtils.ts';
import type { ChatMessageRecord, ChatThreadRecord, DocumentRecord } from '../shared/types.ts';

interface ChatAssistantViewProps {
  onCreditsUpdated: (credits: number) => void;
  onOpenDocument: (doc: DocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const STARTER_PROMPTS = [
  'Brainstorm 5 high-converting blog topics for a B2B SaaS product',
  'Give me 3 SEO title & meta description pairs for an AI writing platform',
  'Rewrite this paragraph to sound more executive and persuasive',
  'Translate a welcome email into Spanish and French',
];

export function ChatAssistantView({
  onCreditsUpdated,
  onOpenDocument,
  onNotify,
}: ChatAssistantViewProps) {
  const [threads, setThreads] = useState<ChatThreadRecord[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(
    async (threadId: number) => {
      setLoadingMessages(true);
      try {
        const res = await apiFetch<{ messages: ChatMessageRecord[] }>(
          `/api/chat/threads/${threadId}/messages`,
        );
        setMessages(res.messages);
      } catch (err: unknown) {
        onNotify('error', err instanceof Error ? err.message : 'Failed to load messages.');
      } finally {
        setLoadingMessages(false);
      }
    },
    [onNotify],
  );

  useEffect(() => {
    setLoadingThreads(true);
    apiFetch<{ threads: ChatThreadRecord[] }>('/api/chat/threads')
      .then((res) => {
        setThreads(res.threads);
        if (res.threads.length > 0) {
          setActiveThreadId(res.threads[0].id);
          void loadMessages(res.threads[0].id);
        }
      })
      .catch((err: unknown) => {
        onNotify('error', err instanceof Error ? err.message : 'Failed to load conversations.');
      })
      .finally(() => setLoadingThreads(false));
  }, [loadMessages, onNotify]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewThread = async () => {
    try {
      const res = await apiFetch<{ thread: ChatThreadRecord }>('/api/chat/threads', {
        method: 'POST',
        body: JSON.stringify({ title: 'New Writing Conversation' }),
      });
      setThreads((prev) => [res.thread, ...prev]);
      setActiveThreadId(res.thread.id);
      setMessages([]);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Could not create conversation.');
    }
  };

  const handleDeleteThread = async (id: number) => {
    try {
      await apiFetch(`/api/chat/threads/${id}`, { method: 'DELETE' });
      const remaining = threads.filter((t) => t.id !== id);
      setThreads(remaining);
      if (activeThreadId === id) {
        if (remaining.length > 0) {
          setActiveThreadId(remaining[0].id);
          void loadMessages(remaining[0].id);
        } else {
          setActiveThreadId(null);
          setMessages([]);
        }
      }
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    let targetThreadId = activeThreadId;
    if (!targetThreadId) {
      try {
        const created = await apiFetch<{ thread: ChatThreadRecord }>('/api/chat/threads', {
          method: 'POST',
          body: JSON.stringify({ title: trimmed.slice(0, 60) }),
        });
        setThreads((prev) => [created.thread, ...prev]);
        targetThreadId = created.thread.id;
        setActiveThreadId(targetThreadId);
      } catch (err: unknown) {
        onNotify('error', err instanceof Error ? err.message : 'Failed to start conversation.');
        return;
      }
    }

    setSending(true);
    setInput('');
    try {
      const res = await apiFetch<{
        userMessage: ChatMessageRecord;
        assistantMessage: ChatMessageRecord;
        creditsRemaining: number;
        threadTitle: string;
      }>(`/api/chat/threads/${targetThreadId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: trimmed }),
      });

      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setThreads((prev) =>
        prev.map((t) => (t.id === targetThreadId ? { ...t, title: res.threadTitle } : t)),
      );
      onCreditsUpdated(res.creditsRemaining);
    } catch (err: unknown) {
      setInput(trimmed);
      onNotify('error', err instanceof Error ? err.message : 'Assistant reply failed.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleSaveReplyAsDoc = async (content: string) => {
    try {
      const res = await apiFetch<{ document: DocumentRecord }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: `AI Chat Note — ${new Date().toLocaleDateString()}`,
          content: markdownToHtml(content),
          category: 'AI Chat',
          toolId: 'chat-assistant',
        }),
      });
      onOpenDocument(res.document);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Could not save document.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Writing Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Brainstorm ideas, improve drafts, translate copy, summarize text, and get SEO feedback.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNewThread}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-medium hover:from-violet-700 hover:to-blue-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Conversation</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[600px]">
        {/* Threads Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
            Saved Conversations
          </h2>

          {loadingThreads ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : threads.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              Start a conversation by typing below or clicking New Conversation.
            </p>
          ) : (
            <div className="space-y-1.5 overflow-y-auto max-h-[520px]">
              {threads.map((t) => {
                const active = t.id === activeThreadId;
                return (
                  <div
                    key={t.id}
                    className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs transition-colors ${
                      active
                        ? 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveThreadId(t.id);
                        void loadMessages(t.id);
                      }}
                      className="flex-1 text-left truncate flex items-center gap-2"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(t.id)}
                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 transition-opacity"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Chat Stream */}
        <div className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-[620px]">
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {loadingMessages ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-5">
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    How can I help with your writing today?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Ask for outlines, SEO reviews, translations, copy rewrites, or campaign ideas.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-violet-400 text-xs text-slate-700 dark:text-slate-300 transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {msg.content}
                  </div>
                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-3 mt-1.5 px-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(msg.content);
                          onNotify('success', 'Copied reply.');
                        }}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveReplyAsDoc(msg.content)}
                        className="inline-flex items-center gap-1 text-xs text-violet-600 dark:text-violet-400 hover:underline"
                      >
                        <FilePlus2 className="w-3 h-3" />
                        <span>Open in Editor</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-violet-600" />
                <span>WRITEGEN AI is drafting a reply...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask WRITEGEN AI to write, improve, summarize, or translate..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-medium hover:from-violet-700 hover:to-blue-700 disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
