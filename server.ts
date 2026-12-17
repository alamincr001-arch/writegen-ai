import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  activityLogs,
  aiModels,
  chatMessages,
  chatThreads,
  documentVersions,
  documents,
  favoriteTemplates,
  generations,
  passwordResets,
  templates,
  users,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import {
  hashPassword,
  hashResetToken,
  signLocalToken,
  verifyPassword,
} from './src/lib/auth-tokens.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { generateAiChatReply, generateAiContent } from './src/services/aiService.ts';
import { PRICING_PLANS, WRITING_TOOLS } from './src/shared/catalog.ts';

const PORT = 3000;
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a few minutes.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Generation rate limit reached. Please pause briefly before generating again.' },
});

function sanitizeUser(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    uid: user.uid,
    email: user.email,
    name: user.name,
    role: user.role,
    plan: user.plan,
    credits: user.credits,
    monthlyCreditsLimit: user.monthlyCreditsLimit,
    preferredLanguage: user.preferredLanguage,
    preferredTone: user.preferredTone,
    theme: user.theme,
    createdAt: user.createdAt,
  };
}

function countWords(text: string): number {
  const cleaned = text.replace(/<[^>]+>/g, ' ').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h1|h2|h3|li|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();
}

async function logActivity(
  userId: number | null,
  userEmail: string | null,
  action: string,
  details: string,
): Promise<void> {
  try {
    await db.insert(activityLogs).values({
      userId,
      userEmail,
      action,
      details,
    });
  } catch (err) {
    console.error('Activity log write failed:', err);
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'writegen-ai', version: '1.0.0' });
});

// ================= AUTHENTICATION =================

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
});

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const totalRes = await db.select({ count: sql<number>`count(*)::int` }).from(users);
    const isFirstUser = (totalRes[0]?.count ?? 0) === 0;
    const initialAdminEmail = (process.env['INITIAL_ADMIN_EMAIL'] || 'alamincr001@gmail.com').toLowerCase();
    const isAdmin = isFirstUser || email === initialAdminEmail;

    const uid = `local_${crypto.randomUUID()}`;
    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        name: parsed.data.name,
        passwordHash: hashPassword(parsed.data.password),
        role: isAdmin ? 'admin' : 'user',
        plan: isAdmin ? 'pro' : 'free',
        credits: isAdmin ? 1200 : 50,
        monthlyCreditsLimit: isAdmin ? 1200 : 50,
      })
      .returning();

    const user = inserted[0];
    const token = signLocalToken(user.uid, user.email);
    await logActivity(user.id, user.email, 'Account Registered', 'New workspace account created');
    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (found.length === 0 || !found[0].passwordHash) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const valid = verifyPassword(parsed.data.password, found[0].passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = found[0];
    const token = signLocalToken(user.uid, user.email);
    await logActivity(user.id, user.email, 'User Sign-In', 'Signed in with email credentials');
    res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (found.length > 0 && found[0].passwordHash) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = hashResetToken(rawToken);
      const expiresAt = new Date(Date.now() + 1000 * 60 * 30);
      await db.insert(passwordResets).values({
        email,
        tokenHash,
        expiresAt,
      });
      await logActivity(found[0].id, email, 'Password Reset Requested', 'Password reset token generated');
    }

    res.json({
      message:
        'If an email/password account exists for that address, password reset instructions have been processed. Google Sign-In users manage passwords through Google Account settings.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

const resetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(128),
});

app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid reset token and password (min 8 chars) required.' });
      return;
    }

    const tokenHash = hashResetToken(parsed.data.token);
    const matches = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.tokenHash, tokenHash), eq(passwordResets.used, false)))
      .limit(1);

    if (matches.length === 0 || matches[0].expiresAt < new Date()) {
      res.status(400).json({ error: 'Reset token is invalid or has expired.' });
      return;
    }

    const resetRow = matches[0];
    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword), updatedAt: new Date() })
      .where(eq(users.email, resetRow.email));

    await db
      .update(passwordResets)
      .set({ used: true })
      .where(eq(passwordResets.id, resetRow.id));

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  await ensureDatabaseSeeded();
  res.json({ user: sanitizeUser(req.dbUser!) });
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  preferredLanguage: z.string().trim().min(2).max(40).optional(),
  preferredTone: z.string().trim().min(2).max(40).optional(),
  theme: z.enum(['light', 'dark']).optional(),
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile settings.' });
      return;
    }

    const user = req.dbUser!;
    const updated = await db
      .update(users)
      .set({
        ...(parsed.data.name ? { name: parsed.data.name } : {}),
        ...(parsed.data.preferredLanguage ? { preferredLanguage: parsed.data.preferredLanguage } : {}),
        ...(parsed.data.preferredTone ? { preferredTone: parsed.data.preferredTone } : {}),
        ...(parsed.data.theme ? { theme: parsed.data.theme } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    res.json({ user: sanitizeUser(updated[0]) });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Failed to save profile settings.' });
  }
});

app.post('/api/profile/password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const user = req.dbUser!;
    if (user.passwordHash) {
      if (!currentPassword || !verifyPassword(currentPassword, user.passwordHash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    await logActivity(user.id, user.email, 'Password Updated', 'User updated account password');
    res.json({ message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Password change failed:', error);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

// ================= DASHBOARD & MODELS =================

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const user = req.dbUser!;

    const [
      userDocs,
      recentGens,
      recentLogs,
      favTemplateRows,
      allActiveTemplates,
      docCountRow,
      genStatsRow,
    ] = await Promise.all([
      db
        .select()
        .from(documents)
        .where(eq(documents.userId, user.id))
        .orderBy(desc(documents.updatedAt))
        .limit(5),
      db
        .select()
        .from(generations)
        .where(eq(generations.userId, user.id))
        .orderBy(desc(generations.createdAt))
        .limit(6),
      db
        .select()
        .from(activityLogs)
        .where(eq(activityLogs.userId, user.id))
        .orderBy(desc(activityLogs.createdAt))
        .limit(8),
      db
        .select()
        .from(favoriteTemplates)
        .where(eq(favoriteTemplates.userId, user.id)),
      db.select().from(templates).where(eq(templates.isActive, true)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(documents)
        .where(eq(documents.userId, user.id)),
      db
        .select({
          totalGenerations: sql<number>`count(*)::int`,
          totalWords: sql<number>`coalesce(sum(${generations.wordCount}), 0)::int`,
          totalCreditsUsed: sql<number>`coalesce(sum(${generations.creditsUsed}), 0)::int`,
        })
        .from(generations)
        .where(eq(generations.userId, user.id)),
    ]);

    const favSlugs = new Set(favTemplateRows.map((f) => f.templateSlug));
    const favoriteTemplatesList = allActiveTemplates.filter((t) => favSlugs.has(t.slug));

    res.json({
      user: sanitizeUser(user),
      stats: {
        totalDocuments: docCountRow[0]?.count ?? 0,
        totalGenerations: genStatsRow[0]?.totalGenerations ?? 0,
        totalWordsGenerated: genStatsRow[0]?.totalWords ?? 0,
        totalCreditsUsed: genStatsRow[0]?.totalCreditsUsed ?? 0,
      },
      recentDocuments: userDocs,
      recentGenerations: recentGens,
      recentActivities: recentLogs,
      favoriteTemplates: favoriteTemplatesList,
    });
  } catch (error) {
    console.error('Dashboard fetch error:', error);
    res.status(500).json({ error: 'Failed to load dashboard data.' });
  }
});

app.get('/api/models', requireAuth, async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const models = await db
      .select()
      .from(aiModels)
      .where(eq(aiModels.isEnabled, true));
    res.json({ models });
  } catch (error) {
    console.error('Models fetch error:', error);
    res.status(500).json({ error: 'Failed to load AI models.' });
  }
});

// ================= AI CONTENT GENERATION =================

const generateSchema = z.object({
  toolId: z.string().min(1).max(100),
  topic: z.string().trim().min(2, 'Please provide a topic or product description.').max(6000),
  keywords: z.string().trim().max(500).optional().default(''),
  language: z.string().trim().min(2).max(50).optional().default('English'),
  tone: z.string().trim().min(2).max(50).optional().default('Professional'),
  audience: z.string().trim().max(300).optional().default(''),
  length: z.enum(['Short', 'Medium', 'Long', 'Comprehensive']).optional().default('Medium'),
  variations: z.number().int().min(1).max(3).optional().default(1),
  instructions: z.string().trim().max(2000).optional().default(''),
  modelId: z.string().trim().max(100).optional(),
  customFields: z.record(z.string(), z.string()).optional(),
});

app.post('/api/ai/generate', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const parsed = generateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid generation parameters.' });
      return;
    }

    const user = req.dbUser!;
    const data = parsed.data;

    // Resolve tool or template
    const tool = WRITING_TOOLS.find((t) => t.id === data.toolId);
    let toolName = tool?.name ?? '';
    let category = tool?.category ?? 'Templates';
    let systemPrompt = tool?.systemPrompt ?? '';
    let baseCost = tool?.creditCost ?? 1;

    if (!tool) {
      const tplRows = await db
        .select()
        .from(templates)
        .where(eq(templates.slug, data.toolId))
        .limit(1);
      if (tplRows.length === 0) {
        res.status(404).json({ error: 'Selected writing tool or template was not found.' });
        return;
      }
      toolName = tplRows[0].name;
      category = tplRows[0].category;
      systemPrompt = tplRows[0].systemPrompt;
      baseCost = 1;
    }

    // Resolve AI model
    const enabledModels = await db
      .select()
      .from(aiModels)
      .where(eq(aiModels.isEnabled, true));
    const chosenModel =
      enabledModels.find((m) => m.modelId === data.modelId) ||
      enabledModels.find((m) => m.isDefault) ||
      enabledModels[0];

    const modelId = chosenModel?.modelId || 'gemini-4-hydrogen';
    const provider = (chosenModel?.provider as 'gemini' | 'openai') || 'gemini';
    const modelCost = chosenModel?.creditCost ?? 1;
    const totalCreditCost = Math.max(1, baseCost * modelCost * data.variations);

    if (user.credits < totalCreditCost) {
      res.status(402).json({
        error: `Insufficient AI credits. This request needs ${totalCreditCost} credit(s), and you have ${user.credits} remaining.`,
      });
      return;
    }

    const lengthGuide: Record<string, string> = {
      Short: 'approximately 120-220 words, concise and punchy',
      Medium: 'approximately 350-550 words, balanced depth',
      Long: 'approximately 800-1,100 words, thorough with clear sections',
      Comprehensive: 'approximately 1,400-2,000 words, deep and comprehensive',
    };

    const customContext = data.customFields
      ? Object.entries(data.customFields)
          .filter(([, v]) => v.trim().length > 0)
          .map(([k, v]) => `- ${k}: ${v}`)
          .join('\n')
      : '';

    const userPrompt = [
      `Task: ${toolName}`,
      `Primary Topic / Input: ${data.topic}`,
      customContext ? `Additional Structured Inputs:\n${customContext}` : '',
      data.keywords ? `Target Keywords: ${data.keywords}` : '',
      `Output Language: ${data.language}`,
      `Writing Tone: ${data.tone}`,
      data.audience ? `Target Audience: ${data.audience}` : '',
      `Desired Length: ${lengthGuide[data.length]}`,
      data.variations > 1
        ? `Generate ${data.variations} distinct variations separated clearly by "--- VARIATION X ---".`
        : 'Generate 1 polished, ready-to-publish piece.',
      data.instructions ? `Extra Instructions: ${data.instructions}` : '',
      'Format output cleanly using Markdown headings/lists where helpful without meta-commentary about being an AI.',
    ]
      .filter(Boolean)
      .join('\n');

    const aiResult = await generateAiContent({
      prompt: userPrompt,
      systemInstruction: `${systemPrompt} Always write strictly in ${data.language} with a ${data.tone} tone.`,
      modelId,
      provider,
    });

    const wordCount = countWords(aiResult.text);

    // Atomic credit deduction preventing negative balance
    const updatedUserRows = await db
      .update(users)
      .set({
        credits: sql`${users.credits} - ${totalCreditCost}`,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, user.id), sql`${users.credits} >= ${totalCreditCost}`))
      .returning();

    if (updatedUserRows.length === 0) {
      res.status(402).json({ error: 'Insufficient AI credits.' });
      return;
    }

    const genInserted = await db
      .insert(generations)
      .values({
        userId: user.id,
        toolId: data.toolId,
        toolName,
        category,
        promptTopic: data.topic.slice(0, 300),
        parametersJson: {
          keywords: data.keywords,
          language: data.language,
          tone: data.tone,
          audience: data.audience,
          length: data.length,
          variations: data.variations,
        },
        outputText: aiResult.text,
        modelUsed: aiResult.modelUsed,
        creditsUsed: totalCreditCost,
        wordCount,
      })
      .returning();

    await logActivity(
      user.id,
      user.email,
      `Generated ${toolName}`,
      `${wordCount} words in ${data.language} (${totalCreditCost} credits)`,
    );

    res.json({
      generation: genInserted[0],
      output: aiResult.text,
      creditsRemaining: updatedUserRows[0].credits,
      creditsUsed: totalCreditCost,
      modelUsed: aiResult.modelUsed,
    });
  } catch (error: unknown) {
    console.error('AI generation error:', error);
    const message = error instanceof Error ? error.message : 'AI generation failed.';
    res.status(500).json({ error: message });
  }
});

const transformSchema = z.object({
  action: z.enum(['regenerate', 'expand', 'shorten', 'rewrite', 'translate']),
  content: z.string().trim().min(5, 'Document content is too short to transform.').max(25000),
  targetLanguage: z.string().trim().max(40).optional(),
  tone: z.string().trim().max(40).optional(),
  instructions: z.string().trim().max(1000).optional(),
});

app.post('/api/ai/transform', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    const parsed = transformSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid editor action.' });
      return;
    }

    const user = req.dbUser!;
    if (user.credits < 1) {
      res.status(402).json({ error: 'Insufficient AI credits (1 credit required).' });
      return;
    }

    const { action, content, targetLanguage, tone, instructions } = parsed.data;

    const actionPrompts: Record<string, string> = {
      regenerate: 'Write a fresh, improved version of this content preserving the core subject and intent.',
      expand: 'Expand this content with richer detail, concrete examples, and smooth transitions while keeping the voice consistent.',
      shorten: 'Condense this content to roughly 50% of its length while retaining every key insight and persuasive point.',
      rewrite: `Rewrite this content for superior clarity, flow, and polish${tone ? ` in a ${tone} tone` : ''}.`,
      translate: `Translate this content accurately and naturally into ${targetLanguage || 'Spanish'}, preserving formatting and nuance.`,
    };

    const prompt = [
      actionPrompts[action],
      instructions ? `Extra guidance: ${instructions}` : '',
      `\nSource Content:\n${content}`,
    ]
      .filter(Boolean)
      .join('\n');

    const aiResult = await generateAiContent({
      prompt,
      systemInstruction:
        'You are a precision editorial assistant inside a document editor. Return only the transformed content cleanly formatted in Markdown without conversational preamble.',
    });

    const updatedUserRows = await db
      .update(users)
      .set({ credits: sql`${users.credits} - 1`, updatedAt: new Date() })
      .where(and(eq(users.id, user.id), sql`${users.credits} >= 1`))
      .returning();

    if (updatedUserRows.length === 0) {
      res.status(402).json({ error: 'Insufficient AI credits.' });
      return;
    }

    const wordCount = countWords(aiResult.text);
    await db.insert(generations).values({
      userId: user.id,
      toolId: `editor-${action}`,
      toolName: `Editor: ${action.charAt(0).toUpperCase() + action.slice(1)}`,
      category: 'Document Editor',
      promptTopic: content.slice(0, 140),
      parametersJson: { action, targetLanguage, tone },
      outputText: aiResult.text,
      modelUsed: aiResult.modelUsed,
      creditsUsed: 1,
      wordCount,
    });

    await logActivity(user.id, user.email, `Editor ${action}`, `Transformed ${wordCount} words`);

    res.json({
      output: aiResult.text,
      creditsRemaining: updatedUserRows[0].credits,
    });
  } catch (error: unknown) {
    console.error('AI transform error:', error);
    const message = error instanceof Error ? error.message : 'Editor AI action failed.';
    res.status(500).json({ error: message });
  }
});

// ================= TEMPLATES =================

app.get('/api/templates', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const user = req.dbUser!;
    const [allTemplates, favRows] = await Promise.all([
      db.select().from(templates).where(eq(templates.isActive, true)),
      db.select().from(favoriteTemplates).where(eq(favoriteTemplates.userId, user.id)),
    ]);

    const favSet = new Set(favRows.map((f) => f.templateSlug));
    const enriched = allTemplates.map((t) => ({
      ...t,
      isFavorite: favSet.has(t.slug),
    }));

    res.json({ templates: enriched });
  } catch (error) {
    console.error('Templates fetch error:', error);
    res.status(500).json({ error: 'Failed to load templates.' });
  }
});

app.post('/api/templates/:slug/favorite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const slug = String(req.params['slug']);
    const existing = await db
      .select()
      .from(favoriteTemplates)
      .where(and(eq(favoriteTemplates.userId, user.id), eq(favoriteTemplates.templateSlug, slug)))
      .limit(1);

    if (existing.length > 0) {
      await db.delete(favoriteTemplates).where(eq(favoriteTemplates.id, existing[0].id));
      res.json({ isFavorite: false });
      return;
    }

    await db.insert(favoriteTemplates).values({ userId: user.id, templateSlug: slug });
    res.json({ isFavorite: true });
  } catch (error) {
    console.error('Toggle template favorite error:', error);
    res.status(500).json({ error: 'Failed to update favorite template.' });
  }
});

// ================= DOCUMENTS & HISTORY =================

app.get('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const search = typeof req.query['search'] === 'string' ? req.query['search'].trim() : '';
    const category = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const favoritesOnly = req.query['favorites'] === 'true';

    const conditions = [eq(documents.userId, user.id)];
    if (category && category !== 'All') {
      conditions.push(eq(documents.category, category));
    }
    if (favoritesOnly) {
      conditions.push(eq(documents.isFavorite, true));
    }
    if (search) {
      conditions.push(
        or(ilike(documents.title, `%${search}%`), ilike(documents.plainText, `%${search}%`))!,
      );
    }

    const rows = await db
      .select()
      .from(documents)
      .where(and(...conditions))
      .orderBy(desc(documents.updatedAt));

    res.json({ documents: rows });
  } catch (error) {
    console.error('Documents list error:', error);
    res.status(500).json({ error: 'Failed to load documents.' });
  }
});

const createDocSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(150000),
  category: z.string().trim().max(80).optional().default('General'),
  toolId: z.string().trim().max(80).optional().default('ai-writer'),
  language: z.string().trim().max(40).optional().default('English'),
  tone: z.string().trim().max(40).optional().default('Professional'),
});

app.post('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document data.' });
      return;
    }

    const user = req.dbUser!;
    const planDef = PRICING_PLANS.find((p) => p.id === user.plan) || PRICING_PLANS[0];
    if (planDef.maxDocuments !== null) {
      const countRow = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(documents)
        .where(eq(documents.userId, user.id));
      if ((countRow[0]?.count ?? 0) >= planDef.maxDocuments) {
        res.status(403).json({
          error: `Your ${planDef.name} plan allows up to ${planDef.maxDocuments} saved documents. Please upgrade or remove older documents.`,
        });
        return;
      }
    }

    const plainText = stripHtml(parsed.data.content);
    const wordCount = countWords(plainText);

    const inserted = await db
      .insert(documents)
      .values({
        userId: user.id,
        title: parsed.data.title,
        content: parsed.data.content,
        plainText,
        category: parsed.data.category,
        toolId: parsed.data.toolId,
        language: parsed.data.language,
        tone: parsed.data.tone,
        wordCount,
      })
      .returning();

    const docRow = inserted[0];
    await db.insert(documentVersions).values({
      documentId: docRow.id,
      userId: user.id,
      title: docRow.title,
      content: docRow.content,
      wordCount: docRow.wordCount,
      changeNote: 'Initial draft created',
    });

    await logActivity(user.id, user.email, 'Document Created', docRow.title);
    res.status(201).json({ document: docRow });
  } catch (error) {
    console.error('Create document error:', error);
    res.status(500).json({ error: 'Failed to create document.' });
  }
});

app.get('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const docId = Number(req.params['id']);
    if (!Number.isFinite(docId)) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }

    const rows = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, docId), eq(documents.userId, user.id)))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const versions = await db
      .select()
      .from(documentVersions)
      .where(eq(documentVersions.documentId, docId))
      .orderBy(desc(documentVersions.createdAt))
      .limit(20);

    res.json({ document: rows[0], versions });
  } catch (error) {
    console.error('Get document error:', error);
    res.status(500).json({ error: 'Failed to load document.' });
  }
});

const updateDocSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(150000).optional(),
  category: z.string().trim().max(80).optional(),
  isFavorite: z.boolean().optional(),
  saveVersion: z.boolean().optional(),
  changeNote: z.string().trim().max(120).optional(),
});

app.patch('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const docId = Number(req.params['id']);
    if (!Number.isFinite(docId)) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }

    const parsed = updateDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document update.' });
      return;
    }

    const existing = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, docId), eq(documents.userId, user.id)))
      .limit(1);

    if (existing.length === 0) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const nextContent = parsed.data.content ?? existing[0].content;
    const nextTitle = parsed.data.title ?? existing[0].title;
    const plainText = stripHtml(nextContent);
    const wordCount = countWords(plainText);

    const updated = await db
      .update(documents)
      .set({
        title: nextTitle,
        content: nextContent,
        plainText,
        wordCount,
        ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
        ...(parsed.data.isFavorite !== undefined ? { isFavorite: parsed.data.isFavorite } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(documents.id, docId), eq(documents.userId, user.id)))
      .returning();

    if (parsed.data.saveVersion) {
      await db.insert(documentVersions).values({
        documentId: docId,
        userId: user.id,
        title: nextTitle,
        content: nextContent,
        wordCount,
        changeNote: parsed.data.changeNote || 'Manual save',
      });
    }

    res.json({ document: updated[0] });
  } catch (error) {
    console.error('Update document error:', error);
    res.status(500).json({ error: 'Failed to save document.' });
  }
});

app.post('/api/documents/:id/duplicate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const docId = Number(req.params['id']);
    const existing = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, docId), eq(documents.userId, user.id)))
      .limit(1);

    if (existing.length === 0) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const src = existing[0];
    const inserted = await db
      .insert(documents)
      .values({
        userId: user.id,
        title: `${src.title} (Copy)`,
        content: src.content,
        plainText: src.plainText,
        category: src.category,
        toolId: src.toolId,
        language: src.language,
        tone: src.tone,
        wordCount: src.wordCount,
        isFavorite: false,
      })
      .returning();

    await logActivity(user.id, user.email, 'Document Duplicated', inserted[0].title);
    res.status(201).json({ document: inserted[0] });
  } catch (error) {
    console.error('Duplicate document error:', error);
    res.status(500).json({ error: 'Failed to duplicate document.' });
  }
});

app.delete('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const docId = Number(req.params['id']);
    const deleted = await db
      .delete(documents)
      .where(and(eq(documents.id, docId), eq(documents.userId, user.id)))
      .returning();

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    await logActivity(user.id, user.email, 'Document Deleted', deleted[0].title);
    res.json({ deletedId: docId });
  } catch (error) {
    console.error('Delete document error:', error);
    res.status(500).json({ error: 'Failed to delete document.' });
  }
});

// ================= GENERATION HISTORY =================

app.get('/api/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const rows = await db
      .select()
      .from(generations)
      .where(eq(generations.userId, user.id))
      .orderBy(desc(generations.createdAt))
      .limit(100);
    res.json({ history: rows });
  } catch (error) {
    console.error('History list error:', error);
    res.status(500).json({ error: 'Failed to load generation history.' });
  }
});

app.delete('/api/history/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const id = Number(req.params['id']);
    await db
      .delete(generations)
      .where(and(eq(generations.id, id), eq(generations.userId, user.id)));
    res.json({ deletedId: id });
  } catch (error) {
    console.error('Delete history error:', error);
    res.status(500).json({ error: 'Failed to remove history item.' });
  }
});

// ================= AI CHAT ASSISTANT =================

app.get('/api/chat/threads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const threads = await db
      .select()
      .from(chatThreads)
      .where(eq(chatThreads.userId, user.id))
      .orderBy(desc(chatThreads.updatedAt));
    res.json({ threads });
  } catch (error) {
    console.error('Chat threads error:', error);
    res.status(500).json({ error: 'Failed to load chat conversations.' });
  }
});

app.post('/api/chat/threads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 120)
        : 'New Writing Conversation';
    const created = await db
      .insert(chatThreads)
      .values({ userId: user.id, title })
      .returning();
    res.status(201).json({ thread: created[0] });
  } catch (error) {
    console.error('Create thread error:', error);
    res.status(500).json({ error: 'Failed to create conversation.' });
  }
});

app.get('/api/chat/threads/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const threadId = Number(req.params['id']);
    const threadRows = await db
      .select()
      .from(chatThreads)
      .where(and(eq(chatThreads.id, threadId), eq(chatThreads.userId, user.id)))
      .limit(1);

    if (threadRows.length === 0) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const messages = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.threadId, threadId))
      .orderBy(chatMessages.createdAt);

    res.json({ thread: threadRows[0], messages });
  } catch (error) {
    console.error('Load messages error:', error);
    res.status(500).json({ error: 'Failed to load messages.' });
  }
});

app.post('/api/chat/threads/:id/messages', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const threadId = Number(req.params['id']);
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content || content.length > 6000) {
      res.status(400).json({ error: 'Message cannot be empty or exceed 6,000 characters.' });
      return;
    }

    const threadRows = await db
      .select()
      .from(chatThreads)
      .where(and(eq(chatThreads.id, threadId), eq(chatThreads.userId, user.id)))
      .limit(1);

    if (threadRows.length === 0) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    if (user.credits < 1) {
      res.status(402).json({ error: 'Insufficient AI credits for chat reply.' });
      return;
    }

    const priorMessages = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.threadId, threadId))
      .orderBy(chatMessages.createdAt);

    const userMsgRow = await db
      .insert(chatMessages)
      .values({ threadId, role: 'user', content })
      .returning();

    const aiReply = await generateAiChatReply({
      history: priorMessages.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      userMessage: content,
      systemInstruction:
        'You are WRITEGEN AI Assistant, an expert editorial strategist, SEO advisor, translator, and copywriter. Provide clear, actionable, structured writing help.',
    });

    const assistantMsgRow = await db
      .insert(chatMessages)
      .values({ threadId, role: 'assistant', content: aiReply.text })
      .returning();

    const updatedTitle =
      priorMessages.length === 0 ? content.slice(0, 64) : threadRows[0].title;

    await db
      .update(chatThreads)
      .set({ title: updatedTitle, updatedAt: new Date() })
      .where(eq(chatThreads.id, threadId));

    const updatedUserRows = await db
      .update(users)
      .set({ credits: sql`${users.credits} - 1`, updatedAt: new Date() })
      .where(and(eq(users.id, user.id), sql`${users.credits} >= 1`))
      .returning();

    res.json({
      userMessage: userMsgRow[0],
      assistantMessage: assistantMsgRow[0],
      creditsRemaining: updatedUserRows[0]?.credits ?? user.credits - 1,
      threadTitle: updatedTitle,
    });
  } catch (error: unknown) {
    console.error('Chat send error:', error);
    const message = error instanceof Error ? error.message : 'Chat reply failed.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/chat/threads/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const threadId = Number(req.params['id']);
    await db
      .delete(chatThreads)
      .where(and(eq(chatThreads.id, threadId), eq(chatThreads.userId, user.id)));
    res.json({ deletedId: threadId });
  } catch (error) {
    console.error('Delete thread error:', error);
    res.status(500).json({ error: 'Failed to delete conversation.' });
  }
});

// ================= BILLING & PLANS =================

app.get('/api/billing/plans', requireAuth, async (req: AuthRequest, res) => {
  const user = req.dbUser!;
  res.json({
    plans: PRICING_PLANS,
    currentPlan: user.plan,
    credits: user.credits,
    monthlyCreditsLimit: user.monthlyCreditsLimit,
    paymentGateway: {
      provider: 'stripe',
      configured: Boolean(process.env['STRIPE_SECRET_KEY']),
    },
  });
});

app.post('/api/billing/checkout', requireAuth, async (req: AuthRequest, res) => {
  const planId = typeof req.body?.planId === 'string' ? req.body.planId : '';
  const plan = PRICING_PLANS.find((p) => p.id === planId);
  if (!plan) {
    res.status(400).json({ error: 'Invalid subscription plan.' });
    return;
  }

  if (plan.id === 'free') {
    res.status(400).json({ error: 'You are already on or can request downgrade via support.' });
    return;
  }

  if (!process.env['STRIPE_SECRET_KEY']) {
    res.status(501).json({
      error:
        'Live billing checkout requires STRIPE_SECRET_KEY and Stripe Price IDs in server environment variables. Administrators can provision plans manually from the Admin Panel.',
      requiresConfiguration: true,
    });
    return;
  }

  res.status(501).json({
    error: 'Stripe checkout webhook endpoint ready for your live Stripe Price IDs.',
    requiresConfiguration: true,
  });
});

// ================= ADMIN DASHBOARD =================

app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const [uStats, dStats, gStats, logs] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(users),
      db.select({ count: sql<number>`count(*)::int` }).from(documents),
      db
        .select({
          count: sql<number>`count(*)::int`,
          words: sql<number>`coalesce(sum(${generations.wordCount}), 0)::int`,
          credits: sql<number>`coalesce(sum(${generations.creditsUsed}), 0)::int`,
        })
        .from(generations),
      db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(25),
    ]);

    res.json({
      stats: {
        totalUsers: uStats[0]?.count ?? 0,
        totalDocuments: dStats[0]?.count ?? 0,
        totalGenerations: gStats[0]?.count ?? 0,
        totalWordsGenerated: gStats[0]?.words ?? 0,
        totalCreditsConsumed: gStats[0]?.credits ?? 0,
      },
      recentActivity: logs,
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
    res.json({ users: allUsers.map(sanitizeUser) });
  } catch (error) {
    console.error('Admin users error:', error);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

const adminUpdateUserSchema = z.object({
  role: z.enum(['user', 'admin']).optional(),
  plan: z.enum(['free', 'starter', 'pro', 'business']).optional(),
  credits: z.number().int().min(0).max(1000000).optional(),
  monthlyCreditsLimit: z.number().int().min(0).max(1000000).optional(),
});

app.patch('/api/admin/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params['id']);
    const parsed = adminUpdateUserSchema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(targetId)) {
      res.status(400).json({ error: 'Invalid user update payload.' });
      return;
    }

    const updated = await db
      .update(users)
      .set({
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.plan ? { plan: parsed.data.plan } : {}),
        ...(parsed.data.credits !== undefined ? { credits: parsed.data.credits } : {}),
        ...(parsed.data.monthlyCreditsLimit !== undefined
          ? { monthlyCreditsLimit: parsed.data.monthlyCreditsLimit }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetId))
      .returning();

    if (updated.length === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await logActivity(
      req.dbUser!.id,
      req.dbUser!.email,
      'Admin Updated User',
      `Updated user #${targetId} (${updated[0].email})`,
    );

    res.json({ user: sanitizeUser(updated[0]) });
  } catch (error) {
    console.error('Admin update user error:', error);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

app.get('/api/admin/models', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const models = await db.select().from(aiModels).orderBy(aiModels.id);
    res.json({ models });
  } catch (error) {
    console.error('Admin models error:', error);
    res.status(500).json({ error: 'Failed to load models.' });
  }
});

const adminModelSchema = z.object({
  isEnabled: z.boolean().optional(),
  creditCost: z.number().int().min(1).max(50).optional(),
  isDefault: z.boolean().optional(),
});

app.patch('/api/admin/models/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = adminModelSchema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid model update.' });
      return;
    }

    if (parsed.data.isDefault) {
      await db.update(aiModels).set({ isDefault: false });
    }

    const updated = await db
      .update(aiModels)
      .set({
        ...(parsed.data.isEnabled !== undefined ? { isEnabled: parsed.data.isEnabled } : {}),
        ...(parsed.data.creditCost !== undefined ? { creditCost: parsed.data.creditCost } : {}),
        ...(parsed.data.isDefault !== undefined ? { isDefault: parsed.data.isDefault } : {}),
      })
      .where(eq(aiModels.id, id))
      .returning();

    if (updated.length === 0) {
      res.status(404).json({ error: 'Model not found.' });
      return;
    }

    await logActivity(
      req.dbUser!.id,
      req.dbUser!.email,
      'Admin Updated AI Model',
      `Updated ${updated[0].modelId}`,
    );

    res.json({ model: updated[0] });
  } catch (error) {
    console.error('Admin update model error:', error);
    res.status(500).json({ error: 'Failed to update AI model.' });
  }
});

app.get('/api/admin/templates', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const list = await db.select().from(templates).orderBy(desc(templates.id));
    res.json({ templates: list });
  } catch (error) {
    console.error('Admin templates error:', error);
    res.status(500).json({ error: 'Failed to load templates.' });
  }
});

const adminCreateTemplateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(5).max(400),
  category: z.string().trim().min(2).max(60),
  systemPrompt: z.string().trim().min(10).max(2000),
  isFeatured: z.boolean().optional().default(false),
});

app.post('/api/admin/templates', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = adminCreateTemplateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid template data.' });
      return;
    }

    const slug = `${parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

    const created = await db
      .insert(templates)
      .values({
        slug,
        name: parsed.data.name,
        description: parsed.data.description,
        category: parsed.data.category,
        systemPrompt: parsed.data.systemPrompt,
        fieldsJson: [
          {
            key: 'topic',
            label: 'Topic or Brief',
            placeholder: 'Describe what you want generated...',
            type: 'textarea',
            required: true,
          },
        ],
        isActive: true,
        isFeatured: parsed.data.isFeatured,
      })
      .returning();

    await logActivity(
      req.dbUser!.id,
      req.dbUser!.email,
      'Admin Created Template',
      created[0].name,
    );

    res.status(201).json({ template: created[0] });
  } catch (error) {
    console.error('Admin create template error:', error);
    res.status(500).json({ error: 'Failed to create template.' });
  }
});

app.patch('/api/admin/templates/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined;
    const isFeatured = typeof req.body?.isFeatured === 'boolean' ? req.body.isFeatured : undefined;

    const updated = await db
      .update(templates)
      .set({
        ...(isActive !== undefined ? { isActive } : {}),
        ...(isFeatured !== undefined ? { isFeatured } : {}),
      })
      .where(eq(templates.id, id))
      .returning();

    if (updated.length === 0) {
      res.status(404).json({ error: 'Template not found.' });
      return;
    }
    res.json({ template: updated[0] });
  } catch (error) {
    console.error('Admin update template error:', error);
    res.status(500).json({ error: 'Failed to update template.' });
  }
});

app.delete('/api/admin/templates/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    await db.delete(templates).where(eq(templates.id, id));
    res.json({ deletedId: id });
  } catch (error) {
    console.error('Admin delete template error:', error);
    res.status(500).json({ error: 'Failed to delete template.' });
  }
});

// ================= VITE / STATIC SERVING =================

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    // Load Vite only for the local development server. Importing Vite at
    // module startup pulls Rolldown native bindings into the Vercel function,
    // which can fail in the serverless runtime before API routes are registered.
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WRITEGEN AI server listening on http://0.0.0.0:${PORT}`);
  });
}

// Vercel imports this Express app as a serverless function.
// Keep the standalone Vite/Express server for local development only.
if (!process.env.VERCEL) {
  startServer();
}

export default app;
