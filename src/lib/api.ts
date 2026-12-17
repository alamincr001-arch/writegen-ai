import { auth } from './firebase.ts';

// In-memory Bearer token for email/password accounts (never persisted in localStorage)
let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null) {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

async function resolveAuthToken(): Promise<string | null> {
  if (memorySessionToken) {
    return memorySessionToken;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (user) {
    return user.getIdToken();
  }
  return null;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  requireAuthHeader = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (requireAuthHeader) {
    const token = await resolveAuthToken();
    if (!token) {
      throw new Error('Please sign in to continue.');
    }
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof data['error'] === 'string'
        ? data['error']
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }

  return data as T;
}
