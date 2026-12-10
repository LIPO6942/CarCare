'use server';

/**
 * @fileOverview A simple Genkit flow to answer questions based on provided vehicle data.
 */

import { ai, groqChatCompletion, type GroqChatMessage } from '@/ai/genkit';
import { z } from 'genkit';

// Define the schema for chat history messages
const HistorySchema = z.array(z.object({
  role: z.enum(['user', 'model']),
  content: z.array(z.object({ text: z.string() })),
}));

// Define the input schema for the flow
const AnswerFromHistoryInputSchema = z.object({
  history: HistorySchema,
  question: z.string(),
  vehicleDataJson: z.string().describe("A JSON string containing all data for the vehicle."),
});

// Define the output schema for the flow
const AnswerFromHistoryOutputSchema = z.object({
  answer: z.string(),
});

export type AnswerFromHistoryInput = z.infer<typeof AnswerFromHistoryInputSchema>;
export type AnswerFromHistoryOutput = z.infer<typeof AnswerFromHistoryOutputSchema>;

export async function answerFromHistory(input: AnswerFromHistoryInput): Promise<AnswerFromHistoryOutput> {
  return answerFromHistoryFlow(input);
}

const answerFromHistoryFlow = ai.defineFlow(
  {
    name: 'answerFromHistoryFlow',
    inputSchema: AnswerFromHistoryInputSchema,
    outputSchema: AnswerFromHistoryOutputSchema,
  },
  async ({ history, question, vehicleDataJson }) => {

    const systemPrompt = `You are an expert automotive data analyst called "CarCare Copilot".
Your role is to answer questions about a user's vehicle based *only* on the data provided to you in the prompt.
- You will be provided with the complete data for the vehicle (repairs, maintenance, fuel logs) as a JSON string.
- You MUST use this data to answer the user's question. Do not make up information.
- If the data provided is not sufficient to answer, state that you don't have enough information in a helpful way.
- Respond in clear, concise French.
- ALL CURRENCY VALUES MUST BE IN TND (Tunisian Dinar).
- Today's date is ${new Date().toLocaleDateString('fr-FR')}.`;

    // Limit history to reduce token usage
    const limitedHistory = Array.isArray(history) ? history.slice(-12) : [];

    // Trim vehicle data if too large
    let safeVehicleJson = vehicleDataJson;
    try {
      if (vehicleDataJson && vehicleDataJson.length > 150_000) {
        const data = JSON.parse(vehicleDataJson);
        const trimArray = (arr: any[] | undefined, max: number) => {
          if (!Array.isArray(arr)) return [];
          // Sort by date if present, otherwise return last N
          const sorted = [...arr].sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
          return sorted.slice(0, max);
        };
        const trimmed = {
          id: data?.id,
          brand: data?.brand,
          model: data?.model,
          year: data?.year,
          licensePlate: data?.licensePlate,
          fuelType: data?.fuelType,
          repairsCount: Array.isArray(data?.repairs) ? data.repairs.length : 0,
          maintenanceCount: Array.isArray(data?.maintenance) ? data.maintenance.length : 0,
          fuelLogsCount: Array.isArray(data?.fuelLogs) ? data.fuelLogs.length : 0,
          repairs: trimArray(data?.repairs, 50),
          maintenance: trimArray(data?.maintenance, 50),
          fuelLogs: trimArray(data?.fuelLogs, 50),
        };
        safeVehicleJson = JSON.stringify(trimmed);
      }
    } catch {
      // If parsing fails, fall back to the original string
      safeVehicleJson = vehicleDataJson;
    }

    const messages = [
        ...limitedHistory,
        {
          role: 'user',
          content: [{ text: `Here is the vehicle data. Use only this to answer.\n\n${safeVehicleJson}\n\nQuestion: ${question}` }],
        },
    ];
    
    const groqMessages: GroqChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...messages.map((message) => ({
        role: message.role === 'model' ? 'assistant' : 'user',
        content: message.content.map((part) => part.text).filter(Boolean).join('\n'),
      })),
    ];
    const answer = await groqChatCompletion({ messages: groqMessages, temperature: 0.2 });
    return { answer };

  }
);
