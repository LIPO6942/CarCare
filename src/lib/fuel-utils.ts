import type { Vehicle, FuelLog } from '@/lib/types';

/**
 * Dictionnaire de référence des capacités de réservoir constructeurs par modèle/catégorie
 */
const KNOWN_MODEL_CAPACITIES: Array<{ keywords: string[]; capacity: number }> = [
  // Mini-citadines (35L - 40L)
  { keywords: ['picanto', 'i10', 'c1', '107', '108', 'aygo', 'panda', '500', 'twingo', 'matiz', 'spark', 'alto'], capacity: 38 },

  // Citadines polyvalentes (45L - 50L)
  { keywords: ['clio', '208', '207', '206', 'rio', 'polo', 'fiesta', 'c3', 'i20', 'yaris', 'swift', 'punto', 'sandero', 'symbol', 'fabia', 'corsa', 'ibiza', 'micra'], capacity: 48 },

  // Compactes et berlines moyennes (50L - 55L)
  { keywords: ['golf', 'megane', '308', '307', 'focus', 'astra', 'leon', 'ceed', 'tipo', 'i30', 'corolla', 'auris', 'civic', 'c4', 'octavia', 'a3', 'serie 1', 'classe a'], capacity: 52 },

  // Berlines familiales et routières (60L - 70L)
  { keywords: ['passat', 'talisman', 'laguna', '508', '407', 'mondeo', 'insignia', 'superb', 'serie 3', 'serie 5', 'classe c', 'classe e', 'a4', 'a6', 'camry', 'avensis', 'accord'], capacity: 62 },

  // Crossover & SUV compacts (50L - 60L)
  { keywords: ['qashqai', 'tucson', 'sportage', 'tiguan', '3008', '2008', 'kadjar', 'captur', 'duster', 'ateca', 'kuga', 'rav4', 'cr-v', 'karoq', 'x1', 'x3', 'gla', 'glc'], capacity: 56 },

  // Grands SUV et 4x4 / Pickups (70L - 85L)
  { keywords: ['touareg', 'prado', 'land cruiser', 'patrol', 'hilux', 'd-max', 'ranger', 'navara', 'l200', 'santa fe', 'sorento', 'pajero', 'x5', 'gle', 'q7'], capacity: 75 },
];

/**
 * Calcule ou estime la capacité du réservoir d'un véhicule (en Litres).
 * Priorité :
 * 1. Valeur explicitement configurée sur le véhicule (estimatedTankCapacity)
 * 2. Reconnaissance de la marque / modèle dans la base de données constructeurs
 * 3. Estimation technique réaliste selon la puissance fiscale (CV)
 * 4. Détection dynamique à partir des pleins réels (comme borne inférieure)
 */
export function getVehicleTankCapacity(vehicle?: Partial<Vehicle> | null, fuelLogs?: FuelLog[]): number {
  // 1. Valeur utilisateur prioritaire
  if (vehicle?.estimatedTankCapacity && vehicle.estimatedTankCapacity > 0) {
    return Math.round(vehicle.estimatedTankCapacity);
  }

  let baseline = 50; // Valeur par défaut standard

  // 2. Reconnaissance automatique du modèle / marque
  const modelStr = `${vehicle?.brand || ''} ${vehicle?.model || ''}`.toLowerCase();
  const matched = KNOWN_MODEL_CAPACITIES.find(entry =>
    entry.keywords.some(kw => modelStr.includes(kw))
  );

  if (matched) {
    baseline = matched.capacity;
  } else {
    // 3. Estimation selon la puissance fiscale (CV)
    const fiscalPower = vehicle?.fiscalPower || 6;
    if (fiscalPower <= 4) {
      baseline = 40;
    } else if (fiscalPower <= 5) {
      baseline = 45;
    } else if (fiscalPower <= 7) {
      baseline = 50;
    } else if (fiscalPower <= 9) {
      baseline = 58;
    } else {
      baseline = 65;
    }
  }

  // 4. Détection dynamique si des pleins très volumineux ont été observés
  if (fuelLogs && fuelLogs.length > 0) {
    fuelLogs.forEach(log => {
      if (log.quantity > 0) {
        const gauge = (log.gaugeLevelBefore !== undefined && log.gaugeLevelBefore !== null)
          ? log.gaugeLevelBefore
          : 0.1;

        // Le réservoir contient au moins la quantité ajoutée + le résiduel
        const lowerBound = log.quantity / Math.max(0.1, (1 - gauge));

        // Si l'utilisateur a fait un très gros plein (>= 35L) avec jauge basse (<= 25%), c'est un plein complet
        if (log.quantity >= 35 && gauge <= 0.25 && lowerBound > baseline && lowerBound <= 120) {
          baseline = Math.max(baseline, Math.round(lowerBound));
        } else if (log.quantity >= baseline) {
          // Si une seule recharge dépasse la capacité estimée, ajuster la capacité
          baseline = Math.max(baseline, Math.round(log.quantity * 1.1));
        }
      }
    });
  }

  return Math.min(120, Math.max(35, baseline));
}

const DEFAULT_GAUGE_BEFORE = 0.125;

function getSafeGauge(log: FuelLog): number {
  if (
    log.gaugeLevelBefore !== undefined &&
    log.gaugeLevelBefore !== null &&
    log.gaugeLevelBefore >= 0 &&
    log.gaugeLevelBefore <= 1
  ) {
    return log.gaugeLevelBefore;
  }
  return DEFAULT_GAUGE_BEFORE;
}

function getFuelAfterRefill(gaugeBefore: number, quantityAdded: number, tankCapacity: number): number {
  const rawAfter = gaugeBefore * tankCapacity + quantityAdded;
  // Tolérance de 5% pour la goulotte / marge d'estimation, sans jamais rogner les litres réellement achetés
  const physicalMax = Math.max(tankCapacity * 1.05, quantityAdded);
  return Math.min(physicalMax, rawAfter);
}

/**
 * Trie les pleins de manière déterministe (kilométrage puis date) et fusionne
 * les pleins saisis exactement au même kilométrage afin d'éviter la perte de litres
 * ou des distances nulles dans le calcul des intervalles.
 */
export function normalizeFuelLogsForConsumption(fuelLogs: FuelLog[]): FuelLog[] {
  if (!fuelLogs || fuelLogs.length === 0) return [];

  const validSorted = [...fuelLogs]
    .filter(log => log.mileage > 0 && log.quantity > 0)
    .sort((a, b) => {
      if (a.mileage !== b.mileage) return a.mileage - b.mileage;
      const tA = a.date ? new Date(a.date).getTime() : 0;
      const tB = b.date ? new Date(b.date).getTime() : 0;
      return (isNaN(tA) ? 0 : tA) - (isNaN(tB) ? 0 : tB);
    });

  if (validSorted.length === 0) return [];

  const merged: FuelLog[] = [];
  for (const log of validSorted) {
    const prev = merged[merged.length - 1];
    if (prev && prev.mileage === log.mileage) {
      merged[merged.length - 1] = {
        ...prev,
        date: log.date || prev.date,
        quantity: prev.quantity + log.quantity,
        totalCost: (prev.totalCost || 0) + (log.totalCost || 0),
        pricePerLiter: log.pricePerLiter || prev.pricePerLiter,
        gaugeLevelBefore: prev.gaugeLevelBefore ?? log.gaugeLevelBefore,
      };
    } else {
      merged.push({ ...log });
    }
  }

  return merged;
}

function isImpossibleGap(prev: FuelLog, curr: FuelLog, tankCapacity: number): boolean {
  const distance = curr.mileage - prev.mileage;
  if (distance <= 0) return true;
  // Plus de 1 400 km entre deux pleins est impossible sans ravitaillement intermédiaire non saisi
  if (distance > 1400) return true;

  const prevGauge = getSafeGauge(prev);
  const currGauge = getSafeGauge(curr);
  const fuelAfterPrev = getFuelAfterRefill(prevGauge, prev.quantity, tankCapacity);

  // Consommation minimale physique même avec ±15% de tolérance de lecture sur la jauge d'arrivée
  const minFuelNeeded = (distance * 3.0) / 100;
  const maxBurnableWithTolerance = (fuelAfterPrev - currGauge * tankCapacity) + (0.15 * tankCapacity);

  if (distance >= 250 && maxBurnableWithTolerance < minFuelNeeded) {
    return true;
  }

  return false;
}

/**
 * Calcule la consommation réelle (L/100km) pour un intervalle précis entre deux pleins consécutifs [i-1, i].
 * 
 * Formule exacte avec prise en compte du carburant résiduel (Jauge) :
 * - Carburant au début de l'intervalle (après le plein i-1) : F_start = min(Cap*1.05, G_{i-1} * Cap + Q_{i-1})
 * - Carburant à la fin de l'intervalle (avant le plein i) : F_end = G_i * Cap
 * - Volume consommé = F_start - F_end
 * - Consommation = (Volume consommé / Distance) * 100
 */
export function calculateIntervalConsumption(
  previousLog: FuelLog,
  currentLog: FuelLog,
  tankCapacity: number
): { consumption: number; distance: number; consumedFuel: number; isReliable?: boolean } | null {
  const distance = currentLog.mileage - previousLog.mileage;
  if (distance <= 0) return null;

  const prevGauge = getSafeGauge(previousLog);
  const currGauge = getSafeGauge(currentLog);

  const fuelAfterPrev = getFuelAfterRefill(prevGauge, previousLog.quantity, tankCapacity);
  const rawConsumed = fuelAfterPrev - (currGauge * tankCapacity);

  let consumedFuel = rawConsumed;
  let isReliable = true;

  // Sécurité anti-aberration : en cas de jauge d'arrivée incohérente (bilan <= 0),
  // ne jamais substituer currentLog.quantity (qui correspond aux prochains km !),
  // utiliser la quantité du plein précédent qui a effectivement servi à cet intervalle.
  if (consumedFuel <= 0) {
    consumedFuel = previousLog.quantity;
    isReliable = false;
  }

  const rawConsumption = (consumedFuel / distance) * 100;

  if (rawConsumption < 2.5 || rawConsumption > 25.0 || distance < 25 || isImpossibleGap(previousLog, currentLog, tankCapacity)) {
    isReliable = false;
  }

  let consumption = rawConsumption;

  // Plage de plausibilité automobile
  if (consumption < 2.0) consumption = 2.0;
  if (consumption > 35.0) consumption = 35.0;

  return {
    consumption: parseFloat(consumption.toFixed(2)),
    distance,
    consumedFuel: parseFloat(consumedFuel.toFixed(2)),
    isReliable,
  };
}

/**
 * Calcule la consommation récente (« par dernier 100 km ») de manière fiable.
 * - Si le dernier intervalle couvre >= 100 km et est cohérent, il est utilisé directement.
 * - Si le dernier ajout est un petit appoint (< 100 km) ou a une jauge contradictoire (bilan <= 0),
 *   agrège à rebours les pleins contigus sur >= 100 km pour lisser le bruit de jauge.
 */
export function calculateLatestConsumption(
  fuelLogs: FuelLog[],
  tankCapacity: number
): {
  consumption: number;
  distance: number;
  consumedFuel: number;
  costPer100km: number | null;
  previousLog: FuelLog;
  lastLog: FuelLog;
} | null {
  const logs = normalizeFuelLogsForConsumption(fuelLogs);
  if (logs.length < 2) return null;

  const n = logs.length;
  const lastLog = logs[n - 1];
  const immediatePrev = logs[n - 2];

  const immediateResult = calculateIntervalConsumption(immediatePrev, lastLog, tankCapacity);
  if (!immediateResult) return null;

  if (
    immediateResult.isReliable &&
    immediateResult.distance >= 100 &&
    immediateResult.consumption >= 2.8 &&
    immediateResult.consumption <= 22.0
  ) {
    const refPrice = lastLog.pricePerLiter || immediatePrev.pricePerLiter || 0;
    return {
      consumption: immediateResult.consumption,
      distance: immediateResult.distance,
      consumedFuel: immediateResult.consumedFuel,
      costPer100km: refPrice > 0 ? parseFloat((immediateResult.consumption * refPrice).toFixed(2)) : null,
      previousLog: immediatePrev,
      lastLog,
    };
  }

  // Si le dernier segment est un oubli manifeste de plein, ne pas le diluer avec les précédents :
  // tenter d'extraire la dernière fenêtre fiable juste avant si elle existe, sinon garder l'intervalle borné.
  if (!isImpossibleGap(immediatePrev, lastLog, tankCapacity)) {
    let accumulatedQty = immediatePrev.quantity;
    const endGauge = getSafeGauge(lastLog);

    for (let startIdx = n - 3; startIdx >= 0; startIdx--) {
      const candidateStart = logs[startIdx];
      const nextAfterStart = logs[startIdx + 1];

      if (isImpossibleGap(candidateStart, nextAfterStart, tankCapacity)) {
        break;
      }

      accumulatedQty += candidateStart.quantity;
      const totalDist = lastLog.mileage - candidateStart.mileage;
      if (totalDist <= 0) continue;

      const startGauge = getSafeGauge(candidateStart);
      const startOverflowAdj =
        getFuelAfterRefill(startGauge, candidateStart.quantity, tankCapacity) -
        (startGauge * tankCapacity + candidateStart.quantity);
      const totalConsumed = accumulatedQty + tankCapacity * (startGauge - endGauge) + startOverflowAdj;

      if (totalDist >= 100 && totalConsumed > 0) {
        const avgCons = (totalConsumed / totalDist) * 100;
        if (avgCons >= 2.8 && avgCons <= 22.0) {
          const rounded = parseFloat(avgCons.toFixed(2));
          const refPrice = lastLog.pricePerLiter || candidateStart.pricePerLiter || 0;
          return {
            consumption: rounded,
            distance: totalDist,
            consumedFuel: parseFloat(totalConsumed.toFixed(2)),
            costPer100km: refPrice > 0 ? parseFloat((rounded * refPrice).toFixed(2)) : null,
            previousLog: candidateStart,
            lastLog,
          };
        }
      }
    }
  } else {
    // Chercher le plus récent intervalle fiable précédent si le dernier est un oubli de plein
    for (let idx = n - 2; idx >= 1; idx--) {
      const prevRes = calculateIntervalConsumption(logs[idx - 1], logs[idx], tankCapacity);
      if (prevRes && prevRes.isReliable) {
        const refPrice = lastLog.pricePerLiter || logs[idx].pricePerLiter || 0;
        return {
          consumption: prevRes.consumption,
          distance: prevRes.distance,
          consumedFuel: prevRes.consumedFuel,
          costPer100km: refPrice > 0 ? parseFloat((prevRes.consumption * refPrice).toFixed(2)) : null,
          previousLog: logs[idx - 1],
          lastLog: logs[idx],
        };
      }
    }
  }

  const refPrice = lastLog.pricePerLiter || immediatePrev.pricePerLiter || 0;
  return {
    consumption: immediateResult.consumption,
    distance: immediateResult.distance,
    consumedFuel: immediateResult.consumedFuel,
    costPer100km: refPrice > 0 ? parseFloat((immediateResult.consumption * refPrice).toFixed(2)) : null,
    previousLog: immediatePrev,
    lastLog,
  };
}

/**
 * Calcule la consommation moyenne globale (L/100km) sur l'ensemble de l'historique des pleins.
 * 
 * Améliorations de robustesse :
 * - Fusion des pleins effectués au même kilométrage
 * - Découpage en segments contigus valides (les pleins oubliés ou fautes de frappe kilométriques n'empoisonnent plus la moyenne à vie)
 * - Annulation télescopique des erreurs de jauge intermédiaires dans chaque segment valide
 * - Secours propre sur les pleins déjà consommés (Q_0..Q_{N-2}) en cas d'incohérence
 */
export function calculateAverageFuelConsumption(
  fuelLogs: FuelLog[],
  tankCapacity: number
): number | null {
  const sortedLogs = normalizeFuelLogsForConsumption(fuelLogs);
  if (sortedLogs.length < 2) return null;

  const segments: FuelLog[][] = [[sortedLogs[0]]];
  for (let i = 1; i < sortedLogs.length; i++) {
    if (isImpossibleGap(sortedLogs[i - 1], sortedLogs[i], tankCapacity)) {
      segments.push([sortedLogs[i]]);
    } else {
      segments[segments.length - 1].push(sortedLogs[i]);
    }
  }

  let totalValidDistance = 0;
  let totalValidConsumed = 0;

  for (const seg of segments) {
    if (seg.length < 2) continue;

    const segDistance = seg[seg.length - 1].mileage - seg[0].mileage;
    if (segDistance <= 0) continue;

    let sumQuantities = 0;
    for (let i = 0; i < seg.length - 1; i++) {
      sumQuantities += seg[i].quantity;
    }

    const startGauge = getSafeGauge(seg[0]);
    const endGauge = getSafeGauge(seg[seg.length - 1]);

    const firstAfter = getFuelAfterRefill(startGauge, seg[0].quantity, tankCapacity);
    const overflowAdjustment = firstAfter - (startGauge * tankCapacity + seg[0].quantity);
    const segConsumed = sumQuantities + ((startGauge - endGauge) * tankCapacity) + overflowAdjustment;

    if (segConsumed > 0) {
      const segAvg = (segConsumed / segDistance) * 100;
      if (segAvg >= 2.5 && segAvg <= 30.0) {
        totalValidConsumed += segConsumed;
        totalValidDistance += segDistance;
      }
    }
  }

  if (totalValidDistance > 0 && totalValidConsumed > 0) {
    const avg = (totalValidConsumed / totalValidDistance) * 100;
    if (avg >= 2.0 && avg <= 35.0) {
      return parseFloat(avg.toFixed(2));
    }
  }

  // Fallback sur les quantités réellement roulées (tous sauf le dernier plein encore dans le réservoir)
  const totalDistance = sortedLogs[sortedLogs.length - 1].mileage - sortedLogs[0].mileage;
  if (totalDistance <= 0) return null;

  const priorConsumed = sortedLogs.slice(0, -1).reduce((sum, log) => sum + log.quantity, 0);
  const avg = (priorConsumed / totalDistance) * 100;
  if (avg < 2.0 || avg > 35.0) return null;

  return parseFloat(avg.toFixed(2));
}

export interface SmartAutonomieResult {
  remainingRangeKm: number;
  daysUntilEmpty: number;
  currentFuelLiters: number;
  tankCapacity: number;
  fuelPercentage: number;
  initialFuelAfterRefill: number;
  kmPerDay: number;
  estimatedCurrentMileage?: number;
  estimatedDistanceDrivenSinceLog?: number;
  isEstimated?: boolean;
}

/**
 * Calcule l'Autonomie Intelligente ("Smart Autonomie") en temps réel.
 * Prend en compte :
 * 1. Le niveau de jauge avant le dernier plein (gaugeLevelBefore)
 * 2. La quantité ajoutée lors du dernier plein
 * 3. La capacité du réservoir
 * 4. La consommation réelle du véhicule
 * 5. L'estimation des kilomètres parcourus depuis le dernier plein selon l'intensité journalière
 */
export function calculateSmartAutonomie(
  vehicle: Vehicle,
  fuelLogs: FuelLog[],
  tankCapacity: number,
  latestConsumption?: number | null,
  averageConsumption?: number | null
): SmartAutonomieResult | null {
  if (!fuelLogs || fuelLogs.length === 0) return null;

  const normalized = normalizeFuelLogsForConsumption(fuelLogs);
  const sortedLogs = normalized.length > 0
    ? [...normalized].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || a.mileage - b.mileage)
    : [...fuelLogs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || a.mileage - b.mileage);
  const lastLog = sortedLogs[sortedLogs.length - 1];

  // 1. Niveau de carburant dans le réservoir JUSTE APRÈS le dernier plein
  const gaugeBefore = getSafeGauge(lastLog);

  const fuelBeforeRefill = gaugeBefore * tankCapacity;
  const initialFuelAfterRefill = Math.min(tankCapacity, fuelBeforeRefill + lastLog.quantity);

  // 2. Détermination du taux de consommation (L/100km)
  const fiscalPower = vehicle.fiscalPower || 6;
  const isDiesel = vehicle.fuelType === 'Diesel';
  const baselineConsumption = isDiesel ? 5.2 + (fiscalPower - 4) * 0.4 : 7.0 + (fiscalPower - 4) * 0.5;

  const consumptionRate = (latestConsumption && latestConsumption >= 2.5 && latestConsumption <= 25.0)
    ? latestConsumption
    : (averageConsumption && averageConsumption >= 2.5 && averageConsumption <= 25.0)
      ? averageConsumption
      : baselineConsumption;

  // 3. Calcul de l'intensité moyenne en km/jour
  let kmPerDay = 30; // Valeur par défaut
  let avgDaysBetweenLogs = 14;

  if (sortedLogs.length >= 2) {
    const timeStats: number[] = [];
    let totalDist = 0;
    let totalDays = 0;

    for (let i = 1; i < sortedLogs.length; i++) {
      const prev = sortedLogs[i - 1];
      const curr = sortedLogs[i];
      const dist = curr.mileage - prev.mileage;
      const days = Math.max(1, Math.ceil((new Date(curr.date).getTime() - new Date(prev.date).getTime()) / (1000 * 60 * 60 * 24)));
      if (dist > 0) {
        totalDist += dist;
        totalDays += days;
        timeStats.push(days);
      }
    }

    if (totalDays > 0 && totalDist > 0) {
      kmPerDay = Math.max(5, Math.min(250, totalDist / totalDays));
    }
    if (timeStats.length > 0) {
      avgDaysBetweenLogs = timeStats.reduce((a, b) => a + b, 0) / timeStats.length;
    }
  }

  // 4. Estimation de la distance parcourue depuis le dernier plein
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  let logStart: Date;
  if (lastLog.date.includes('T')) {
    const d = new Date(lastLog.date);
    logStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  } else {
    const parts = lastLog.date.split('-').map(Number);
    logStart = (parts.length >= 3 && !isNaN(parts[0]))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date(new Date(lastLog.date).getFullYear(), new Date(lastLog.date).getMonth(), new Date(lastLog.date).getDate());
  }

  // Nombre de jours calendaires révolus depuis le plein (0 le jour même de l'ajout pour afficher le kilométrage exact ajouté)
  const daysPassed = Math.max(0, Math.floor((todayStart.getTime() - logStart.getTime()) / (1000 * 60 * 60 * 24)));

  // Amortissement adaptatif si aucune saisie depuis longtemps
  let adaptiveKmPerDay = kmPerDay;
  const latencyThreshold = avgDaysBetweenLogs * 1.15;
  if (daysPassed > latencyThreshold) {
    const overtime = daysPassed - latencyThreshold;
    const dampingFactor = 1 / (1 + (overtime / (avgDaysBetweenLogs * 0.5)));
    adaptiveKmPerDay = Math.max(2, kmPerDay * dampingFactor);
  }

  const estimatedDistanceDrivenSinceLog = daysPassed * adaptiveKmPerDay;
  const fuelConsumedSinceLog = (estimatedDistanceDrivenSinceLog * consumptionRate) / 100;

  // Carburant restant actuellement
  const currentFuelLiters = Math.max(0, initialFuelAfterRefill - fuelConsumedSinceLog);
  const fuelPercentage = Math.min(100, Math.max(0, (currentFuelLiters / tankCapacity) * 100));

  // Autonomie restante en km
  const remainingRangeKm = (currentFuelLiters / consumptionRate) * 100;
  const daysUntilEmpty = adaptiveKmPerDay > 0 ? (remainingRangeKm / adaptiveKmPerDay) : 99;

  const estimatedCurrentMileage = Math.round(lastLog.mileage + estimatedDistanceDrivenSinceLog);

  return {
    remainingRangeKm: Math.round(remainingRangeKm),
    daysUntilEmpty: parseFloat(daysUntilEmpty.toFixed(1)),
    currentFuelLiters: parseFloat(currentFuelLiters.toFixed(1)),
    tankCapacity,
    fuelPercentage: Math.round(fuelPercentage),
    initialFuelAfterRefill: parseFloat(initialFuelAfterRefill.toFixed(1)),
    kmPerDay: parseFloat(adaptiveKmPerDay.toFixed(1)),
    estimatedCurrentMileage,
    estimatedDistanceDrivenSinceLog: Math.round(estimatedDistanceDrivenSinceLog),
    isEstimated: estimatedDistanceDrivenSinceLog > 0,
  };
}

/**
 * Calcule le niveau moyen de la jauge (en %) au moment où l'utilisateur décide de faire le plein.
 * Permet d'analyser l'habitude de ravitaillement du conducteur (ex: fait le plein à 15% en réserve, ou à 35% quart plein).
 */
export function calculateAverageRefillGaugeLevel(fuelLogs: FuelLog[]): number | null {
  if (!fuelLogs || fuelLogs.length === 0) return null;

  const validLogs = fuelLogs.filter(
    log => log.gaugeLevelBefore !== undefined && log.gaugeLevelBefore !== null && log.gaugeLevelBefore >= 0 && log.gaugeLevelBefore <= 1
  );

  if (validLogs.length === 0) return null;

  const sumGauge = validLogs.reduce((sum, log) => sum + log.gaugeLevelBefore!, 0);
  const avgFraction = sumGauge / validLogs.length;

  return Math.round(avgFraction * 100);
}

/**
 * Retourne un libellé qualitatif de l'habitude de ravitaillement selon le niveau moyen de la jauge
 */
export function getRefillHabitDescription(avgGaugePercentage: number): { label: string; icon: string; text: string } {
  if (avgGaugePercentage < 15) {
    return { label: 'En réserve', icon: '🔴', text: 'Fait le plein en zone de réserve' };
  } else if (avgGaugePercentage < 35) {
    return { label: 'Quart réservoir', icon: '🟡', text: 'Fait le plein au quart du réservoir' };
  } else if (avgGaugePercentage < 60) {
    return { label: 'Mi-réservoir', icon: '🟢', text: 'Fait le plein à moitié de réservoir' };
  } else {
    return { label: 'Plein préventif', icon: '✅', text: 'Fait le plein très tôt par anticipation' };
  }
}

/**
 * Répartit intelligemment les pleins de carburant entre les mois.
 *
 * Logique :
 * - Si un plein est fait AVANT le jour `splitThresholdDay` (défaut : 20),
 *   il est attribué entièrement au mois de la date d'achat.
 * - Si un plein suivant existe dans la même période d'autonomie estimée,
 *   on utilise les jours RÉELS jusqu'au prochain plein comme autonomie réelle
 *   (preuve concrète que le carburant a été consommé avant ce plein suivant).
 * - Sinon, on ventile quantité/coût proportionnellement entre M courant et M+1.
 *
 * @param fuelLogs           Liste brute des pleins (filtrée ou non par véhicule)
 * @param kmPerDay           Intensité journalière en km/jour (40 par défaut)
 * @param splitThresholdDay  Jour du mois à partir duquel on déclenche le split (20 par défaut)
 * @returns Tableau d'objets { totalCost, totalQuantity, date } agrégés par mois
 */
export function splitFuelLogsByMonth(
  fuelLogs: FuelLog[],
  kmPerDay: number = 40,
  splitThresholdDay: number = 20
): { totalCost: number; totalQuantity: number; date: Date }[] {
  const monthlyData: { [key: string]: { totalCost: number; totalQuantity: number; date: Date } } = {};

  const addToMonth = (yearMonth: string, refDate: Date, cost: number, qty: number) => {
    if (!monthlyData[yearMonth]) {
      monthlyData[yearMonth] = {
        totalCost: 0,
        totalQuantity: 0,
        date: new Date(refDate.getFullYear(), refDate.getMonth(), 1),
      };
    }
    monthlyData[yearMonth].totalCost += cost;
    monthlyData[yearMonth].totalQuantity += qty;
  };

  // Trier par date croissante pour pouvoir accéder au plein suivant
  const sorted = [...fuelLogs].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const refConsumptionPer100km = 8; // L/100km référence neutre
  const dailyFuelUse = (kmPerDay * refConsumptionPer100km) / 100; // L/jour

  for (let i = 0; i < sorted.length; i++) {
    const log = sorted[i];
    try {
      const date = new Date(log.date);
      const dayOfMonth = date.getDate();

      // Nombre de jours dans le mois courant
      const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      // Jours restants dans le mois courant (du jour d'achat jusqu'à la fin du mois)
      const daysRemaining = daysInMonth - dayOfMonth;

      // Autonomie ESTIMÉE en jours (sans info sur le plein suivant)
      const estimatedAutonomyDays = dailyFuelUse > 0 ? log.quantity / dailyFuelUse : 15;

      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

      // ── Étape 1 : chercher le plein suivant ──────────────────────────────────
      const nextLog = sorted[i + 1];
      let actualAutonomyDays = estimatedAutonomyDays;

      if (nextLog) {
        const nextDate = new Date(nextLog.date);
        // Jours réels entre ce plein et le suivant
        const daysUntilNext = Math.round(
          (nextDate.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
        );
        // Si le prochain plein arrive AVANT la fin de l'autonomie estimée,
        // c'est la preuve que le carburant a été consommé en daysUntilNext jours.
        if (daysUntilNext < estimatedAutonomyDays) {
          actualAutonomyDays = daysUntilNext;
        }
      }

      // ── Étape 2 : décision de split ──────────────────────────────────────────
      if (dayOfMonth <= splitThresholdDay || actualAutonomyDays <= daysRemaining) {
        // Pas de split : plein avant le seuil OU toute la conso tient dans ce mois
        addToMonth(monthKey, date, log.totalCost, log.quantity);
      } else {
        // Split proportionnel selon les jours réels restants vs l'autonomie réelle
        const ratioCurrentMonth = Math.max(0, Math.min(1, daysRemaining / actualAutonomyDays));
        const ratioNextMonth = 1 - ratioCurrentMonth;

        if (ratioCurrentMonth > 0) {
          addToMonth(monthKey, date, log.totalCost * ratioCurrentMonth, log.quantity * ratioCurrentMonth);
        }
        if (ratioNextMonth > 0) {
          const nextMonthDate = new Date(date.getFullYear(), date.getMonth() + 1, 1);
          const nextMonthKey = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}`;
          addToMonth(nextMonthKey, nextMonthDate, log.totalCost * ratioNextMonth, log.quantity * ratioNextMonth);
        }
      }
    } catch (e) {
      console.error('splitFuelLogsByMonth: date invalide pour le log', log, e);
    }
  }

  return Object.values(monthlyData).sort((a, b) => b.date.getTime() - a.date.getTime());
}


