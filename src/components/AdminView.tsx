import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, Cpu, Layers, Loader2, Plus, Shield, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  ActivityLogRecord,
  AiModelRecord,
  AppUser,
  PlanTier,
  UserRole,
  WritingTemplate,
} from '../shared/types.ts';

interface AdminViewProps {
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type AdminTab = 'overview' | 'users' | 'models' | 'templates';

export function AdminView({ onNotify }: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);

  const [stats, setStats] = useState({
    totalUsers: 0,
    totalDocuments: 0,
    totalGenerations: 0,
    totalWordsGenerated: 0,
    totalCreditsConsumed: 0,
  });
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [modelsList, setModelsList] = useState<AiModelRecord[]>([]);
  const [templatesList, setTemplatesList] = useState<WritingTemplate[]>([]);

  // New template form
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState('Marketing');
  const [tplDesc, setTplDesc] = useState('');
  const [tplPrompt, setTplPrompt] = useState('');
  const [creatingTpl, setCreatingTpl] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, us, ms, ts] = await Promise.all([
        apiFetch<{ stats: typeof stats; recentActivity: ActivityLogRecord[] }>(
          '/api/admin/overview',
        ),
        apiFetch<{ users: AppUser[] }>('/api/admin/users'),
        apiFetch<{ models: AiModelRecord[] }>('/api/admin/models'),
        apiFetch<{ templates: WritingTemplate[] }>('/api/admin/templates'),
      ]);
      setStats(ov.stats);
      setActivityLogs(ov.recentActivity);
      setUsersList(us.users);
      setModelsList(ms.models);
      setTemplatesList(ts.templates);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUpdateUser = async (
    userId: number,
    patch: { role?: UserRole; plan?: PlanTier; credits?: number; monthlyCreditsLimit?: number },
  ) => {
    try {
      const res = await apiFetch<{ user: AppUser }>(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setUsersList((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      onNotify('success', `Updated ${res.user.email}.`);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'User update failed.');
    }
  };

  const handleUpdateModel = async (
    modelId: number,
    patch: { isEnabled?: boolean; creditCost?: number; isDefault?: boolean },
  ) => {
    try {
      await apiFetch(`/api/admin/models/${modelId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const ms = await apiFetch<{ models: AiModelRecord[] }>('/api/admin/models');
      setModelsList(ms.models);
      onNotify('success', 'AI model configuration updated.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update model.');
    }
  };

  const handleCreateTemplate = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingTpl(true);
    try {
      const res = await apiFetch<{ template: WritingTemplate }>('/api/admin/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: tplName,
          category: tplCategory,
          description: tplDesc,
          systemPrompt: tplPrompt,
        }),
      });
      setTemplatesList((prev) => [res.template, ...prev]);
      setTplName('');
      setTplDesc('');
      setTplPrompt('');
      onNotify('success', `Created template "${res.template.name}".`);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to create template.');
    } finally {
      setCreatingTpl(false);
    }
  };

  const handleToggleTemplateActive = async (tpl: WritingTemplate) => {
    if (!tpl.id) return;
    try {
      const res = await apiFetch<{ template: WritingTemplate }>(`/api/admin/templates/${tpl.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !tpl.isActive }),
      });
      setTemplatesList((prev) => prev.map((t) => (t.id === tpl.id ? res.template : t)));
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update template.');
    }
  };

  const handleDeleteTemplate = async (id: number) => {
    try {
      await apiFetch(`/api/admin/templates/${id}`, { method: 'DELETE' });
      setTemplatesList((prev) => prev.filter((t) => t.id !== id));
      onNotify('success', 'Template deleted.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-violet-600" />
            <span>Admin Control Console</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage workspace accounts, subscriptions, credit limits, AI models, templates, and activity.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'overview', label: 'Overview', icon: Activity },
              { id: 'users', label: 'Users & Plans', icon: Users },
              { id: 'models', label: 'AI Models', icon: Cpu },
              { id: 'templates', label: 'Templates', icon: Layers },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="p-12 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
        </div>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Registered Users', val: stats.totalUsers },
                  { label: 'Saved Documents', val: stats.totalDocuments },
                  { label: 'AI Generations', val: stats.totalGenerations },
                  { label: 'Words Generated', val: stats.totalWordsGenerated },
                  { label: 'Credits Consumed', val: stats.totalCreditsConsumed },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {card.label}
                    </p>
                    <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                      {card.val.toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    System Activity Feed
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
                      <tr>
                        <th className="py-3 px-4 font-medium">Action</th>
                        <th className="py-3 px-4 font-medium">User</th>
                        <th className="py-3 px-4 font-medium">Details</th>
                        <th className="py-3 px-4 font-medium text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activityLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                            {log.action}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {log.userEmail || 'System'}
                          </td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                            {log.details}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-medium">User</th>
                    <th className="py-3 px-4 font-medium">Role</th>
                    <th className="py-3 px-4 font-medium">Subscription Plan</th>
                    <th className="py-3 px-4 font-medium">Credits Balance</th>
                    <th className="py-3 px-4 font-medium">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{u.name}</p>
                        <p className="text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            void handleUpdateUser(u.id, { role: e.target.value as UserRole })
                          }
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.plan}
                          onChange={(e) => {
                            const nextPlan = e.target.value as PlanTier;
                            const limits: Record<PlanTier, number> = {
                              free: 50,
                              starter: 300,
                              pro: 1200,
                              business: 5000,
                            };
                            void handleUpdateUser(u.id, {
                              plan: nextPlan,
                              monthlyCreditsLimit: limits[nextPlan],
                              credits: Math.max(u.credits, limits[nextPlan]),
                            });
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="free">free</option>
                          <option value="starter">starter</option>
                          <option value="pro">pro</option>
                          <option value="business">business</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        {u.credits} / {u.monthlyCreditsLimit}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => void handleUpdateUser(u.id, { credits: u.credits + 100 })}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-violet-500 font-medium"
                        >
                          +100 Credits
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'models' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {modelsList.map((m) => (
                <div
                  key={m.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {m.displayName}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {m.modelId} · provider: {m.provider} · {m.isDefault ? 'Default Model' : 'Optional'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-xs text-slate-500 flex items-center gap-1.5">
                      <span>Cost:</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={m.creditCost}
                        onChange={(e) =>
                          void handleUpdateModel(m.id, { creditCost: Number(e.target.value) || 1 })
                        }
                        className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleUpdateModel(m.id, { isEnabled: !m.isEnabled })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        m.isEnabled
                          ? 'border-emerald-300 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {m.isEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                    {!m.isDefault && m.isEnabled && (
                      <button
                        type="button"
                        onClick={() => void handleUpdateModel(m.id, { isDefault: true })}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:border-violet-500"
                      >
                        Set Default
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'templates' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateTemplate}
                className="lg:col-span-5 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
              >
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-violet-600" />
                  <span>Add Custom Template</span>
                </h3>
                <input
                  type="text"
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Template Name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                />
                <select
                  value={tplCategory}
                  onChange={(e) => setTplCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                >
                  {[
                    'Blogging',
                    'SEO',
                    'Marketing',
                    'E-commerce',
                    'Social Media',
                    'Business',
                    'Email',
                    'Website Content',
                    'Advertising',
                  ].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={tplDesc}
                  onChange={(e) => setTplDesc(e.target.value)}
                  placeholder="Short description for template cards"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                />
                <textarea
                  rows={3}
                  required
                  value={tplPrompt}
                  onChange={(e) => setTplPrompt(e.target.value)}
                  placeholder="System prompt instructions for AI generation..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                />
                <button
                  type="submit"
                  disabled={creatingTpl}
                  className="w-full py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-medium disabled:opacity-60"
                >
                  {creatingTpl ? 'Creating...' : 'Create Template'}
                </button>
              </form>

              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                {templatesList.map((tpl) => (
                  <div key={tpl.slug} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {tpl.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {tpl.category} · {tpl.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleTemplateActive(tpl)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                          tpl.isActive
                            ? 'border-emerald-300 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-300 text-slate-500'
                        }`}
                      >
                        {tpl.isActive ? 'Active' : 'Hidden'}
                      </button>
                      {tpl.id && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteTemplate(tpl.id!)}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                          aria-label="Delete template"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
