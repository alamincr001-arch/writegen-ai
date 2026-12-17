import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  Check,
  Copy,
  Download,
  Heading1,
  Heading2,
  History,
  Italic,
  Languages,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minimize2,
  Redo2,
  RefreshCw,
  Save,
  Star,
  Undo2,
  Wand2,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  exportAsDocx,
  exportAsMarkdown,
  exportAsPdf,
  exportAsTxt,
  htmlToPlainText,
  markdownToHtml,
} from '../lib/exportUtils.ts';
import { SUPPORTED_LANGUAGES } from '../shared/catalog.ts';
import type { DocumentRecord, DocumentVersionRecord } from '../shared/types.ts';

interface DocumentEditorViewProps {
  documentId: number;
  onBack: () => void;
  onCreditsUpdated: (credits: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

function sanitizeEditorHtml(html: string): string {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  parsed.querySelectorAll('script, iframe, object, embed, style').forEach((el) => el.remove());
  parsed.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.toLowerCase().trim();
      if (name.startsWith('on') || val.startsWith('javascript:') || val.startsWith('data:')) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return parsed.body.innerHTML;
}

export function DocumentEditorView({
  documentId,
  onBack,
  onCreditsUpdated,
  onNotify,
}: DocumentEditorViewProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);

  const [docRecord, setDocRecord] = useState<DocumentRecord | null>(null);
  const [versions, setVersions] = useState<DocumentVersionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [isFavorite, setIsFavorite] = useState(false);
  const [wordCount, setWordCount] = useState(0);

  const [autoSave, setAutoSave] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSavedText, setLastSavedText] = useState('Saved');
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [translateLang, setTranslateLang] = useState('Spanish');
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const dirtyRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<{ document: DocumentRecord; versions: DocumentVersionRecord[] }>(
      `/api/documents/${documentId}`,
    )
      .then((res) => {
        if (!active) return;
        setDocRecord(res.document);
        setVersions(res.versions);
        setTitle(res.document.title);
        setCategory(res.document.category);
        setIsFavorite(res.document.isFavorite);
        setWordCount(res.document.wordCount);
        setTimeout(() => {
          if (editorRef.current) {
            editorRef.current.innerHTML = sanitizeEditorHtml(res.document.content);
          }
        }, 0);
      })
      .catch((err: unknown) => {
        if (active) {
          onNotify('error', err instanceof Error ? err.message : 'Unable to open document.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [documentId, onNotify]);

  const updateWordCount = () => {
    if (!editorRef.current) return;
    const text = htmlToPlainText(editorRef.current.innerHTML);
    setWordCount(text ? text.split(/\s+/).length : 0);
  };

  const persistSave = async (saveVersion: boolean, changeNote?: string) => {
    if (!editorRef.current || !docRecord) return;
    setSaving(true);
    setLastSavedText('Saving...');
    try {
      const cleanHtml = sanitizeEditorHtml(editorRef.current.innerHTML);
      const res = await apiFetch<{ document: DocumentRecord }>(`/api/documents/${docRecord.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim() || 'Untitled Document',
          content: cleanHtml,
          category,
          isFavorite,
          saveVersion,
          changeNote,
        }),
      });
      setDocRecord(res.document);
      dirtyRef.current = false;
      setLastSavedText(
        `Saved at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      );
      if (saveVersion) {
        const refreshed = await apiFetch<{
          document: DocumentRecord;
          versions: DocumentVersionRecord[];
        }>(`/api/documents/${docRecord.id}`);
        setVersions(refreshed.versions);
        onNotify('success', 'Document revision saved.');
      }
    } catch (err: unknown) {
      setLastSavedText('Save failed');
      onNotify('error', err instanceof Error ? err.message : 'Failed to save document.');
    } finally {
      setSaving(false);
    }
  };

  // Debounced auto-save every 2.5 seconds after edit
  useEffect(() => {
    if (!autoSave || loading) return;
    const interval = setInterval(() => {
      if (dirtyRef.current && !saving) {
        void persistSave(false);
      }
    }, 2500);
    return () => clearInterval(interval);
  });

  const execCommand = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    dirtyRef.current = true;
    updateWordCount();
  };

  const handleToggleFavorite = async () => {
    const next = !isFavorite;
    setIsFavorite(next);
    if (!docRecord) return;
    try {
      await apiFetch(`/api/documents/${docRecord.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isFavorite: next }),
      });
      onNotify('success', next ? 'Added to Favorites.' : 'Removed from Favorites.');
    } catch (err: unknown) {
      setIsFavorite(!next);
      onNotify('error', err instanceof Error ? err.message : 'Failed to update favorite.');
    }
  };

  const handleAiAction = async (
    action: 'regenerate' | 'expand' | 'shorten' | 'rewrite' | 'translate',
  ) => {
    if (!editorRef.current) return;
    const plain = htmlToPlainText(editorRef.current.innerHTML);
    if (plain.length < 5) {
      onNotify('error', 'Add a bit more text before applying an AI editor action.');
      return;
    }

    setAiBusy(action);
    try {
      const res = await apiFetch<{ output: string; creditsRemaining: number }>(
        '/api/ai/transform',
        {
          method: 'POST',
          body: JSON.stringify({
            action,
            content: plain,
            targetLanguage: action === 'translate' ? translateLang : undefined,
          }),
        },
      );
      const nextHtml = sanitizeEditorHtml(markdownToHtml(res.output));
      editorRef.current.innerHTML = nextHtml;
      dirtyRef.current = true;
      updateWordCount();
      onCreditsUpdated(res.creditsRemaining);
      await persistSave(true, `AI ${action}`);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'AI editor action failed.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleRestoreVersion = (ver: DocumentVersionRecord) => {
    if (!editorRef.current) return;
    setTitle(ver.title);
    editorRef.current.innerHTML = sanitizeEditorHtml(ver.content);
    dirtyRef.current = true;
    updateWordCount();
    onNotify('info', 'Loaded revision into editor. Click Save Revision to persist.');
  };

  const handleCopy = async () => {
    if (!editorRef.current) return;
    await navigator.clipboard.writeText(htmlToPlainText(editorRef.current.innerHTML));
    setCopied(true);
    onNotify('success', 'Document text copied.');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExportDocx = async () => {
    if (!editorRef.current) return;
    setExportingDocx(true);
    try {
      await exportAsDocx(title || 'Untitled Document', editorRef.current.innerHTML);
      onNotify('success', 'Exported DOCX file.');
    } catch {
      onNotify('error', 'DOCX export failed.');
    } finally {
      setExportingDocx(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
      </div>
    );
  }

  if (!docRecord) {
    return (
      <div className="p-12 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">Document could not be loaded.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium"
        >
          Back to Documents
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 shrink-0"
            aria-label="Back to documents"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              dirtyRef.current = true;
            }}
            className="font-display text-lg sm:text-xl font-bold bg-transparent text-slate-900 dark:text-white focus:outline-none border-b border-transparent focus:border-violet-500 min-w-0 flex-1"
            placeholder="Document Title"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mr-1">
            {wordCount} words · {lastSavedText}
          </span>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSave}
              onChange={(e) => setAutoSave(e.target.checked)}
              className="accent-violet-600"
            />
            <span>Auto-save</span>
          </label>

          <button
            type="button"
            onClick={handleToggleFavorite}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
            aria-label="Toggle favorite"
          >
            <Star
              className={`w-4 h-4 ${
                isFavorite ? 'text-amber-500 fill-amber-500' : 'text-slate-400'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showHistory
                ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Revisions ({versions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => persistSave(true, 'Manual save')}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-medium hover:from-violet-700 hover:to-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save</span>
          </button>
        </div>
      </div>

      {/* Formatting + AI + Export Toolbar */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
        {/* Rich Text Controls */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => execCommand('bold')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Bold"
            aria-label="Bold"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCommand('italic')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Italic"
            aria-label="Italic"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCommand('formatBlock', 'h1')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Heading 1"
            aria-label="Heading 1"
          >
            <Heading1 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCommand('formatBlock', 'h2')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Heading 2"
            aria-label="Heading 2"
          >
            <Heading2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCommand('insertUnorderedList')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Bullet list"
            aria-label="Bullet list"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCommand('insertOrderedList')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Numbered list"
            aria-label="Numbered list"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <span className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1" />
          <button
            type="button"
            onClick={() => execCommand('justifyLeft')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Align Left"
            aria-label="Align Left"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCommand('justifyCenter')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Align Center"
            aria-label="Align Center"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCommand('justifyRight')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Align Right"
            aria-label="Align Right"
          >
            <AlignRight className="w-4 h-4" />
          </button>
          <span className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1" />
          <button
            type="button"
            onClick={() => execCommand('undo')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Undo"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCommand('redo')}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Redo"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Copy & Export Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={() =>
              editorRef.current && exportAsTxt(title || 'Document', editorRef.current.innerHTML)
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>TXT</span>
          </button>
          <button
            type="button"
            onClick={() =>
              editorRef.current &&
              exportAsMarkdown(title || 'Document', editorRef.current.innerHTML)
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>MD</span>
          </button>
          <button
            type="button"
            onClick={() =>
              editorRef.current && exportAsPdf(title || 'Document', editorRef.current.innerHTML)
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportDocx}
            disabled={exportingDocx}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>DOCX</span>
          </button>
        </div>
      </div>

      {/* AI Editorial Action Bar */}
      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400 mr-1">
          AI Editorial Actions:
        </span>
        <button
          type="button"
          disabled={aiBusy !== null}
          onClick={() => handleAiAction('regenerate')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium hover:border-violet-400 disabled:opacity-50"
        >
          {aiBusy === 'regenerate' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>Regenerate</span>
        </button>
        <button
          type="button"
          disabled={aiBusy !== null}
          onClick={() => handleAiAction('expand')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium hover:border-violet-400 disabled:opacity-50"
        >
          {aiBusy === 'expand' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
          <span>Expand</span>
        </button>
        <button
          type="button"
          disabled={aiBusy !== null}
          onClick={() => handleAiAction('shorten')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium hover:border-violet-400 disabled:opacity-50"
        >
          {aiBusy === 'shorten' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Minimize2 className="w-3.5 h-3.5" />
          )}
          <span>Shorten</span>
        </button>
        <button
          type="button"
          disabled={aiBusy !== null}
          onClick={() => handleAiAction('rewrite')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium hover:border-violet-400 disabled:opacity-50"
        >
          {aiBusy === 'rewrite' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Wand2 className="w-3.5 h-3.5" />
          )}
          <span>Rewrite</span>
        </button>

        <div className="flex items-center gap-1.5 ml-auto">
          <select
            value={translateLang}
            onChange={(e) => setTranslateLang(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            aria-label="Target translation language"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={aiBusy !== null}
            onClick={() => handleAiAction('translate')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-medium hover:bg-violet-700 disabled:opacity-50"
          >
            {aiBusy === 'translate' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Languages className="w-3.5 h-3.5" />
            )}
            <span>Translate</span>
          </button>
        </div>
      </div>

      {/* Main Editor Canvas + Optional Revision Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            showHistory ? 'lg:col-span-8' : 'lg:col-span-12'
          } rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10 min-h-[540px]`}
        >
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={() => {
              dirtyRef.current = true;
              updateWordCount();
            }}
            className="writegen-editor-content min-h-[460px] text-base text-slate-800 dark:text-slate-200 focus:outline-none max-w-3xl mx-auto"
          />
        </div>

        {showHistory && (
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Document Revision History
            </h3>
            {versions.length === 0 ? (
              <p className="text-xs text-slate-500">No saved revisions yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
                {versions.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                      {v.changeNote}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {v.wordCount} words · {new Date(v.createdAt).toLocaleString()}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleRestoreVersion(v)}
                      className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
                    >
                      Load this version
                    </button>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
