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
const GROQ_FALLBACK_MODELS = [
  GROQ_MODEL,
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
];

export type GroqChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

async function callGroqModel({
  apiKey,
  model,
  messages,
  temperature,
}: {
  apiKey: string;
  model: string;
  messages: GroqChatMessage[];
  temperature: number;
}) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: 'Bearer ' + apiKey,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
    }),
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => null);
  return { response, payload };
}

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

  let lastErrorMessage = '';

  for (let i = 0; i < GROQ_FALLBACK_MODELS.length; i++) {
    const model = GROQ_FALLBACK_MODELS[i];
    const { response, payload } = await callGroqModel({
      apiKey,
      model,
      messages,
      temperature,
    });

    if (response.ok) {
      const rawContent = payload?.choices?.[0]?.message?.content;
      const content = typeof rawContent === 'string'
        ? rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
        : '';
      if (!content) {
        lastErrorMessage = 'Groq a renvoyé une réponse vide.';
        continue;
      }
      return content;
    }

    const providerMessage = payload?.error?.message;
    console.error('Groq API error for ' + model + ':', response.status, providerMessage || response.statusText);

    if (response.status === 401) {
      throw new Error("Clé API Groq invalide ou expirée. Vérifiez GROQ_API_KEY sur Vercel.");
    }

    if (response.status === 429) {
      lastErrorMessage = "La limite de requêtes Groq est atteinte. Veuillez réessayer dans quelques instants.";
    } else if (response.status === 403 || response.status === 404 || response.status === 400) {
      lastErrorMessage =
        'Groq refuse la requête pour ' + model + ' (' + response.status + ')' +
        (providerMessage ? ': ' + providerMessage : '');
    } else {
      lastErrorMessage =
        'Groq a refusé la requête (' + response.status + ')' +
        (providerMessage ? ': ' + providerMessage : '');
    }

    // Try fallback model on model/rate/permission issues
    const shouldTryFallback = i < GROQ_FALLBACK_MODELS.length - 1;
    if (!shouldTryFallback) {
      throw new Error(lastErrorMessage);
    }
  }

  throw new Error(lastErrorMessage || "Échec de l'appel à Groq.");
}

