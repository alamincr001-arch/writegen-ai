import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  Layers,
  Mail,
  Megaphone,
  MessageSquare,
  PenTool,
  Search,
  Share2,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  ActivityLogRecord,
  AppUser,
  DocumentRecord,
  GenerationRecord,
  WritingTemplate,
} from '../shared/types.ts';

export type NavSection =
  | 'dashboard'
  | 'ai-writer'
  | 'ai-templates'
  | 'blog-writer'
  | 'seo-tools'
  | 'product-description'
  | 'social-media'
  | 'advertisement-copy'
  | 'email-writer'
  | 'documents'
  | 'favorites'
  | 'history'
  | 'chat-assistant'
  | 'settings'
  | 'help-center'
  | 'admin';

interface DashboardPayload {
  user: AppUser;
  stats: {
    totalDocuments: number;
    totalGenerations: number;
    totalWordsGenerated: number;
    totalCreditsUsed: number;
  };
  recentDocuments: DocumentRecord[];
  recentGenerations: GenerationRecord[];
  recentActivities: ActivityLogRecord[];
  favoriteTemplates: WritingTemplate[];
}

interface DashboardViewProps {
  user: AppUser;
  onNavigate: (section: NavSection, toolId?: string) => void;
  onOpenDocument: (doc: DocumentRecord) => void;
  onOpenTemplate: (template: WritingTemplate) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const QUICK_TOOLS: {
  id: NavSection;
  toolId?: string;
  label: string;
  desc: string;
  icon: typeof PenTool;
}[] = [
  {
    id: 'blog-writer',
    toolId: 'full-blog-writer',
    label: 'Full Blog Writer',
    desc: 'Long-form articles with H2/H3 structure',
    icon: BookOpen,
  },
  {
    id: 'seo-tools',
    toolId: 'keyword-article-writer',
    label: 'SEO Content Suite',
    desc: 'Titles, meta snippets & keyword copy',
    icon: Search,
  },
  {
    id: 'product-description',
    toolId: 'product-description-generator',
    label: 'E-Commerce Copy',
    desc: 'Product descriptions & Amazon bullets',
    icon: ShoppingBag,
  },
  {
    id: 'social-media',
    toolId: 'linkedin-post-generator',
    label: 'Social Media Writer',
    desc: 'LinkedIn, Instagram, YouTube & Facebook',
    icon: Share2,
  },
  {
    id: 'advertisement-copy',
    toolId: 'google-ads-headlines',
    label: 'Ad & Sales Copy',
    desc: 'Google Ads, Meta Ads & landing pages',
    icon: Megaphone,
  },
  {
    id: 'email-writer',
    toolId: 'professional-email',
    label: 'Email Composer',
    desc: 'Outreach, welcome & proposal emails',
    icon: Mail,
  },
];

export function DashboardView({
  user,
  onNavigate,
  onOpenDocument,
  onOpenTemplate,
  onNotify,
}: DashboardViewProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardPayload>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: unknown) => {
        if (active) {
          onNotify('error', err instanceof Error ? err.message : 'Unable to load dashboard.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  const creditsPct = Math.min(
    100,
    Math.round(((user.credits || 0) / Math.max(1, user.monthlyCreditsLimit || 50)) * 100),
  );

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Welcome back, {user.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {user.plan.charAt(0).toUpperCase() + user.plan.slice(1)} Workspace · Preferred tone:{' '}
            {user.preferredTone} · Default language: {user.preferredLanguage}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('chat-assistant')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-4 h-4" />
            <span>AI Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-writer')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white text-sm font-medium transition-all whitespace-nowrap shrink-0"
          >
            <PenTool className="w-4 h-4" />
            <span>New AI Draft</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Available AI Credits</span>
            <span className="font-mono tabular-nums">{creditsPct}%</span>
          </div>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {user.credits.toLocaleString()}{' '}
            <span className="text-sm font-normal text-slate-400">
              / {user.monthlyCreditsLimit.toLocaleString()}
            </span>
          </p>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-600 to-blue-600 transition-all"
              style={{ width: `${creditsPct}%` }}
            />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Saved Documents</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {loading ? '—' : (data?.stats.totalDocuments ?? 0).toLocaleString()}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Synced in PostgreSQL workspace
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Words Generated
          </p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {loading ? '—' : (data?.stats.totalWordsGenerated ?? 0).toLocaleString()}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Across {loading ? '—' : data?.stats.totalGenerations ?? 0} AI generations
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Credits Consumed
          </p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {loading ? '—' : (data?.stats.totalCreditsUsed ?? 0).toLocaleString()}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="mt-2 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
          >
            View plan & limits
          </button>
        </div>
      </div>

      {/* Quick Access Writing Tools */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Quick Access Writing Tools
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jump directly into specialized generators
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ai-templates')}
            className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline inline-flex items-center gap-1"
          >
            <span>Browse all templates</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {QUICK_TOOLS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id, item.toolId)}
                className="text-left p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-violet-400 dark:hover:border-violet-600 transition-colors group"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors" />
                </div>
                <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {item.label}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Documents & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Projects
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              All documents
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : (data?.recentDocuments.length ?? 0) === 0 ? (
            <div className="py-10 text-center">
              <FileText className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No saved documents yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Generate content in AI Writer and save it to your library.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ai-writer')}
                className="mt-4 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium"
              >
                Create First Document
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data!.recentDocuments.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenDocument(doc)}
                  className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {doc.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {doc.category} · <span className="font-mono tabular-nums">{doc.wordCount}</span> words ·{' '}
                      {new Date(doc.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-violet-600 dark:text-violet-400 shrink-0">
                    Open Editor
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Favorite Templates
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('ai-templates')}
                className="text-xs text-violet-600 dark:text-violet-400 hover:underline"
              >
                Explore
              </button>
            </div>
            {(data?.favoriteTemplates.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Star any template in the Template Library to pin it here.
              </p>
            ) : (
              <div className="space-y-2">
                {data!.favoriteTemplates.map((tpl) => (
                  <button
                    key={tpl.slug}
                    type="button"
                    onClick={() => onOpenTemplate(tpl)}
                    className="w-full text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-violet-400 transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {tpl.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{tpl.category}</p>
                    </div>
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
              Recent Activity
            </h2>
            {(data?.recentActivities.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your generation and document activity will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {data!.recentActivities.slice(0, 5).map((act) => (
                  <div key={act.id} className="text-xs">
                    <p className="font-medium text-slate-800 dark:text-slate-200">{act.action}</p>
                    <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {act.details} · {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent AI Outputs */}
      {(data?.recentGenerations.length ?? 0) > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Recent AI Generations
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              Full history
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data!.recentGenerations.slice(0, 3).map((gen) => (
              <div
                key={gen.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-medium text-violet-600 dark:text-violet-400">
                    {gen.toolName}
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white mt-1 line-clamp-1">
                    {gen.promptTopic}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-3">
                    {gen.outputText}
                  </p>
                </div>
                <div className="text-xs text-slate-400 font-mono tabular-nums pt-2 border-t border-slate-100 dark:border-slate-800">
                  {gen.wordCount} words · {gen.creditsUsed} credit{gen.creditsUsed > 1 ? 's' : ''}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
