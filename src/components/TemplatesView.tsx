import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { FilePlus2, Loader2, Search, Sparkles, Star, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { markdownToHtml } from '../lib/exportUtils.ts';
import { SUPPORTED_LANGUAGES, WRITING_TONES } from '../shared/catalog.ts';
import type { AppUser, DocumentRecord, TemplateCategory, WritingTemplate } from '../shared/types.ts';

interface TemplatesViewProps {
  user: AppUser;
  selectedTemplateFromDash?: WritingTemplate | null;
  onClearExternalTemplate: () => void;
  onCreditsUpdated: (credits: number) => void;
  onOpenInEditor: (doc: DocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const TEMPLATE_CATEGORIES: ('All' | TemplateCategory)[] = [
  'All',
  'Blogging',
  'SEO',
  'Marketing',
  'E-commerce',
  'Social Media',
  'Business',
  'Email',
  'Website Content',
  'Advertising',
];

export function TemplatesView({
  user,
  selectedTemplateFromDash,
  onClearExternalTemplate,
  onCreditsUpdated,
  onOpenInEditor,
  onNotify,
}: TemplatesViewProps) {
  const [templates, setTemplates] = useState<WritingTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | TemplateCategory>('All');
  const [activeTemplate, setActiveTemplate] = useState<WritingTemplate | null>(null);

  // Generator modal state
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [language, setLanguage] = useState(user.preferredLanguage || 'English');
  const [tone, setTone] = useState(user.preferredTone || 'Professional');
  const [generating, setGenerating] = useState(false);
  const [output, setOutput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ templates: WritingTemplate[] }>('/api/templates')
      .then((res) => setTemplates(res.templates))
      .catch((err: unknown) => {
        onNotify('error', err instanceof Error ? err.message : 'Failed to load templates.');
      })
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    if (selectedTemplateFromDash) {
      openTemplateModal(selectedTemplateFromDash);
      onClearExternalTemplate();
    }
  }, [selectedTemplateFromDash, onClearExternalTemplate]);

  const openTemplateModal = (tpl: WritingTemplate) => {
    setActiveTemplate(tpl);
    setOutput('');
    const initial: Record<string, string> = {};
    for (const f of tpl.fieldsJson || []) {
      initial[f.key] = '';
    }
    setFieldValues(initial);
  };

  const toggleFavorite = async (slug: string) => {
    try {
      const res = await apiFetch<{ isFavorite: boolean }>(`/api/templates/${slug}/favorite`, {
        method: 'POST',
      });
      setTemplates((prev) =>
        prev.map((t) => (t.slug === slug ? { ...t, isFavorite: res.isFavorite } : t)),
      );
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update favorite.');
    }
  };

  const filtered = useMemo(() => {
    return templates.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [templates, category, search]);

  const handleGenerateFromTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTemplate) return;
    const primaryTopic =
      Object.values(fieldValues)
        .map((v) => v.trim())
        .filter(Boolean)
        .join(' — ') || activeTemplate.name;

    setGenerating(true);
    try {
      const res = await apiFetch<{ output: string; creditsRemaining: number }>('/api/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          toolId: activeTemplate.slug,
          topic: primaryTopic,
          language,
          tone,
          length: 'Medium',
          variations: 1,
          customFields: fieldValues,
        }),
      });
      setOutput(res.output);
      onCreditsUpdated(res.creditsRemaining);
      onNotify('success', `Generated using ${activeTemplate.name}.`);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Template generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveOutputToDoc = async () => {
    if (!activeTemplate || !output.trim()) return;
    setSaving(true);
    try {
      const firstVal = Object.values(fieldValues).find((v) => v.trim()) || activeTemplate.name;
      const res = await apiFetch<{ document: DocumentRecord }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: `${activeTemplate.name}: ${firstVal.slice(0, 48)}`,
          content: markdownToHtml(output),
          category: activeTemplate.category,
          toolId: activeTemplate.slug,
          language,
          tone,
        }),
      });
      setActiveTemplate(null);
      onOpenInEditor(res.document);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save document.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Template Library
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Structured workflows across Blogging, SEO, E-Commerce, Social, Email, and Ads.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap gap-2">
        {TEMPLATE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              category === cat
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No templates match "{search || category}"
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('All');
            }}
            className="mt-3 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => (
            <div
              key={tpl.slug}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-violet-600 dark:text-violet-400">
                    {tpl.category}
                  </p>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(tpl.slug)}
                    className="text-slate-400 hover:text-amber-500 transition-colors"
                    aria-label={tpl.isFavorite ? 'Remove from favorites' : 'Save to favorites'}
                  >
                    <Star
                      className={`w-4 h-4 ${
                        tpl.isFavorite ? 'text-amber-500 fill-amber-500' : ''
                      }`}
                    />
                  </button>
                </div>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                  {tpl.name}
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {tpl.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openTemplateModal(tpl)}
                className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-violet-500 dark:hover:border-violet-500 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
              >
                Use Template
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Template Generator Modal */}
      {activeTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div>
                <p className="text-xs font-medium text-violet-600 dark:text-violet-400">
                  {activeTemplate.category}
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {activeTemplate.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTemplate(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close template"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleGenerateFromTemplate} className="space-y-4">
                {(activeTemplate.fieldsJson || []).map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {field.label} {field.required ? '*' : ''}
                    </label>
                    {field.type === 'textarea' ? (
                      <textarea
                        rows={3}
                        required={field.required}
                        value={fieldValues[field.key] || ''}
                        onChange={(e) =>
                          setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                      />
                    ) : (
                      <input
                        type="text"
                        required={field.required}
                        value={fieldValues[field.key] || ''}
                        onChange={(e) =>
                          setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                      />
                    )}
                  </div>
                ))}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Language
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Tone
                    </label>
                    <select
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                    >
                      {WRITING_TONES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={generating}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-medium hover:from-violet-700 hover:to-blue-700 disabled:opacity-60"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{generating ? 'Generating...' : 'Generate Content'}</span>
                </button>
              </form>

              <div className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 min-h-[300px]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-500">Generated Draft</span>
                  {output && (
                    <button
                      type="button"
                      onClick={handleSaveOutputToDoc}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium"
                    >
                      {saving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FilePlus2 className="w-3.5 h-3.5" />
                      )}
                      <span>Open in Editor</span>
                    </button>
                  )}
                </div>
                <textarea
                  value={output}
                  onChange={(e) => setOutput(e.target.value)}
                  placeholder="Generated template output will appear here..."
                  className="flex-1 w-full bg-transparent text-sm leading-relaxed text-slate-800 dark:text-slate-200 resize-none focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
