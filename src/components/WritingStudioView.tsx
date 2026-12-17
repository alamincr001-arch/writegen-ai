import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, FilePlus2, Loader2, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { markdownToHtml } from '../lib/exportUtils.ts';
import {
  CONTENT_LENGTHS,
  SUPPORTED_LANGUAGES,
  WRITING_TONES,
  WRITING_TOOLS,
} from '../shared/catalog.ts';
import type {
  AiModelRecord,
  AppUser,
  ContentLength,
  DocumentRecord,
  WritingTool,
} from '../shared/types.ts';

interface WritingStudioViewProps {
  section:
    | 'ai-writer'
    | 'blog-writer'
    | 'seo-tools'
    | 'product-description'
    | 'social-media'
    | 'advertisement-copy'
    | 'email-writer';
  initialToolId?: string;
  user: AppUser;
  onCreditsUpdated: (credits: number) => void;
  onOpenInEditor: (doc: DocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const SECTION_META: Record<
  WritingStudioViewProps['section'],
  { title: string; subtitle: string }
> = {
  'ai-writer': {
    title: 'AI Writer Studio',
    subtitle: 'All-purpose writing, rewriting, summarization, and business storytelling tools.',
  },
  'blog-writer': {
    title: 'Blog & Article Writer',
    subtitle: 'Generate titles, introductions, outlines, full articles, and conclusions.',
  },
  'seo-tools': {
    title: 'SEO Content Suite',
    subtitle: 'Craft search-optimized titles, meta descriptions, FAQs, and keyword articles.',
  },
  'product-description': {
    title: 'E-Commerce & Product Copy',
    subtitle: 'Turn specs into persuasive product descriptions, Amazon listings, and category copy.',
  },
  'social-media': {
    title: 'Social Media Writer',
    subtitle: 'Create engaging posts for LinkedIn, Instagram, Facebook, YouTube, and content calendars.',
  },
  'advertisement-copy': {
    title: 'Advertisement & Marketing Copy',
    subtitle: 'Write Google Ads, Meta Ads, sales copy, landing pages, CTAs, and brand slogans.',
  },
  'email-writer': {
    title: 'Email Composer',
    subtitle: 'Draft professional, marketing, promotional, welcome, follow-up, and proposal emails.',
  },
};

export function WritingStudioView({
  section,
  initialToolId,
  user,
  onCreditsUpdated,
  onOpenInEditor,
  onNotify,
}: WritingStudioViewProps) {
  const availableTools = useMemo(() => {
    if (section === 'ai-writer') {
      return WRITING_TOOLS;
    }
    return WRITING_TOOLS.filter((t) => t.sidebarSection === section);
  }, [section]);

  const [selectedToolId, setSelectedToolId] = useState<string>(
    initialToolId || availableTools[0]?.id || 'full-blog-writer',
  );
  const [models, setModels] = useState<AiModelRecord[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('gemini-4-hydrogen');

  const selectedTool: WritingTool = useMemo(
    () =>
      availableTools.find((t) => t.id === selectedToolId) ||
      availableTools[0] ||
      WRITING_TOOLS[0],
    [availableTools, selectedToolId],
  );

  // Form state
  const [topic, setTopic] = useState('');
  const [keywords, setKeywords] = useState('');
  const [language, setLanguage] = useState(user.preferredLanguage || 'English');
  const [tone, setTone] = useState(user.preferredTone || 'Professional');
  const [audience, setAudience] = useState('');
  const [length, setLength] = useState<ContentLength>(selectedTool.defaultLength);
  const [variations, setVariations] = useState<number>(1);
  const [instructions, setInstructions] = useState('');

  const [generating, setGenerating] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);
  const [output, setOutput] = useState('');
  const [lastModelUsed, setLastModelUsed] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialToolId && availableTools.some((t) => t.id === initialToolId)) {
      setSelectedToolId(initialToolId);
    } else if (!availableTools.some((t) => t.id === selectedToolId)) {
      setSelectedToolId(availableTools[0]?.id || WRITING_TOOLS[0].id);
    }
  }, [section, initialToolId, availableTools, selectedToolId]);

  useEffect(() => {
    setLength(selectedTool.defaultLength);
  }, [selectedTool]);

  useEffect(() => {
    apiFetch<{ models: AiModelRecord[] }>('/api/models')
      .then((res) => {
        setModels(res.models);
        const def = res.models.find((m) => m.isDefault) || res.models[0];
        if (def) setSelectedModelId(def.modelId);
      })
      .catch(() => {
        // Fallback to default model
      });
  }, []);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      onNotify('error', 'Please enter a topic or product description.');
      return;
    }

    setGenerating(true);
    try {
      const res = await apiFetch<{
        output: string;
        creditsRemaining: number;
        modelUsed: string;
      }>('/api/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          toolId: selectedTool.id,
          topic,
          keywords,
          language,
          tone,
          audience,
          length,
          variations,
          instructions,
          modelId: selectedModelId,
        }),
      });
      setOutput(res.output);
      setLastModelUsed(res.modelUsed);
      onCreditsUpdated(res.creditsRemaining);
      onNotify('success', 'Content generated successfully.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    onNotify('success', 'Copied to clipboard.');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveAndOpenEditor = async () => {
    if (!output.trim()) return;
    setSavingDoc(true);
    try {
      const title =
        topic.trim().length > 60
          ? `${selectedTool.name}: ${topic.trim().slice(0, 52)}...`
          : `${selectedTool.name}: ${topic.trim()}`;
      const html = markdownToHtml(output);
      const res = await apiFetch<{ document: DocumentRecord }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title,
          content: html,
          category: selectedTool.category,
          toolId: selectedTool.id,
          language,
          tone,
        }),
      });
      onNotify('success', 'Saved to Documents and opened in Editor.');
      onOpenInEditor(res.document);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save document.');
    } finally {
      setSavingDoc(false);
    }
  };

  const meta = SECTION_META[section];

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {meta.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{meta.subtitle}</p>
      </div>

      {/* Tool Selector Strip */}
      <div className="flex flex-wrap gap-2">
        {availableTools.map((tool) => {
          const active = tool.id === selectedTool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setSelectedToolId(tool.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-violet-600 text-white border-violet-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-violet-400'
              }`}
            >
              {tool.name}
            </button>
          );
        })}
      </div>

      {/* Two-Column Split: Generation Form & Output Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {selectedTool.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {selectedTool.description}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {selectedTool.topicLabel} *
            </label>
            <textarea
              required
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={selectedTool.topicPlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Keywords
              </label>
              <input
                type="text"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="e.g., SaaS, automation, ROI"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target Audience
              </label>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="e.g., B2B marketing leads"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Content Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Writing Tone
              </label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              >
                {WRITING_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Content Length
              </label>
              <select
                value={length}
                onChange={(e) => setLength(e.target.value as ContentLength)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              >
                {CONTENT_LENGTHS.map((len) => (
                  <option key={len.id} value={len.id}>
                    {len.label} ({len.wordsHint})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Variations
              </label>
              <select
                value={variations}
                onChange={(e) => setVariations(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              >
                <option value={1}>1 Variation</option>
                <option value={2}>2 Variations</option>
                <option value={3}>3 Variations</option>
              </select>
            </div>
          </div>

          {models.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                AI Model
              </label>
              <select
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              >
                {models.map((m) => (
                  <option key={m.modelId} value={m.modelId}>
                    {m.displayName} ({m.creditCost}x credit)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Additional Instructions (Optional)
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Mention pricing tiers, avoid jargon, include a CTA at the end..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            />
          </div>

          <button
            type="submit"
            disabled={generating}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white text-sm font-semibold transition-all disabled:opacity-60 shadow-sm"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{generating ? 'Generating Content...' : 'Generate Content'}</span>
          </button>
        </form>

        {/* Output Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[540px]">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Generated Output
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {output
                  ? `${output.trim().split(/\s+/).length} words · ${lastModelUsed || selectedModelId}`
                  : 'Fill out the parameters and click Generate Content'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!output}
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                disabled={!output || savingDoc}
                onClick={handleSaveAndOpenEditor}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                {savingDoc ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FilePlus2 className="w-3.5 h-3.5" />
                )}
                <span>Save & Edit Document</span>
              </button>
            </div>
          </div>

          <div className="p-6 flex-1 overflow-y-auto">
            {generating ? (
              <div className="space-y-3 py-8">
                <div className="h-4 w-2/3 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
                <div className="h-4 w-full bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
                <div className="h-4 w-5/6 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
                <div className="h-4 w-3/4 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
              </div>
            ) : output ? (
              <textarea
                value={output}
                onChange={(e) => setOutput(e.target.value)}
                rows={18}
                className="w-full h-full min-h-[420px] resize-y bg-transparent text-sm leading-relaxed text-slate-800 dark:text-slate-200 focus:outline-none"
              />
            ) : (
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center px-4">
                <Sparkles className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-3" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Ready to draft with {selectedTool.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  Customize language, tone, audience, and variations on the left. Generated drafts can
                  be edited inline or saved directly into the Rich Document Editor for PDF/DOCX export.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
