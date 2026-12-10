'use client';

import { useState, useRef, useEffect, useCallback, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Bot,
  User,
  Send,
  Loader2,
  AlertTriangle,
  Car,
  Mic,
  MicOff,
  Sparkles,
  RotateCcw,
  Copy,
  Check,
  Layers,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './ui/sheet';
import { Textarea } from './ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { ScrollArea } from './ui/scroll-area';
import { useAuth } from '@/context/auth-context';
import {
  getVehicles,
  getRepairsForVehicle,
  getMaintenanceForVehicle,
  getFuelLogsForVehicle,
  getAllUserRepairs,
  getAllUserMaintenance,
  getAllUserFuelLogs,
} from '@/lib/data';
import { getLocalDocumentsForVehicle } from '@/lib/local-db';
import type { Vehicle, Repair, Maintenance, FuelLog } from '@/lib/types';
import { answerFromHistory } from '@/ai/flows/answer-from-history';
import { cn } from '@/lib/utils';
import { useSpeechRecognition } from '@/hooks/use-speech-recognition';

const ALL_VEHICLES_VALUE = '__all__';

const SINGLE_VEHICLE_PROMPTS = [
  'Combien ai-je dépensé cette année ?',
  'Quelle est ma consommation moyenne ?',
  'Quelles sont mes prochaines échéances ?',
  'Résume mes dernières réparations',
];

const ALL_VEHICLES_PROMPTS = [
  'Quel véhicule me coûte le plus cher ?',
  'Total de mes dépenses cette année ?',
  'Prochaines échéances sur ma flotte ?',
  'Compare les dépenses de mes véhicules',
];

type ChatMessage = {
  role: 'user' | 'model';
  content: { text: string }[];
};

function sumCosts(items: Array<{ cost?: number; totalCost?: number }>): number {
  return Number(
    items.reduce((acc, item) => acc + (item.totalCost ?? item.cost ?? 0), 0).toFixed(3)
  );
}

function isCurrentYear(dateStr?: string): boolean {
  if (!dateStr) return false;
  const year = new Date(dateStr).getFullYear();
  return year === new Date().getFullYear();
}

function buildVehicleSummary(
  vehicle: Vehicle,
  repairs: Repair[],
  maintenance: Maintenance[],
  fuelLogs: FuelLog[],
  documents: Array<{ name: string; type: string; invoiceDate?: string; invoiceAmount?: number; createdAt: string }>
) {
  const totalRepairCost = sumCosts(repairs);
  const totalMaintenanceCost = sumCosts(maintenance);
  const totalFuelCost = sumCosts(fuelLogs);
  const totalLiters = Number(fuelLogs.reduce((acc, log) => acc + (log.quantity || 0), 0).toFixed(2));

  const currentYearCost = Number(
    (
      sumCosts(repairs.filter((r) => isCurrentYear(r.date))) +
      sumCosts(maintenance.filter((m) => isCurrentYear(m.date))) +
      sumCosts(fuelLogs.filter((f) => isCurrentYear(f.date)))
    ).toFixed(3)
  );

  const mileages = [
    ...repairs.map((r) => r.mileage || 0),
    ...maintenance.map((m) => m.mileage || 0),
    ...fuelLogs.map((f) => f.mileage || 0),
  ].filter((m) => m > 0);

  const latestMileage = mileages.length > 0 ? Math.max(...mileages) : null;

  const upcomingMaintenance = maintenance
    .filter((m) => m.nextDueDate || m.nextDueMileage)
    .map((m) => ({
      task: m.task,
      nextDueDate: m.nextDueDate,
      nextDueMileage: m.nextDueMileage,
      lastDate: m.date,
      lastMileage: m.mileage,
    }));

  return {
    id: vehicle.id,
    brand: vehicle.brand,
    model: vehicle.model,
    year: vehicle.year,
    licensePlate: vehicle.licensePlate,
    fuelType: vehicle.fuelType,
    fiscalPower: vehicle.fiscalPower,
    estimatedTankCapacity: vehicle.estimatedTankCapacity,
    nextVidangeNotes: vehicle.nextVidangeNotes,
    hasFuelFilter: vehicle.hasFuelFilter,
    summary: {
      repairsCount: repairs.length,
      maintenanceCount: maintenance.length,
      fuelLogsCount: fuelLogs.length,
      documentsCount: documents.length,
      totalRepairCostTND: totalRepairCost,
      totalMaintenanceCostTND: totalMaintenanceCost,
      totalFuelCostTND: totalFuelCost,
      totalOverallCostTND: Number((totalRepairCost + totalMaintenanceCost + totalFuelCost).toFixed(3)),
      currentYearCostTND: currentYearCost,
      totalFuelLiters: totalLiters,
      latestMileage,
      upcomingMaintenance,
    },
    repairs: repairs.slice(0, 40).map((r) => ({
      date: r.date,
      mileage: r.mileage,
      description: r.description,
      category: r.category,
      cost: r.cost,
    })),
    maintenance: maintenance.slice(0, 40).map((m) => ({
      date: m.date,
      mileage: m.mileage,
      task: m.task,
      cost: m.cost,
      nextDueDate: m.nextDueDate,
      nextDueMileage: m.nextDueMileage,
      replacedItems: m.replacedItems,
      notes: m.notes,
    })),
    fuelLogs: fuelLogs.slice(0, 40).map((f) => ({
      date: f.date,
      mileage: f.mileage,
      quantity: f.quantity,
      pricePerLiter: f.pricePerLiter,
      totalCost: f.totalCost,
      gaugeLevelBefore: f.gaugeLevelBefore,
    })),
    documents: documents.slice(0, 30),
  };
}

async function safeGetDocumentsMeta(vehicleId: string) {
  try {
    const docs = await getLocalDocumentsForVehicle(vehicleId);
    return docs.map((d) => ({
      name: d.name,
      type: d.type,
      invoiceDate: d.invoiceDate,
      invoiceAmount: d.invoiceAmount,
      createdAt: d.createdAt,
    }));
  } catch {
    return [];
  }
}

function sanitizeTextForSpeech(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/\bTND\b/g, 'dinars')
    .replace(/\n+/g, '. ')
    .trim();
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedMessage({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span>{renderInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }

        return <p key={i}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

function ChatbotContent({
  conversation,
  setConversation,
  selectedVehicleId,
  setSelectedVehicleId,
}: {
  conversation: ChatMessage[];
  setConversation: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  selectedVehicleId: string;
  setSelectedVehicleId: React.Dispatch<React.SetStateAction<string>>;
}) {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isLoadingVehicles, setIsLoadingVehicles] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showQuickPrompts, setShowQuickPrompts] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);

  const { transcript, startListening, stopListening, isListening, browserSupportsSpeechRecognition } =
    useSpeechRecognition();
  const [inputValue, setInputValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  const dataCacheRef = useRef<Record<string, string>>({});
  const usedVoiceInputRef = useRef(false);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingIndex(null);
  }, []);

  const speakText = useCallback(
    (text: string, messageIndex: number) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const cleanText = sanitizeTextForSpeech(text);
      if (!cleanText) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'fr-FR';

      const voices = window.speechSynthesis.getVoices();
      const frenchVoice = voices.find((v) => v.lang.toLowerCase().startsWith('fr'));
      if (frenchVoice) {
        utterance.voice = frenchVoice;
      }

      utterance.onend = () => {
        setSpeakingIndex((prev) => (prev === messageIndex ? null : prev));
      };
      utterance.onerror = () => {
        setSpeakingIndex((prev) => (prev === messageIndex ? null : prev));
      };

      setSpeakingIndex(messageIndex);
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  const fetchVehicles = useCallback(async () => {
    if (!user) return;
    setIsLoadingVehicles(true);
    dataCacheRef.current = {};
    const vehiclesData = await getVehicles(user.uid);
    setVehicles(vehiclesData);
    setSelectedVehicleId((current) => {
      if (current === ALL_VEHICLES_VALUE || vehiclesData.some((v) => v.id === current)) {
        return current;
      }
      if (vehiclesData.length > 1) return ALL_VEHICLES_VALUE;
      return vehiclesData[0]?.id ?? '';
    });
    setIsLoadingVehicles(false);
  }, [user, setSelectedVehicleId]);

  useEffect(() => {
    fetchVehicles();
  }, [fetchVehicles]);

  useEffect(() => {
    if (transcript) {
      usedVoiceInputRef.current = true;
      setInputValue(transcript);
    }
  }, [transcript]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [inputValue]);

  useEffect(() => {
    if (endOfMessagesRef.current) {
      endOfMessagesRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [conversation, isGenerating]);

  const buildContextPayload = useCallback(
    async (scopeId: string): Promise<string> => {
      if (!user) throw new Error('Utilisateur non connecté.');
      if (dataCacheRef.current[scopeId]) {
        return dataCacheRef.current[scopeId];
      }

      let payloadJson: string;

      if (scopeId === ALL_VEHICLES_VALUE) {
        const [allRepairs, allMaintenance, allFuelLogs, docsPerVehicle] = await Promise.all([
          getAllUserRepairs(user.uid),
          getAllUserMaintenance(user.uid),
          getAllUserFuelLogs(user.uid),
          Promise.all(vehicles.map((v) => safeGetDocumentsMeta(v.id))),
        ]);

        const vehicleEntries = vehicles.map((vehicle, index) => {
          const vRepairs = allRepairs.filter((r) => r.vehicleId === vehicle.id);
          const vMaintenance = allMaintenance.filter((m) => m.vehicleId === vehicle.id);
          const vFuelLogs = allFuelLogs.filter((f) => f.vehicleId === vehicle.id);
          return buildVehicleSummary(vehicle, vRepairs, vMaintenance, vFuelLogs, docsPerVehicle[index] ?? []);
        });

        const fleetSummary = {
          vehicleCount: vehicles.length,
          totalRepairCostTND: Number(
            vehicleEntries.reduce((acc, v) => acc + v.summary.totalRepairCostTND, 0).toFixed(3)
          ),
          totalMaintenanceCostTND: Number(
            vehicleEntries.reduce((acc, v) => acc + v.summary.totalMaintenanceCostTND, 0).toFixed(3)
          ),
          totalFuelCostTND: Number(
            vehicleEntries.reduce((acc, v) => acc + v.summary.totalFuelCostTND, 0).toFixed(3)
          ),
          totalOverallCostTND: Number(
            vehicleEntries.reduce((acc, v) => acc + v.summary.totalOverallCostTND, 0).toFixed(3)
          ),
          currentYearCostTND: Number(
            vehicleEntries.reduce((acc, v) => acc + v.summary.currentYearCostTND, 0).toFixed(3)
          ),
        };

        payloadJson = JSON.stringify(
          {
            scope: 'all',
            fleetSummary,
            vehicles: vehicleEntries,
          },
          null,
          2
        );
      } else {
        const selectedVehicle = vehicles.find((v) => v.id === scopeId);
        if (!selectedVehicle) {
          throw new Error('Véhicule non trouvé.');
        }

        const [repairs, maintenance, fuelLogs, documents] = await Promise.all([
          getRepairsForVehicle(selectedVehicle.id, user.uid),
          getMaintenanceForVehicle(selectedVehicle.id, user.uid),
          getFuelLogsForVehicle(selectedVehicle.id, user.uid),
          safeGetDocumentsMeta(selectedVehicle.id),
        ]);

        payloadJson = JSON.stringify(
          {
            scope: 'single',
            ...buildVehicleSummary(selectedVehicle, repairs, maintenance, fuelLogs, documents),
          },
          null,
          2
        );
      }

      dataCacheRef.current[scopeId] = payloadJson;
      return payloadJson;
    },
    [user, vehicles]
  );

  const sendQuestion = useCallback(
    async (questionText: string, options?: { fromVoice?: boolean }) => {
      const trimmed = questionText.trim();
      if (!trimmed || isGenerating || !selectedVehicleId) return;

      const shouldSpeakResponse = options?.fromVoice ?? usedVoiceInputRef.current;
      usedVoiceInputRef.current = false;
      if (isListening) {
        stopListening();
      }
      stopSpeaking();

      setError(null);
      setInputValue('');
      setShowQuickPrompts(false);

      const userMessage: ChatMessage = {
        role: 'user',
        content: [{ text: trimmed }],
      };
      const updatedHistory = [...conversation];
      const modelMessageIndex = updatedHistory.length + 1;
      setConversation((prev) => [...prev, userMessage]);
      setIsGenerating(true);

      try {
        const vehicleDataJson = await buildContextPayload(selectedVehicleId);
        const response = await answerFromHistory({
          history: updatedHistory,
          question: trimmed,
          vehicleDataJson,
        });

        if (response.error) {
          setError(response.error);
          return;
        }

        const modelMessage: ChatMessage = {
          role: 'model',
          content: [{ text: response.answer }],
        };
        setConversation((prev) => [...prev, modelMessage]);

        if (shouldSpeakResponse) {
          speakText(response.answer, modelMessageIndex);
        }
      } catch (err) {
        console.error(err);
        const errorMessage = err instanceof Error ? err.message : 'Une erreur inconnue est survenue.';
        setError(errorMessage);
      } finally {
        setIsGenerating(false);
      }
    },
    [
      buildContextPayload,
      conversation,
      isGenerating,
      isListening,
      selectedVehicleId,
      setConversation,
      speakText,
      stopListening,
      stopSpeaking,
    ]
  );

  const handleNewMessage = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(inputValue);
  };

  const handleCopy = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex((prev) => (prev === index ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (isLoadingVehicles) {
    return (
      <div className="flex flex-col h-full p-4 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        <p className="mt-2 text-sm text-muted-foreground">Chargement des véhicules...</p>
      </div>
    );
  }

  if (vehicles.length === 0) {
    return (
      <div className="flex flex-col h-full items-center justify-center p-4 text-center">
        <Car className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="font-semibold text-lg">Aucun véhicule trouvé</h3>
        <p className="text-muted-foreground text-sm mb-4">
          Vous devez ajouter un véhicule avant de pouvoir utiliser le chatbot.
        </p>
        <Button asChild>
          <Link href="/">Ajouter un véhicule</Link>
        </Button>
      </div>
    );
  }

  const isAllSelected = selectedVehicleId === ALL_VEHICLES_VALUE;
  const quickPrompts = isAllSelected ? ALL_VEHICLES_PROMPTS : SINGLE_VEHICLE_PROMPTS;

  return (
    <>
      <div className="px-4 py-3 border-b bg-slate-50/70">
        <Select onValueChange={setSelectedVehicleId} value={selectedVehicleId}>
          <SelectTrigger className="w-full bg-white">
            <SelectValue placeholder="Sélectionnez un véhicule" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VEHICLES_VALUE}>
              <span className="flex items-center gap-2 font-medium">
                <Layers className="h-4 w-4 text-emerald-600" />
                Tous mes véhicules ({vehicles.length})
              </span>
            </SelectItem>
            {vehicles.map((v) => (
              <SelectItem key={v.id} value={v.id}>
                {v.brand} {v.model} ({v.licensePlate})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-4 space-y-4">
          {conversation.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center px-3 py-6">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/15 to-teal-500/15 text-emerald-600 border border-emerald-200/70">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                {isAllSelected ? 'Analysez toute votre flotte' : 'Posez une question sur ce véhicule'}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground max-w-xs">
                Cliquez sur une suggestion ci-dessous ou posez votre propre question.
              </p>

              <div className="mt-5 grid w-full gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => void sendQuestion(prompt, { fromVoice: false })}
                    className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 shadow-sm transition-all duration-150 hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-emerald-900 active:scale-[0.99] disabled:opacity-50"
                  >
                    <span>{prompt}</span>
                    <Send className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {conversation.map((msg, index) => (
            <div
              key={index}
              className={cn(
                'flex items-start gap-2.5',
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              )}
            >
              {msg.role === 'model' && (
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-200/70">
                  <Bot size={17} />
                </div>
              )}

              <div
                className={cn(
                  'group relative rounded-2xl px-3.5 py-2.5 max-w-[82%]',
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-800 border border-slate-200/70'
                )}
              >
                {msg.role === 'model' ? (
                  <>
                    <FormattedMessage text={msg.content[0].text} />
                    <div className="mt-2 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.content[0].text, index)}
                        title="Copier la réponse"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-emerald-700 transition-colors"
                      >
                        {copiedIndex === index ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="text-emerald-700">Copié</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                      {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                        <button
                          type="button"
                          onClick={() =>
                            speakingIndex === index
                              ? stopSpeaking()
                              : speakText(msg.content[0].text, index)
                          }
                          title={speakingIndex === index ? 'Arrêter la lecture' : 'Écouter la réponse'}
                          className={cn(
                            'inline-flex items-center gap-1 text-[11px] font-medium transition-colors',
                            speakingIndex === index
                              ? 'text-emerald-700'
                              : 'text-slate-500 hover:text-emerald-700'
                          )}
                        >
                          {speakingIndex === index ? (
                            <>
                              <VolumeX className="h-3 w-3 animate-pulse" />
                              <span>Arrêter</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3" />
                              <span>Écouter</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content[0].text}</p>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200/80 text-slate-700">
                  <User size={16} />
                </div>
              )}
            </div>
          ))}

          {isGenerating && (
            <div className="flex items-start gap-2.5 justify-start">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-200/70">
                <Bot size={17} />
              </div>
              <div className="rounded-2xl border border-slate-200/70 bg-slate-100 px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                <span>Analyse en cours...</span>
              </div>
            </div>
          )}
          <div ref={endOfMessagesRef} />
        </div>
      </ScrollArea>

      {error && (
        <div className="mx-4 mb-2 rounded-lg border border-destructive/20 bg-destructive/10 p-2.5 text-xs text-destructive flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {conversation.length > 0 && showQuickPrompts && (
        <div className="border-t bg-slate-50/80 px-4 py-2.5 flex flex-wrap gap-1.5">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isGenerating}
              onClick={() => void sendQuestion(prompt, { fromVoice: false })}
              className="rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 transition-colors hover:bg-emerald-50 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      <div className="p-3 sm:p-4 border-t bg-background">
        <form onSubmit={handleNewMessage} className="w-full flex items-end gap-2">
          {conversation.length > 0 && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              title="Questions rapides"
              onClick={() => setShowQuickPrompts((prev) => !prev)}
              className={cn(
                'shrink-0',
                showQuickPrompts && 'border-emerald-400 bg-emerald-50 text-emerald-700'
              )}
            >
              <Sparkles className="h-4 w-4" />
            </Button>
          )}
          <Textarea
            ref={textareaRef}
            value={inputValue}
            onChange={(e) => {
              const val = e.target.value;
              setInputValue(val);
              if (!val.trim()) {
                usedVoiceInputRef.current = false;
              }
            }}
            placeholder={isAllSelected ? 'Question sur tous vos véhicules...' : 'Posez votre question...'}
            rows={1}
            className="flex-1 resize-none text-sm max-h-36 min-h-[40px]"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendQuestion(inputValue);
              }
            }}
          />
          {browserSupportsSpeechRecognition && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              title={isListening ? 'Arrêter la dictée' : 'Dicter une question'}
              onClick={() => {
                if (isListening) {
                  stopListening();
                } else {
                  stopSpeaking();
                  usedVoiceInputRef.current = true;
                  startListening();
                }
              }}
              className={cn('shrink-0', isListening && 'animate-pulse border-emerald-500 text-emerald-600')}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
          )}
          <Button type="submit" size="icon" disabled={isGenerating || !inputValue.trim()} className="shrink-0">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </>
  );
}

export function FloatingChatbot() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [conversation, setConversation] = useState<ChatMessage[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  const handleOpenChange = (open: boolean) => {
    if (!open && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsOpen(open);
  };

  if (!user) return null;

  return (
    <>
      <button
        type="button"
        className="fixed bottom-6 right-6 h-16 w-16 rounded-full shadow-lg z-50 flex items-center justify-center bg-primary hover:bg-primary/90 transition-all"
        onClick={() => setIsOpen(true)}
      >
        <img
          src="https://images.unsplash.com/photo-1542282088-fe8426682b8f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwxNXx8Y2FyfGVufDB8fHx8MTc1NjExNzMxNXww&ixlib=rb-4.1.0&q=80&w=1080"
          alt="Chatbot"
          data-ai-hint="robot chat"
          className="rounded-full h-full w-full object-cover"
        />
        <span className="sr-only">Ouvrir le chatbot</span>
      </button>

      <Sheet open={isOpen} onOpenChange={handleOpenChange}>
        <SheetContent className="sm:max-w-lg p-0 flex flex-col h-full">
          <SheetHeader className="p-4 pr-12 border-b bg-gradient-to-r from-white to-emerald-50/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
                  <Bot className="h-5 w-5" />
                </span>
                <div className="min-w-0 text-left">
                  <SheetTitle className="text-base">CarCare Copilot</SheetTitle>
                  <SheetDescription className="text-xs truncate">
                    {selectedVehicleId === ALL_VEHICLES_VALUE
                      ? 'Analyse sur toute votre flotte'
                      : 'Posez des questions sur votre véhicule'}
                  </SheetDescription>
                </div>
              </div>
              {conversation.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                    }
                    setConversation([]);
                  }}
                  title="Nouvelle discussion"
                  className="h-8 gap-1.5 px-2.5 text-xs text-slate-600 hover:text-slate-900 shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden xs:inline">Nouveau</span>
                </Button>
              )}
            </div>
          </SheetHeader>
          <ChatbotContent
            conversation={conversation}
            setConversation={setConversation}
            selectedVehicleId={selectedVehicleId}
            setSelectedVehicleId={setSelectedVehicleId}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
