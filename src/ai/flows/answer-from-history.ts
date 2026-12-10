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
  error: z.string().optional(),
});

export type AnswerFromHistoryInput = z.infer<typeof AnswerFromHistoryInputSchema>;
export type AnswerFromHistoryOutput = z.infer<typeof AnswerFromHistoryOutputSchema>;

export async function answerFromHistory(input: AnswerFromHistoryInput): Promise<AnswerFromHistoryOutput> {
  try {
    return await answerFromHistoryFlow(input);
  } catch (err) {
    console.error('answerFromHistory Server Action error:', err);
    const message =
      err instanceof Error && err.message
        ? err.message
        : "Impossible d'obtenir une réponse de l'assistant IA pour le moment.";
    return { answer: '', error: message };
  }
}

const answerFromHistoryFlow = ai.defineFlow(
  {
    name: 'answerFromHistoryFlow',
    inputSchema: AnswerFromHistoryInputSchema,
    outputSchema: AnswerFromHistoryOutputSchema,
  },
  async ({ history, question, vehicleDataJson }) => {

    const systemPrompt = `You are an expert automotive data analyst called "CarCare Copilot".
Your role is to answer questions about a user's vehicle(s) based *only* on the data provided to you in the prompt.
- The JSON payload can represent either a single vehicle (scope: "single") or all vehicles of the user's fleet (scope: "all", containing "fleetSummary" and a "vehicles" array).
- Each vehicle object includes vehicle details, pre-calculated "summary" totals (repairs, maintenance, fuel, currentYearCost, latestMileage, upcomingMaintenance), as well as repairs, maintenance, fuelLogs, and optional local documents metadata.
- Always rely on the pre-calculated "summary" / "fleetSummary" totals for aggregate numbers when available, so totals are exact.
- You MUST use only the provided data to answer the user's question. Do not make up information.
- If the data provided is not sufficient to answer, state that you don't have enough information in a helpful way.
- Respond in clear, concise French, using short bullet points and **bold** for key figures when helpful.
- ALL CURRENCY VALUES MUST BE IN TND (Tunisian Dinar).
- Today's date is ${new Date().toLocaleDateString('fr-FR')}.`;

    // Limit history to reduce token usage
    const limitedHistory = Array.isArray(history) ? history.slice(-12) : [];

    // Trim vehicle data if too large while keeping pre-calculated summaries intact
    let safeVehicleJson = vehicleDataJson;
    try {
      if (vehicleDataJson && vehicleDataJson.length > 40_000) {
        const data = JSON.parse(vehicleDataJson);
        const trimArray = (arr: any[] | undefined, max: number) => {
          if (!Array.isArray(arr)) return [];
          const sorted = [...arr].sort((a, b) => new Date(b.date || b.createdAt || 0).getTime() - new Date(a.date || a.createdAt || 0).getTime());
          return sorted.slice(0, max);
        };

        if (data?.scope === 'all' && Array.isArray(data?.vehicles)) {
          const trimmedFleet = {
            scope: 'all',
            fleetSummary: data.fleetSummary,
            vehicles: data.vehicles.map((v: any) => ({
              ...v,
              repairs: trimArray(v?.repairs, 25),
              maintenance: trimArray(v?.maintenance, 25),
              fuelLogs: trimArray(v?.fuelLogs, 25),
              documents: trimArray(v?.documents, 20),
            })),
          };
          safeVehicleJson = JSON.stringify(trimmedFleet);
        } else {
          const trimmed = {
            ...data,
            repairs: trimArray(data?.repairs, 50),
            maintenance: trimArray(data?.maintenance, 50),
            fuelLogs: trimArray(data?.fuelLogs, 50),
            documents: trimArray(data?.documents, 30),
          };
          safeVehicleJson = JSON.stringify(trimmed);
        }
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
