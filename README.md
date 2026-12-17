# WRITEGEN AI

**Your All-in-One AI Writing Assistant.**

WRITEGEN AI is a full-stack AI writing SaaS and Windows desktop platform featuring 45+ specialized writing tools, a searchable template library, a rich text document editor with TXT/Markdown/PDF/DOCX exports, persistent AI chat, subscription & credit management, and a role-based Admin Console.

---

## Architecture & Project Structure

- **Frontend (`/src`)**: React 19, TypeScript, Tailwind CSS v4, Vite, Lucide Icons
  - `src/components/AuthView.tsx` — Google Sign-In, Email/Password Registration, Login, Forgot Password, Reset Password
  - `src/components/DashboardView.tsx` — Credits meter, workspace KPIs, quick tools, recent documents, favorite templates, activity feed
  - `src/components/WritingStudioView.tsx` — 45+ tools across Blog, SEO, E-Commerce, Social Media, Ads/Marketing, Email, and Business
  - `src/components/TemplatesView.tsx` — Searchable 9-category template library with favorites
  - `src/components/DocumentEditorView.tsx` — Rich text editing, auto-save, revision history, AI Expand/Shorten/Rewrite/Translate, TXT/MD/PDF/DOCX export
  - `src/components/DocumentsView.tsx` & `HistoryView.tsx` — Full document & generation management
  - `src/components/ChatAssistantView.tsx` — Persistent multi-turn AI writing assistant
  - `src/components/SettingsBillingView.tsx` — Profile preferences, Light/Dark mode, and Plan comparison
  - `src/components/AdminView.tsx` — Role-gated admin panel for users, plans, credits, AI models, templates, and logs
- **Backend (`/server.ts`, `/src/services/aiService.ts`, `/src/middleware/auth.ts`)**: Node.js, Express, TypeScript, Zod validation, rate limiting
- **Database (`/src/db`)**: Cloud SQL PostgreSQL with Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`, `src/db/drizzle.config.ts`)
- **Desktop Application (`/desktop`)**: Electron + Electron Builder for Windows 10 & Windows 11 (`WRITEGEN-AI-Setup.exe` & `WRITEGEN-AI-Portable.exe`)

---

## Environment Variables & AI Key Configuration

Copy `.env.example` to `.env` for local development:

```bash
cp .env.example .env
```

- `GEMINI_API_KEY`: Server-side Gemini API key (automatically injected in AI Studio Secrets). Powers `gemini-4-hydrogen` and `gemini-3.5-flash-lite`.
- `OPENAI_API_KEY` *(optional)*: Set to enable OpenAI models (`gpt-4o`, `gpt-4o-mini`) via `AI_PROVIDER="openai"` or the Admin AI Model Console.
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`: PostgreSQL connection parameters (automatically provided in AI Studio Cloud SQL runtime).
- `STRIPE_SECRET_KEY` *(optional)*: Configure when connecting live Stripe subscription checkout.

> **Security**: API keys are accessed strictly on the backend (`server.ts` / `src/services/aiService.ts`) and are never exposed to client bundles.

---

## Running Locally (Web Application)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Push the PostgreSQL schema (when running against your own PostgreSQL instance):
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
3. Start development server (`http://localhost:3000`):
   ```bash
   npm run dev
   ```
4. Build production frontend bundle:
   ```bash
   npm run build
   npm start
   ```

---

## Building the Windows Desktop Application (`.exe`)

The `/desktop` workspace packages WRITEGEN AI as a native Windows 10 / Windows 11 application with context isolation, persistent login sessions, and auto-update support (`electron-updater`).

1. Navigate to `/desktop` and install Electron dependencies:
   ```bash
   cd desktop
   npm install
   ```
2. *(Optional)* Point the desktop shell to a custom backend URL via environment variable before launching:
   ```bash
   set WRITEGEN_SERVER_URL=https://your-deployed-writegen-url.run.app
   npm start
   ```
3. Build the Windows installers (`WRITEGEN-AI-Setup.exe` & `WRITEGEN-AI-Portable.exe`):
   ```bash
   npm run build:win
   ```
4. Generated installers are saved in `desktop/release/`:
   - `desktop/release/WRITEGEN-AI-Setup.exe` (NSIS Windows installer with Start Menu & Desktop shortcuts)
   - `desktop/release/WRITEGEN-AI-Portable.exe` (Standalone portable Windows executable)
