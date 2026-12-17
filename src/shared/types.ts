export type UserRole = 'user' | 'admin';
export type PlanTier = 'free' | 'starter' | 'pro' | 'business';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  plan: PlanTier;
  credits: number;
  monthlyCreditsLimit: number;
  preferredLanguage: string;
  preferredTone: string;
  theme: 'light' | 'dark';
  createdAt: string;
}

export type WritingTone =
  | 'Professional'
  | 'Friendly'
  | 'Conversational'
  | 'Formal'
  | 'Persuasive'
  | 'Creative'
  | 'Informative'
  | 'Simple and easy to read';

export type ContentLength = 'Short' | 'Medium' | 'Long' | 'Comprehensive';

export type ToolCategory =
  | 'Blog & Article'
  | 'SEO Tools'
  | 'E-Commerce'
  | 'Social Media'
  | 'Marketing Copy'
  | 'Email Writer'
  | 'Business Content';

export type TemplateCategory =
  | 'Blogging'
  | 'SEO'
  | 'Marketing'
  | 'E-commerce'
  | 'Social Media'
  | 'Business'
  | 'Email'
  | 'Website Content'
  | 'Advertising';

export interface WritingTool {
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  sidebarSection:
    | 'ai-writer'
    | 'blog-writer'
    | 'seo-tools'
    | 'product-description'
    | 'social-media'
    | 'advertisement-copy'
    | 'email-writer';
  topicLabel: string;
  topicPlaceholder: string;
  systemPrompt: string;
  defaultLength: ContentLength;
  creditCost: number;
}

export interface TemplateField {
  key: string;
  label: string;
  placeholder: string;
  type: 'text' | 'textarea' | 'select';
  required?: boolean;
  options?: string[];
}

export interface WritingTemplate {
  id?: number;
  slug: string;
  name: string;
  description: string;
  category: TemplateCategory;
  systemPrompt: string;
  fieldsJson: TemplateField[];
  isActive: boolean;
  isFeatured: boolean;
  isFavorite?: boolean;
}

export interface DocumentRecord {
  id: number;
  userId: number;
  title: string;
  content: string;
  plainText: string;
  category: string;
  toolId: string;
  language: string;
  tone: string;
  wordCount: number;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersionRecord {
  id: number;
  documentId: number;
  title: string;
  content: string;
  wordCount: number;
  changeNote: string;
  createdAt: string;
}

export interface GenerationRecord {
  id: number;
  userId: number;
  toolId: string;
  toolName: string;
  category: string;
  promptTopic: string;
  parametersJson: Record<string, unknown>;
  outputText: string;
  modelUsed: string;
  creditsUsed: number;
  wordCount: number;
  createdAt: string;
}

export interface ChatThreadRecord {
  id: number;
  userId: number;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  id: number;
  threadId: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AiModelRecord {
  id: number;
  modelId: string;
  displayName: string;
  provider: 'gemini' | 'openai';
  creditCost: number;
  isEnabled: boolean;
  isDefault: boolean;
}

export interface ActivityLogRecord {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  details: string;
  createdAt: string;
}

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  monthlyCredits: number;
  maxDocuments: number | null;
  teamSeats: number;
  features: string[];
  badge?: string;
}
