import { useEffect, useState, type FormEvent } from 'react';
import { Check, CreditCard, KeyRound, Laptop, Loader2, Moon, Sun, User } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { SUPPORTED_LANGUAGES, WRITING_TONES } from '../shared/catalog.ts';
import type { AppUser, PlanDefinition } from '../shared/types.ts';

interface SettingsBillingViewProps {
  user: AppUser;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onUserUpdated: (user: AppUser) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function SettingsBillingView({
  user,
  theme,
  onToggleTheme,
  onUserUpdated,
  onNotify,
}: SettingsBillingViewProps) {
  const [name, setName] = useState(user.name);
  const [preferredLanguage, setPreferredLanguage] = useState(user.preferredLanguage);
  const [preferredTone, setPreferredTone] = useState(user.preferredTone);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [plans, setPlans] = useState<PlanDefinition[]>([]);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState('');

  useEffect(() => {
    apiFetch<{
      plans: PlanDefinition[];
      paymentGateway: { provider: string; configured: boolean };
    }>('/api/billing/plans')
      .then((res) => {
        setPlans(res.plans);
        setStripeConfigured(res.paymentGateway.configured);
      })
      .catch(() => {
        // Ignore if transient
      });
  }, []);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: AppUser }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          preferredLanguage,
          preferredTone,
          theme,
        }),
      });
      onUserUpdated(res.user);
      onNotify('success', 'Workspace preferences saved.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      onNotify('success', res.message);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSelectPlan = async (planId: string) => {
    setCheckoutNotice('');
    try {
      await apiFetch('/api/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId }),
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Configure STRIPE_SECRET_KEY to enable live subscription checkout.';
      setCheckoutNotice(msg);
      onNotify('info', msg);
    }
  };

  const desktopInfo = (window as unknown as {
    writegenDesktop?: { version?: string; platform?: string };
  }).writegenDesktop;

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Settings, Plans & Desktop Sync
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage your profile, default writing preferences, appearance, and subscription tier.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile & Writing Defaults */}
        <form
          onSubmit={handleSaveProfile}
          className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Profile & Default Preferences
            </h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Account Email
            </label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-sm text-slate-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default Language
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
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
                Default Tone
              </label>
              <select
                value={preferredTone}
                onChange={(e) => setPreferredTone(e.target.value)}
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

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme</span>
            </button>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-medium disabled:opacity-60"
            >
              {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Profile</span>
            </button>
          </div>
        </form>

        {/* Security & Windows Desktop Status */}
        <div className="space-y-6">
          <form
            onSubmit={handlePasswordChange}
            className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Account Password
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password (if set)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:border-violet-500 disabled:opacity-60"
            >
              {savingPassword ? 'Updating...' : 'Set / Update Password'}
            </button>
          </form>

          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Windows Desktop Application
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {desktopInfo
                ? `Running inside WRITEGEN AI Desktop v${desktopInfo.version || '1.0.0'} (${desktopInfo.platform || 'win32'}). Your session and documents sync directly with the cloud workspace.`
                : 'Package and install WRITEGEN AI for Windows 10 & Windows 11 using the included Electron Builder workspace (/desktop) to generate WRITEGEN-AI-Setup.exe and WRITEGEN-AI-Portable.exe.'}
            </p>
          </div>
        </div>
      </div>

      {/* Subscription Plans */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-violet-600" />
              <span>Subscription Plans & Monthly Credits</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current Plan: {user.plan.toUpperCase()} · {user.credits} / {user.monthlyCreditsLimit}{' '}
              credits remaining · Payment Gateway:{' '}
              {stripeConfigured ? 'Stripe Connected' : 'Configurable (Stripe env setup required)'}
            </p>
          </div>
        </div>

        {checkoutNotice && (
          <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200">
            {checkoutNotice}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {plans.map((plan) => {
            const isCurrent = plan.id === user.plan;
            return (
              <div
                key={plan.id}
                className={`p-6 rounded-2xl border bg-white dark:bg-slate-900 flex flex-col justify-between gap-5 ${
                  plan.badge
                    ? 'border-violet-500 dark:border-violet-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {plan.name}
                    </h3>
                    {plan.badge && (
                      <span className="text-xs font-medium text-violet-600 dark:text-violet-400">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{plan.tagline}</p>

                  <p className="mt-4 font-mono tabular-nums text-3xl font-bold text-slate-900 dark:text-white">
                    ${plan.monthlyPriceUsd}
                    <span className="text-xs font-normal text-slate-500"> / month</span>
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 mt-1">
                    {plan.monthlyCredits.toLocaleString()} credits ·{' '}
                    {plan.maxDocuments ? `${plan.maxDocuments} docs` : 'Unlimited docs'} ·{' '}
                    {plan.teamSeats} seat{plan.teamSeats > 1 ? 's' : ''}
                  </p>

                  <ul className="mt-4 space-y-2">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => handleSelectPlan(plan.id)}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors ${
                    isCurrent
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-default'
                      : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                  }`}
                >
                  {isCurrent ? 'Current Plan' : `Configure ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
