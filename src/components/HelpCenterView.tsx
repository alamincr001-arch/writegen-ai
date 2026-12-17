import { useMemo, useState } from 'react';
import { BookOpen, Laptop, Search, ShieldCheck, Terminal } from 'lucide-react';

const HELP_ARTICLES = [
  {
    id: 'getting-started',
    category: 'Getting Started',
    title: 'How AI credits and generation variations work',
    body: 'Each generation deducts credits based on the selected tool complexity, AI model multiplier, and number of variations requested (1–3). Editor actions (Expand, Shorten, Rewrite, Translate) and AI Chat turns use 1 credit each.',
  },
  {
    id: 'rich-editor',
    category: 'Document Editor & Exports',
    title: 'Editing, auto-saving, and exporting to PDF, DOCX, Markdown, and TXT',
    body: 'Any generated output can be saved directly to your PostgreSQL document library and opened in the Rich Document Editor. Enable Auto-save for continuous background drafts, inspect Revision History snapshots, or export formatted files as .txt, .md, .pdf, or .docx.',
  },
  {
    id: 'ai-models',
    category: 'AI Models & Configuration',
    title: 'Configuring Gemini and OpenAI models on the backend',
    body: 'API keys are never exposed in browser code. Set GEMINI_API_KEY in server environment secrets for Gemini 4 Hydrogen / Gemini 3.5 Flash Lite, and optionally add OPENAI_API_KEY to enable GPT-4o / GPT-4o Mini in the Admin Model Console.',
  },
  {
    id: 'windows-desktop',
    category: 'Windows Desktop App',
    title: 'Building & installing WRITEGEN AI on Windows 10 / 11 (.exe)',
    body: 'The /desktop directory contains the standalone Electron application with context isolation, preload IPC bridge, native window controls, persistent login sessions, and auto-updater hooks. Run `npm install` and `npm run build:win` inside /desktop to produce WRITEGEN-AI-Setup.exe and WRITEGEN-AI-Portable.exe.',
  },
  {
    id: 'stripe-billing',
    category: 'Billing & Subscriptions',
    title: 'Connecting live Stripe subscriptions',
    body: 'Set STRIPE_SECRET_KEY and plan Price IDs in your backend environment variables to activate live checkout. Administrators can also upgrade user plans and allocate monthly credits directly from the Admin Panel.',
  },
];

export function HelpCenterView() {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    if (!search.trim()) return HELP_ARTICLES;
    const q = search.toLowerCase();
    return HELP_ARTICLES.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.body.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q),
    );
  }, [search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Help Center & Documentation
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Guides for AI writing workflows, exports, model configuration, and the Windows desktop app.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search help articles..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>
      </div>

      {/* Windows Desktop Quick Build Card */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-3">
        <div className="flex items-center gap-2">
          <Laptop className="w-5 h-5 text-violet-600 dark:text-violet-400" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Windows Desktop Installer Guide (Windows 10 & 11)
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Build standalone installers (<code className="font-mono">WRITEGEN-AI-Setup.exe</code> and{' '}
          <code className="font-mono">WRITEGEN-AI-Portable.exe</code>) connected to your live
          backend URL:
        </p>
        <div className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto space-y-1">
          <p># 1. Install desktop dependencies and build Windows installers</p>
          <p>cd desktop && npm install && npm run build:win</p>
          <p># Outputs appear in desktop/release/: WRITEGEN-AI-Setup.exe & WRITEGEN-AI-Portable.exe</p>
        </div>
      </div>

      {/* Knowledge Base Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((article) => (
          <article
            key={article.id}
            className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
          >
            <p className="text-xs font-medium text-violet-600 dark:text-violet-400">
              {article.category}
            </p>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {article.title}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {article.body}
            </p>
          </article>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-semibold text-slate-900 dark:text-white">Server-Side Security</p>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              AI keys stay strictly on the Express backend with rate limiting and token verification.
            </p>
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start gap-3">
          <BookOpen className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-semibold text-slate-900 dark:text-white">Cloud SQL PostgreSQL</p>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Documents, revision snapshots, chat threads, and usage metrics persist reliably.
            </p>
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start gap-3">
          <Terminal className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-semibold text-slate-900 dark:text-white">Multi-Provider Ready</p>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Runs out of the box with Gemini and supports optional OpenAI model routing.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
