import { useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, Loader2, Mail, Moon, Sun, User } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';
import { apiFetch, setMemorySessionToken } from '../lib/api.ts';
import type { AppUser } from '../shared/types.ts';

interface AuthViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onAuthenticated: (user: AppUser) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthView({
  theme,
  onToggleTheme,
  onAuthenticated,
  onNotify,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setGoogleLoading(true);
    try {
      setMemorySessionToken(null);
      await signInWithGoogle();
      const res = await apiFetch<{ user: AppUser }>('/api/auth/me');
      onAuthenticated(res.user);
      onNotify('success', `Welcome back, ${res.user.name}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setErrorMsg(msg);
      onNotify('error', msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string; user: AppUser }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          },
          false,
        );
        setMemorySessionToken(res.token);
        onAuthenticated(res.user);
        onNotify('success', `Signed in as ${res.user.name}`);
      } else if (mode === 'register') {
        const res = await apiFetch<{ token: string; user: AppUser }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({ name, email, password }),
          },
          false,
        );
        setMemorySessionToken(res.token);
        onAuthenticated(res.user);
        onNotify('success', 'Account created! Welcome to WRITEGEN AI.');
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string }>(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ email }),
          },
          false,
        );
        setInfoMsg(res.message);
      } else if (mode === 'reset') {
        const res = await apiFetch<{ message: string }>(
          '/api/auth/reset-password',
          {
            method: 'POST',
            body: JSON.stringify({ token: resetToken, newPassword: password }),
          },
          false,
        );
        setInfoMsg(res.message);
        setMode('login');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication request failed.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="h-16 border-b border-slate-200 dark:border-slate-800 px-6 lg:px-10 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <img
            src="/src/assets/images/writegen_app_icon_1797482345662.jpg"
            alt="WRITEGEN AI mark"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-800"
          />
          <span className="font-display text-lg font-bold tracking-tight">WRITEGEN AI</span>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
          <span className="whitespace-nowrap shrink-0">45+ Writing Tools</span>
          <span className="whitespace-nowrap shrink-0">Rich Document Editor</span>
          <span className="whitespace-nowrap shrink-0">Windows Desktop App</span>
        </nav>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </header>

      <main className="flex-1 grid lg:grid-cols-2 items-stretch">
        {/* Left: Brand & Editorial Showcase */}
        <div className="hidden lg:flex flex-col justify-between p-12 bg-slate-50 dark:bg-slate-900/50 border-r border-slate-200 dark:border-slate-800">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-violet-600 dark:text-violet-400 mb-3">
              WRITEGEN AI Studio
            </p>
            <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              Your All-in-One AI Writing Assistant.
            </h1>
            <p className="mt-4 text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Draft SEO articles, high-converting product descriptions, ad campaigns, and executive
              emails in 10 languages — synced across your browser and Windows desktop workspace.
            </p>
          </div>

          <div className="my-8 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <img
              src="/src/assets/images/writegen_studio_hero_1797482345724.jpg"
              alt="WRITEGEN AI studio workspace desk"
              referrerPolicy="no-referrer"
              className="w-full h-72 object-cover"
            />
          </div>

          <div className="grid grid-cols-3 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">45+</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Specialized AI tools</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">10</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Content languages</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">4</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Export formats (PDF/DOCX)</p>
            </div>
          </div>
        </div>

        {/* Right: Auth Card */}
        <div className="flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {mode === 'login' && 'Sign in to your workspace'}
                {mode === 'register' && 'Create your WRITEGEN AI account'}
                {mode === 'forgot' && 'Reset your password'}
                {mode === 'reset' && 'Enter password reset token'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                {mode === 'login' && 'Access your documents, templates, and AI writing studio.'}
                {mode === 'register' && 'Start with 50 free monthly AI writing credits.'}
                {mode === 'forgot' && 'Enter your account email to request a password reset.'}
                {mode === 'reset' && 'Provide your reset token and choose a new password.'}
              </p>
            </div>

            {(mode === 'login' || mode === 'register') && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading || loading}
                  className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60"
                >
                  {googleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                  )}
                  <span>Continue with Google</span>
                </button>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                  <span className="shrink mx-3 text-xs text-slate-400">or with email</span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                </div>
              </>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 text-xs text-blue-700 dark:text-blue-300">
                {infoMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    />
                  </div>
                </div>
              )}

              {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    />
                  </div>
                </div>
              )}

              {mode === 'reset' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Reset Token
                  </label>
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste your password reset token"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                  />
                </div>
              )}

              {(mode === 'login' || mode === 'register' || mode === 'reset') && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {mode === 'reset' ? 'New Password' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setErrorMsg('');
                          setInfoMsg('');
                        }}
                        className="text-xs text-violet-600 dark:text-violet-400 hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={mode === 'login' ? 1 : 8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'login' ? 'Enter your password' : 'Minimum 8 characters'}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white text-sm font-medium transition-all disabled:opacity-60 shadow-sm"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {mode === 'login' && 'Sign In'}
                  {mode === 'register' && 'Create Account'}
                  {mode === 'forgot' && 'Send Reset Instructions'}
                  {mode === 'reset' && 'Update Password'}
                </span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="pt-2 text-center text-xs text-slate-600 dark:text-slate-400 space-y-2">
              {mode === 'login' && (
                <p>
                  New to WRITEGEN AI?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg('');
                    }}
                    className="font-medium text-violet-600 dark:text-violet-400 hover:underline"
                  >
                    Create an account
                  </button>
                </p>
              )}
              {mode === 'register' && (
                <p>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                    }}
                    className="font-medium text-violet-600 dark:text-violet-400 hover:underline"
                  >
                    Sign in
                  </button>
                </p>
              )}
              {(mode === 'forgot' || mode === 'reset') && (
                <div className="flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                    }}
                    className="font-medium text-violet-600 dark:text-violet-400 hover:underline"
                  >
                    Back to Sign In
                  </button>
                  {mode === 'forgot' && (
                    <button
                      type="button"
                      onClick={() => setMode('reset')}
                      className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
                    >
                      Have a reset token?
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
