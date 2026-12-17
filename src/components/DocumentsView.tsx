import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CopyPlus,
  Edit3,
  FilePlus2,
  FileText,
  Loader2,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { DocumentRecord } from '../shared/types.ts';

interface DocumentsViewProps {
  favoritesOnly?: boolean;
  onOpenDocument: (doc: DocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function DocumentsView({
  favoritesOnly = false,
  onOpenDocument,
  onNotify,
}: DocumentsViewProps) {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameTitle, setRenameTitle] = useState('');

  const loadDocuments = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (favoritesOnly) params.set('favorites', 'true');
    apiFetch<{ documents: DocumentRecord[] }>(`/api/documents?${params.toString()}`)
      .then((res) => setDocs(res.documents))
      .catch((err: unknown) => {
        onNotify('error', err instanceof Error ? err.message : 'Failed to load documents.');
      })
      .finally(() => setLoading(false));
  }, [favoritesOnly, onNotify]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    docs.forEach((d) => set.add(d.category));
    return Array.from(set);
  }, [docs]);

  const filtered = useMemo(() => {
    return docs.filter((d) => {
      if (category !== 'All' && d.category !== category) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          d.title.toLowerCase().includes(q) ||
          d.plainText.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [docs, category, search]);

  const handleCreateBlank = async () => {
    setCreating(true);
    try {
      const res = await apiFetch<{ document: DocumentRecord }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Untitled Document',
          content: '<p>Start writing or use AI Editorial Actions above to generate content.</p>',
          category: 'General',
        }),
      });
      onOpenDocument(res.document);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Could not create document.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleFavorite = async (doc: DocumentRecord) => {
    try {
      const res = await apiFetch<{ document: DocumentRecord }>(`/api/documents/${doc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isFavorite: !doc.isFavorite }),
      });
      setDocs((prev) => {
        const updated = prev.map((d) => (d.id === doc.id ? res.document : d));
        return favoritesOnly ? updated.filter((d) => d.isFavorite) : updated;
      });
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update favorite.');
    }
  };

  const handleDuplicate = async (doc: DocumentRecord) => {
    try {
      const res = await apiFetch<{ document: DocumentRecord }>(
        `/api/documents/${doc.id}/duplicate`,
        { method: 'POST' },
      );
      setDocs((prev) => [res.document, ...prev]);
      onNotify('success', `Duplicated "${doc.title}".`);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Duplicate failed.');
    }
  };

  const handleDelete = async (doc: DocumentRecord) => {
    try {
      await apiFetch(`/api/documents/${doc.id}`, { method: 'DELETE' });
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      onNotify('success', `Deleted "${doc.title}".`);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleRenameSubmit = async (id: number) => {
    if (!renameTitle.trim()) {
      setRenamingId(null);
      return;
    }
    try {
      const res = await apiFetch<{ document: DocumentRecord }>(`/api/documents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: renameTitle.trim() }),
      });
      setDocs((prev) => prev.map((d) => (d.id === id ? res.document : d)));
      setRenamingId(null);
      onNotify('success', 'Document renamed.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Rename failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {favoritesOnly ? 'Favorite Documents' : 'Documents'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {favoritesOnly
              ? 'Your starred drafts and priority writing projects.'
              : 'Create, organize, rename, duplicate, and export your saved AI documents.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents..."
              className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            />
          </div>
          <button
            type="button"
            onClick={handleCreateBlank}
            disabled={creating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-medium hover:from-violet-700 hover:to-blue-700 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {creating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FilePlus2 className="w-4 h-4" />
            )}
            <span>New Document</span>
          </button>
        </div>
      </div>

      {categories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                category === cat
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
          <FileText className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {favoritesOnly ? 'No favorite documents yet' : 'No documents found'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {favoritesOnly
              ? 'Star any document to keep it pinned here.'
              : 'Create a blank document or save an AI draft to build your library.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
            >
              <div className="min-w-0 flex-1">
                {renamingId === doc.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={renameTitle}
                      onChange={(e) => setRenameTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRenameSubmit(doc.id);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      autoFocus
                      className="px-2.5 py-1 rounded-lg border border-violet-500 bg-white dark:bg-slate-950 text-sm w-full max-w-sm"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(doc.id)}
                      className="px-3 py-1 rounded-lg bg-violet-600 text-white text-xs font-medium"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="text-left group"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors truncate">
                      {doc.title}
                    </p>
                  </button>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {doc.category} · <span className="font-mono tabular-nums">{doc.wordCount}</span>{' '}
                  words · {doc.language} · Updated {new Date(doc.updatedAt).toLocaleDateString()}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenDocument(doc)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500"
                >
                  Open Editor
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleFavorite(doc)}
                  className="p-2 rounded-lg text-slate-400 hover:text-amber-500"
                  title="Favorite"
                  aria-label="Toggle favorite"
                >
                  <Star
                    className={`w-4 h-4 ${
                      doc.isFavorite ? 'text-amber-500 fill-amber-500' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(doc.id);
                    setRenameTitle(doc.title);
                  }}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  title="Rename"
                  aria-label="Rename document"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(doc)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  title="Duplicate"
                  aria-label="Duplicate document"
                >
                  <CopyPlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(doc)}
                  className="p-2 rounded-lg text-slate-400 hover:text-red-600"
                  title="Delete"
                  aria-label="Delete document"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
