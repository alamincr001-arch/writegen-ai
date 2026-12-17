import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Copy, FilePlus2, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { markdownToHtml } from '../lib/exportUtils.ts';
import type { DocumentRecord, GenerationRecord } from '../shared/types.ts';

interface HistoryViewProps {
  onOpenDocument: (doc: DocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function HistoryView({ onOpenDocument, onNotify }: HistoryViewProps) {
  const [items, setItems] = useState<GenerationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ history: GenerationRecord[] }>('/api/history')
      .then((res) => setItems(res.history))
      .catch((err: unknown) => {
        onNotify('error', err instanceof Error ? err.message : 'Failed to load history.');
      })
      .finally(() => setLoading(false));
  }, [onNotify]);

  const filtered = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.toLowerCase();
    return items.filter(
      (i) =>
        i.toolName.toLowerCase().includes(q) ||
        i.promptTopic.toLowerCase().includes(q) ||
        i.outputText.toLowerCase().includes(q),
    );
  }, [items, search]);

  const handleCopy = async (item: GenerationRecord) => {
    await navigator.clipboard.writeText(item.outputText);
    setCopiedId(item.id);
    onNotify('success', 'Copied generated content.');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleSaveAsDoc = async (item: GenerationRecord) => {
    try {
      const res = await apiFetch<{ document: DocumentRecord }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: `${item.toolName}: ${item.promptTopic.slice(0, 48)}`,
          content: markdownToHtml(item.outputText),
          category: item.category,
          toolId: item.toolId,
        }),
      });
      onOpenDocument(res.document);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save as document.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/history/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((i) => i.id !== id));
      onNotify('success', 'Removed history record.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to remove record.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Generation History
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Review every past AI output, copy snippets, or convert any draft into an editable document.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search history..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
          <Clock className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No generation history yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Generated drafts from AI Writer and Templates will be archived here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-violet-600 dark:text-violet-400">
                    {item.toolName} · {item.modelUsed}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {item.promptTopic}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>Copy</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAsDoc(item)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Open in Editor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                    aria-label="Delete history entry"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-4 leading-relaxed">
                {item.outputText}
              </p>

              <p className="text-xs text-slate-400 font-mono tabular-nums pt-2 border-t border-slate-100 dark:border-slate-800">
                {item.wordCount} words · {item.creditsUsed} credit{item.creditsUsed > 1 ? 's' : ''} ·{' '}
                {new Date(item.createdAt).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
