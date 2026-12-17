import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BookOpen,
  Clock,
  FileText,
  HelpCircle,
  LayoutDashboard,
  Layers,
  Loader2,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  PenTool,
  Search,
  Settings,
  Share2,
  Shield,
  ShoppingBag,
  Star,
  Sun,
  X,
} from 'lucide-react';
import { auth, firebaseSignOut } from './lib/firebase.ts';
import { apiFetch, getMemorySessionToken, setMemorySessionToken } from './lib/api.ts';
import type { AppUser, DocumentRecord, WritingTemplate } from './shared/types.ts';
import { ToastStack, type ToastItem } from './components/Toast.tsx';
import { AuthView } from './components/AuthView.tsx';
import { DashboardView, type NavSection } from './components/DashboardView.tsx';
import { WritingStudioView } from './components/WritingStudioView.tsx';
import { TemplatesView } from './components/TemplatesView.tsx';
import { DocumentsView } from './components/DocumentsView.tsx';
import { DocumentEditorView } from './components/DocumentEditorView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { ChatAssistantView } from './components/ChatAssistantView.tsx';
import { SettingsBillingView } from './components/SettingsBillingView.tsx';
import { HelpCenterView } from './components/HelpCenterView.tsx';
import { AdminView } from './components/AdminView.tsx';

const SIDEBAR_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'ai-writer', label: 'AI Writer', icon: PenTool },
  { id: 'ai-templates', label: 'AI Templates', icon: Layers },
  { id: 'blog-writer', label: 'Blog Writer', icon: BookOpen },
  { id: 'seo-tools', label: 'SEO Tools', icon: Search },
  { id: 'product-description', label: 'Product Description', icon: ShoppingBag },
  { id: 'social-media', label: 'Social Media Writer', icon: Share2 },
  { id: 'advertisement-copy', label: 'Advertisement Copy', icon: Megaphone },
  { id: 'email-writer', label: 'Email Writer', icon: Mail },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'favorites', label: 'Favorites', icon: Star },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'chat-assistant', label: 'AI Chat Assistant', icon: MessageSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'help-center', label: 'Help Center', icon: HelpCircle },
];

export default function App() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('writegen_theme') === 'dark' ? 'dark' : 'light';
    }
    return 'light';
  });

  const [section, setSection] = useState<NavSection>('dashboard');
  const [activeToolId, setActiveToolId] = useState<string | undefined>(undefined);
  const [editingDocId, setEditingDocId] = useState<number | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<WritingTemplate | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('writegen_theme', theme);
    } catch {
      // Ignore storage failure
    }
  }, [theme]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const res = await apiFetch<{ user: AppUser }>('/api/auth/me');
          setUser(res.user);
          if (res.user.theme === 'dark' || res.user.theme === 'light') {
            setTheme(res.user.theme);
          }
        } catch {
          setUser(null);
        } finally {
          setAuthChecking(false);
        }
      } else {
        if (!getMemorySessionToken()) {
          setUser(null);
        }
        setAuthChecking(false);
      }
    });
    return () => unsub();
  }, []);

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      void apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ theme: next }),
      }).catch(() => {});
    }
  };

  const handleSignOut = async () => {
    setMemorySessionToken(null);
    await firebaseSignOut().catch(() => {});
    setUser(null);
    setEditingDocId(null);
    setSection('dashboard');
    notify('info', 'Signed out.');
  };

  const handleNavigate = (nextSection: NavSection, toolId?: string) => {
    setEditingDocId(null);
    setSection(nextSection);
    setActiveToolId(toolId);
    setMobileMenuOpen(false);
  };

  const handleOpenDocument = (doc: DocumentRecord) => {
    setEditingDocId(doc.id);
    setSection('documents');
    setMobileMenuOpen(false);
  };

  const handleOpenTemplate = (tpl: WritingTemplate) => {
    setEditingDocId(null);
    setPendingTemplate(tpl);
    setSection('ai-templates');
    setMobileMenuOpen(false);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-white dark:bg-slate-950 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-violet-600" />
        <p className="text-xs font-medium text-slate-500">Loading WRITEGEN AI workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthView
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onAuthenticated={(u) => {
            setUser(u);
            if (u.theme === 'dark' || u.theme === 'light') {
              setTheme(u.theme);
            }
          }}
          onNotify={notify}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const activeNavLabel =
    editingDocId !== null
      ? 'Document Editor'
      : section === 'admin'
        ? 'Admin Panel'
        : SIDEBAR_ITEMS.find((i) => i.id === section)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <img
            src="/src/assets/images/writegen_app_icon_1797482345662.jpg"
            alt="WRITEGEN AI logo"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-800"
          />
          <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
            WRITEGEN AI
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = editingDocId === null && section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {user.role === 'admin' && (
            <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-colors whitespace-nowrap ${
                  editingDocId === null && section === 'admin'
                    ? 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Admin Panel</span>
              </button>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 dark:text-white truncate">{user.name}</p>
            <p className="text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
            <p className="mt-1 font-mono tabular-nums text-violet-600 dark:text-violet-400">
              {user.credits.toLocaleString()} credits · {user.plan}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold">WRITEGEN AI</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = editingDocId === null && section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm ${
                      active
                        ? 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => handleNavigate('admin')}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-slate-600 dark:text-slate-400"
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Admin Panel</span>
                </button>
              )}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
              <span>WRITEGEN AI</span>
              <span className="mx-2">/</span>
              <span className="text-slate-900 dark:text-white font-semibold">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('settings')}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 hover:border-violet-400 whitespace-nowrap shrink-0"
            >
              <span>{user.credits.toLocaleString()} Credits</span>
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {editingDocId !== null ? (
            <DocumentEditorView
              documentId={editingDocId}
              onBack={() => setEditingDocId(null)}
              onCreditsUpdated={(credits) =>
                setUser((prev) => (prev ? { ...prev, credits } : prev))
              }
              onNotify={notify}
            />
          ) : section === 'dashboard' ? (
            <DashboardView
              user={user}
              onNavigate={handleNavigate}
              onOpenDocument={handleOpenDocument}
              onOpenTemplate={handleOpenTemplate}
              onNotify={notify}
            />
          ) : section === 'ai-templates' ? (
            <TemplatesView
              user={user}
              selectedTemplateFromDash={pendingTemplate}
              onClearExternalTemplate={() => setPendingTemplate(null)}
              onCreditsUpdated={(credits) =>
                setUser((prev) => (prev ? { ...prev, credits } : prev))
              }
              onOpenInEditor={handleOpenDocument}
              onNotify={notify}
            />
          ) : section === 'documents' || section === 'favorites' ? (
            <DocumentsView
              favoritesOnly={section === 'favorites'}
              onOpenDocument={handleOpenDocument}
              onNotify={notify}
            />
          ) : section === 'history' ? (
            <HistoryView onOpenDocument={handleOpenDocument} onNotify={notify} />
          ) : section === 'chat-assistant' ? (
            <ChatAssistantView
              onCreditsUpdated={(credits) =>
                setUser((prev) => (prev ? { ...prev, credits } : prev))
              }
              onOpenDocument={handleOpenDocument}
              onNotify={notify}
            />
          ) : section === 'settings' ? (
            <SettingsBillingView
              user={user}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              onUserUpdated={(updated) => setUser(updated)}
              onNotify={notify}
            />
          ) : section === 'help-center' ? (
            <HelpCenterView />
          ) : section === 'admin' && user.role === 'admin' ? (
            <AdminView onNotify={notify} />
          ) : (
            <WritingStudioView
              section={
                section as
                  | 'ai-writer'
                  | 'blog-writer'
                  | 'seo-tools'
                  | 'product-description'
                  | 'social-media'
                  | 'advertisement-copy'
                  | 'email-writer'
              }
              initialToolId={activeToolId}
              user={user}
              onCreditsUpdated={(credits) =>
                setUser((prev) => (prev ? { ...prev, credits } : prev))
              }
              onOpenInEditor={handleOpenDocument}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
