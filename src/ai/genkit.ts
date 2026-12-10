import { genkit } from 'genkit';
import { config } from 'dotenv';

config();

// If a GROQ_API_KEY is provided, map it to the OpenAI-compatible env vars
// and default the base URL to Groq's OpenAI-compatible endpoint. This avoids
// requiring a credit card while keeping the OpenAI plugin working seamlessly.
if (process.env.GROQ_API_KEY && !process.env.OPENAI_API_KEY) {
  process.env.OPENAI_API_KEY = process.env.GROQ_API_KEY;
}
if (!process.env.OPENAI_BASE_URL && process.env.GROQ_API_KEY) {
  process.env.OPENAI_BASE_URL = 'https://api.groq.com/openai/v1';
}

export const ai = genkit({
  plugins: [],
});

export const GROQ_MODEL = 'qwen/qwen3.8-27b';

export type GroqChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export async function groqChatCompletion({
  messages,
  temperature = 0.2,
}: {
  messages: GroqChatMessage[];
  temperature?: number;
}): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Clé API Groq manquante. Définissez GROQ_API_KEY dans l'environnement.");
  }

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: 'Bearer ' + apiKey,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages,
      temperature,
    }),
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const providerMessage = payload?.error?.message;
    console.error('Groq API error for ' + GROQ_MODEL + ':', response.status, providerMessage || response.statusText);

    if (response.status === 429) {
      throw new Error("La limite de requêtes Groq est atteinte. Veuillez réessayer plus tard.");
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('Groq refuse l’accès au modèle ' + GROQ_MODEL + '. Vérifiez la clé API et les autorisations du modèle.');
    }
    throw new Error('Groq a refusé la requête (' + response.status + ')' + (providerMessage ? ': ' + providerMessage : ''));
  }

  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Groq a renvoyé une réponse vide.');
  }
  return content.trim();
}

