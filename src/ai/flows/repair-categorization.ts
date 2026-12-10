'use server';

/**
 * @fileOverview This file contains the Genkit flow for categorizing car repairs.
 *
 * - categorizeRepair - An async function that categorizes a car repair based on user input.
 * - CategorizeRepairInput - The input type for the categorizeRepair function.
 * - CategorizeRepairOutput - The output type for the categorizeRepair function.
 */

import { ai, groqChatCompletion } from '@/ai/genkit';
import { z } from 'genkit';

const CategorizeRepairInputSchema = z.object({
  repairDetails: z
    .string()
    .describe('Detailed description of the car repair or maintenance task.'),
});
export type CategorizeRepairInput = z.infer<typeof CategorizeRepairInputSchema>;

const CategorizeRepairOutputSchema = z.object({
  category: z
    .string()
    .describe(
      'The categorized type of repair (e.g., Moteur, Filtres, Bougies, Courroie de distribution, Freins, Électrique, Suspension, Carrosserie, Intérieur, Échappement, Transmission, Pneus, Batterie, Climatisation, Autre).'
    ),
});
export type CategorizeRepairOutput = z.infer<typeof CategorizeRepairOutputSchema>;

export async function categorizeRepair(input: CategorizeRepairInput): Promise<CategorizeRepairOutput> {
  return categorizeRepairFlow(input);
}

// We call Groq's OpenAI-compatible API directly in the flow

const categorizeRepairFlow = ai.defineFlow(
  {
    name: 'categorizeRepairFlow',
    inputSchema: CategorizeRepairInputSchema,
    outputSchema: CategorizeRepairOutputSchema,
  },
  async ({ repairDetails }) => {
    const system = "Vous êtes un technicien automobile expert. Répondez uniquement par l'une des catégories: Moteur, Filtres, Bougies, Courroie de distribution, Freins, Électrique, Suspension, Carrosserie, Intérieur, Échappement, Transmission, Pneus, Batterie, Climatisation, Autre.";
    const user = 'Repair Details: ' + repairDetails;
    const content = await groqChatCompletion({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0,
    });
    const category = content.split(/\r?\n/)[0].trim();
    if (!category) {
      throw new Error("Groq n'a renvoyé aucune catégorie.");
    }
    return { category };

  }
);
