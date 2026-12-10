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

const MaintenanceContextItemSchema = z.object({
  date: z.string(),
  mileage: z.number(),
  task: z.string(),
  replacedItems: z.array(z.string()).optional(),
  notes: z.string().optional(),
  nextDueDate: z.string().optional(),
  nextDueMileage: z.number().optional(),
});

const RepairContextItemSchema = z.object({
  date: z.string(),
  mileage: z.number(),
  category: z.string(),
  description: z.string(),
});

const SuggestMaintenanceTasksInputSchema = z.object({
  brand: z.string().describe("La marque de la voiture."),
  model: z.string().describe("Le modèle de la voiture."),
  year: z.number().optional().describe("L'année du véhicule."),
  fuelType: z.string().optional().describe("Le type de carburant (Essence, Diesel, Hybride, Électrique)."),
  fiscalPower: z.number().optional().describe("La puissance fiscale (CV)."),
  hasFuelFilter: z.boolean().optional().describe("Indique si le véhicule dispose d'un filtre à carburant remplaçable."),
  latestMileage: z.number().optional().describe("Le dernier kilométrage connu du véhicule."),
  nextVidangeNotes: z.string().optional().describe("Notes sur la prochaine vidange ou entretien."),
  issueDescription: z.string().describe('Une description du problème que l\'utilisateur rencontre avec sa voiture.'),
  maintenanceHistory: z.array(MaintenanceContextItemSchema).optional().describe("Historique des entretiens effectués."),
  repairHistory: z.array(RepairContextItemSchema).optional().describe("Historique des réparations effectuées."),
});
export type SuggestMaintenanceTasksInput = z.infer<typeof SuggestMaintenanceTasksInputSchema>;

const SuggestMaintenanceTasksOutputSchema = z.object({
  suggestedTasks: z.array(z.string()).describe('Une liste de tâches d\'entretien ou de réparations potentielles qui pourraient être nécessaires.'),
  error: z.string().optional(),
});
export type SuggestMaintenanceTasksOutput = z.infer<typeof SuggestMaintenanceTasksOutputSchema>;

export async function suggestMaintenanceTasks(input: SuggestMaintenanceTasksInput): Promise<SuggestMaintenanceTasksOutput> {
  try {
    return await suggestMaintenanceTasksFlow(input);
  } catch (err) {
    console.error('suggestMaintenanceTasks Server Action error:', err);
    const message =
      err instanceof Error && err.message
        ? err.message
        : "Impossible d'obtenir des suggestions de l'assistant IA pour le moment.";
    return { suggestedTasks: [], error: message };
  }
}

// Removed provider-specific prompt; we call Groq directly in the flow

const suggestMaintenanceTasksFlow = ai.defineFlow(
  {
    name: 'suggestMaintenanceTasksFlow',
    inputSchema: SuggestMaintenanceTasksInputSchema,
    outputSchema: SuggestMaintenanceTasksOutputSchema,
  },
  async ({
    brand,
    model,
    year,
    fuelType,
    fiscalPower,
    hasFuelFilter,
    latestMileage,
    nextVidangeNotes,
    issueDescription,
    maintenanceHistory,
    repairHistory,
  }) => {
    const system = [
      "Vous êtes un mécanicien automobile expert et conseiller technique.",
      "Vous devez fournir un diagnostic SUR MESURE adapté exactement au véhicule décrit (marque, modèle, année, motorisation, kilométrage actuel) ET à son historique réel d'entretiens et de réparations.",
      "Règles impératives :",
      "1. Tenez compte des caractéristiques exactes du véhicule (ex: ne proposez pas de bougies de préchauffage sur un moteur Essence, ni de filtre à carburant s'il est indiqué sans filtre remplaçable, adaptez selon l'âge et le kilométrage).",
      "2. Croisez systématiquement le symptôme avec les entretiens et réparations déjà effectués (ex: si une pièce ou vidange a été faite récemment à tel kilométrage/date, mentionnez-le et orientez vers d'autres pistes ou un contrôle de cette intervention ; à l'inverse, signalez un entretien manquant ou ancien pertinent par rapport au symptôme).",
      "3. Ordonnez les suggestions de la cause/vérification la plus probable à la moins probable.",
      "4. Répondez exclusivement en français, sous forme de liste concise (une piste ou action claire par ligne, sans introduction ni conclusion, sans puces Markdown complexes).",
      `Date du jour : ${new Date().toLocaleDateString('fr-FR')}.`,
    ].join('\n');

    const vehicleLines = [
      `Véhicule : ${brand} ${model}${year ? ` (${year})` : ''}`,
      fuelType ? `Motorisation : ${fuelType}` : null,
      fiscalPower ? `Puissance fiscale : ${fiscalPower} CV` : null,
      typeof latestMileage === 'number' ? `Kilométrage actuel estimé : ${latestMileage.toLocaleString('fr-FR')} km` : null,
      typeof hasFuelFilter === 'boolean' ? `Filtre à carburant remplaçable : ${hasFuelFilter ? 'Oui' : 'Non'}` : null,
      nextVidangeNotes ? `Notes entretien / vidange : ${nextVidangeNotes}` : null,
    ].filter(Boolean);

    const maintenanceLines =
      maintenanceHistory && maintenanceHistory.length > 0
        ? maintenanceHistory.slice(0, 20).map((m) => {
            const items = m.replacedItems && m.replacedItems.length > 0 ? ` | Pièces: ${m.replacedItems.join(', ')}` : '';
            const notes = m.notes ? ` | Notes: ${m.notes}` : '';
            return `- ${m.date} (${m.mileage} km) : ${m.task}${items}${notes}`;
          })
        : ['- Aucun entretien enregistré'];

    const repairLines =
      repairHistory && repairHistory.length > 0
        ? repairHistory.slice(0, 20).map(
            (r) => `- ${r.date} (${r.mileage} km) [${r.category}] : ${r.description}`
          )
        : ['- Aucune réparation enregistrée'];

    const user = [
      ...vehicleLines,
      '',
      'Historique des entretiens effectués :',
      ...maintenanceLines,
      '',
      'Historique des réparations effectuées :',
      ...repairLines,
      '',
      `Symptôme / Demande de l'utilisateur : ${issueDescription}`,
    ].join('\n');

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
      .map(line => line.replace(/^[-*\d.)\s]+/, '').replace(/\*\*([^*]+)\*\*/g, '$1').trim())
      .filter(Boolean);

    if (suggestedTasks.length === 0) {
      throw new Error("Groq n'a renvoyé aucune suggestion.");
    }
    return { suggestedTasks };

  }
);
