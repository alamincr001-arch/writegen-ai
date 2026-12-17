import { count } from 'drizzle-orm';
import { db } from './index.ts';
import { aiModels, templates } from './schema.ts';
import { DEFAULT_TEMPLATES } from '../shared/catalog.ts';

let hasSeeded = false;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (hasSeeded) return;

  try {
    const modelCountRows = await db.select({ value: count() }).from(aiModels);
    if ((modelCountRows[0]?.value ?? 0) === 0) {
      await db
        .insert(aiModels)
        .values([
          {
            modelId: 'gemini-4-hydrogen',
            displayName: 'Gemini 4 Hydrogen (Balanced)',
            provider: 'gemini',
            creditCost: 1,
            isEnabled: true,
            isDefault: true,
          },
          {
            modelId: 'gemini-3.5-flash-lite',
            displayName: 'Gemini 3.5 Flash Lite (Fast)',
            provider: 'gemini',
            creditCost: 1,
            isEnabled: true,
            isDefault: false,
          },
          {
            modelId: 'gpt-4o-mini',
            displayName: 'OpenAI GPT-4o Mini (Requires OPENAI_API_KEY)',
            provider: 'openai',
            creditCost: 1,
            isEnabled: Boolean(process.env['OPENAI_API_KEY']),
            isDefault: false,
          },
          {
            modelId: 'gpt-4o',
            displayName: 'OpenAI GPT-4o (Requires OPENAI_API_KEY)',
            provider: 'openai',
            creditCost: 2,
            isEnabled: Boolean(process.env['OPENAI_API_KEY']),
            isDefault: false,
          },
        ])
        .onConflictDoNothing();
    }

    const templateCountRows = await db.select({ value: count() }).from(templates);
    if ((templateCountRows[0]?.value ?? 0) === 0) {
      await db
        .insert(templates)
        .values(
          DEFAULT_TEMPLATES.map((tpl) => ({
            slug: tpl.slug,
            name: tpl.name,
            description: tpl.description,
            category: tpl.category,
            systemPrompt: tpl.systemPrompt,
            fieldsJson: tpl.fieldsJson,
            isActive: tpl.isActive,
            isFeatured: tpl.isFeatured,
          })),
        )
        .onConflictDoNothing();
    }

    hasSeeded = true;
  } catch (error) {
    console.error('Lazy seed error (will retry on next request):', error);
  }
}
