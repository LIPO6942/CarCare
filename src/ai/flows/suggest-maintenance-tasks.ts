'use server';
// This file is machine-generated - edit at your own risk!

/**
 * @fileOverview An AI agent that suggests potential maintenance tasks or repairs based on a user-provided description of a car issue.
 *
 * - suggestMaintenanceTasks - A function that handles the suggestion of maintenance tasks.
 * - SuggestMaintenanceTasksInput - The input type for the suggestMaintenanceTasks function.
 * - SuggestMaintenanceTasksOutput - The return type for the suggestMaintenanceTasks function.
 */

import { ai, groqChatCompletion } from '@/ai/genkit';
import { z } from 'genkit';

const SuggestMaintenanceTasksInputSchema = z.object({
  brand: z.string().describe("La marque de la voiture."),
  model: z.string().describe("Le modèle de la voiture."),
  issueDescription: z.string().describe('Une description du problème que l\'utilisateur rencontre avec sa voiture.'),
});
export type SuggestMaintenanceTasksInput = z.infer<typeof SuggestMaintenanceTasksInputSchema>;

const SuggestMaintenanceTasksOutputSchema = z.object({
  suggestedTasks: z.array(z.string()).describe('Une liste de tâches d\'entretien ou de réparations potentielles qui pourraient être nécessaires.'),
});
export type SuggestMaintenanceTasksOutput = z.infer<typeof SuggestMaintenanceTasksOutputSchema>;

export async function suggestMaintenanceTasks(input: SuggestMaintenanceTasksInput): Promise<SuggestMaintenanceTasksOutput> {
  return suggestMaintenanceTasksFlow(input);
}

// Removed provider-specific prompt; we call Groq directly in the flow

const suggestMaintenanceTasksFlow = ai.defineFlow(
  {
    name: 'suggestMaintenanceTasksFlow',
    inputSchema: SuggestMaintenanceTasksInputSchema,
    outputSchema: SuggestMaintenanceTasksOutputSchema,
  },
  async ({ brand, model, issueDescription }) => {
    const system = [
      "Vous êtes un mécanicien expert.",
      "En vous basant sur la description et les informations du véhicule, suggérez une liste de tâches d'entretien ou de réparations potentielles.",
      "La réponse doit être exclusivement en français.",
      "Retournez les tâches sous forme de liste (une par ligne), sans autre texte.",
    ].join(' ');
    const user = 'Véhicule: ' + brand + ' ' + model + '\nDescription du problème: ' + issueDescription;

    const content = await groqChatCompletion({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0.2,
    });
    const suggestedTasks = content
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => line.replace(/^[-*\d.\s]+/, '').trim())
      .filter(Boolean);

    if (suggestedTasks.length === 0) {
      throw new Error("Groq n'a renvoyé aucune suggestion.");
    }
    return { suggestedTasks };

  }
);
