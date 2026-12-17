import { GoogleGenAI } from '@google/genai';

export interface AiGenerationParams {
  prompt: string;
  systemInstruction: string;
  modelId?: string;
  provider?: 'gemini' | 'openai';
}

export interface AiChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const DEFAULT_GEMINI_MODEL = process.env['AI_MODEL'] || 'gemini-4-hydrogen';
const DEFAULT_OPENAI_MODEL = process.env['OPENAI_MODEL'] || 'gpt-4o-mini';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'AI service is not configured. Please set GEMINI_API_KEY in environment secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function generateWithOpenAI(
  prompt: string,
  systemInstruction: string,
  modelId: string,
): Promise<{ text: string; modelUsed: string }> {
  const apiKey = process.env['OPENAI_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'OPENAI_API_KEY is not configured on the server. Select a Gemini model or configure OPENAI_API_KEY.',
    );
  }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelId || DEFAULT_OPENAI_MODEL,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    model?: string;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error('OpenAI returned an empty response.');
  }
  return { text, modelUsed: data.model || modelId };
}

export async function generateAiContent(
  params: AiGenerationParams,
): Promise<{ text: string; modelUsed: string }> {
  const provider =
    params.provider ||
    (process.env['AI_PROVIDER'] === 'openai' && process.env['OPENAI_API_KEY']
      ? 'openai'
      : 'gemini');

  if (provider === 'openai') {
    return generateWithOpenAI(
      params.prompt,
      params.systemInstruction,
      params.modelId || DEFAULT_OPENAI_MODEL,
    );
  }

  const ai = getGeminiClient();
  const model = params.modelId || DEFAULT_GEMINI_MODEL;

  const interaction = await ai.interactions.create({
    model,
    input: params.prompt,
    system_instruction: params.systemInstruction,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('AI model returned an empty response. Please refine your prompt and try again.');
  }

  return { text, modelUsed: model };
}

export async function generateAiChatReply(params: {
  history: AiChatTurn[];
  userMessage: string;
  systemInstruction: string;
  modelId?: string;
  provider?: 'gemini' | 'openai';
}): Promise<{ text: string; modelUsed: string }> {
  const provider =
    params.provider ||
    (process.env['AI_PROVIDER'] === 'openai' && process.env['OPENAI_API_KEY']
      ? 'openai'
      : 'gemini');

  if (provider === 'openai') {
    const apiKey = process.env['OPENAI_API_KEY'];
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured on the server.');
    }
    const model = params.modelId || DEFAULT_OPENAI_MODEL;
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: params.systemInstruction },
          ...params.history.slice(-12).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          { role: 'user', content: params.userMessage },
        ],
      }),
    });
    if (!response.ok) {
      throw new Error(`OpenAI chat error (${response.status})`);
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return {
      text: data.choices?.[0]?.message?.content?.trim() || 'No response generated.',
      modelUsed: model,
    };
  }

  const ai = getGeminiClient();
  const model = params.modelId || DEFAULT_GEMINI_MODEL;

  const conversationTranscript = params.history
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'User' : 'WRITEGEN AI'}: ${m.content}`)
    .join('\n\n');

  const combinedInput = conversationTranscript
    ? `Previous conversation:\n${conversationTranscript}\n\nLatest user message:\n${params.userMessage}`
    : params.userMessage;

  const interaction = await ai.interactions.create({
    model,
    input: combinedInput,
    system_instruction: params.systemInstruction,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('AI assistant could not generate a reply.');
  }

  return { text, modelUsed: model };
}
