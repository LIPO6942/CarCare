'use client';

import { useMemo, useState } from 'react';
import type { Vehicle, FuelLog } from '@/lib/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ComposedChart, Line } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { getVehicleTankCapacity, calculateIntervalConsumption, normalizeFuelLogsForConsumption } from '@/lib/fuel-utils';
import { Fuel, Wallet, Droplets } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FuelConsumptionHistoryModalProps {
  vehicle: Vehicle;
  fuelLogs: FuelLog[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const COLORS = [
  'hsl(var(--chart-1))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
];

export function FuelConsumptionHistoryModal({ vehicle, fuelLogs, open, onOpenChange }: FuelConsumptionHistoryModalProps) {
  const [chartView, setChartView] = useState<'consumption' | 'cost'>('consumption');

  const { consumptionHistory, lastThreeRefills, totalLastThreeCost, estimatedCapacity } = useMemo(() => {
    const allVehicleLogs = fuelLogs
      .filter(log => log.vehicleId === vehicle.id)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || a.mileage - b.mileage);

    const vehicleFuelLogs = normalizeFuelLogsForConsumption(allVehicleLogs);

    const estimatedCapacity = getVehicleTankCapacity(vehicle, vehicleFuelLogs);

    const lastThreeRefills = allVehicleLogs.slice(-3).map((log) => ({
      id: log.id,
      date: new Date(log.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }),
      fullDate: log.date,
      totalCost: parseFloat((log.totalCost || 0).toFixed(2)),
      quantity: parseFloat((log.quantity || 0).toFixed(2)),
      mileage: log.mileage,
      pricePerLiter: log.pricePerLiter,
      gaugeBeforePercent: log.gaugeLevelBefore !== undefined && log.gaugeLevelBefore !== null
        ? Math.round(log.gaugeLevelBefore * 100)
        : null,
    }));

    const totalLastThreeCost = lastThreeRefills.reduce((sum, r) => sum + r.totalCost, 0);

    if (vehicleFuelLogs.length < 2) {
      return { consumptionHistory: [], lastThreeRefills, totalLastThreeCost, estimatedCapacity };
    }

    // Calculate consumption for each interval
    const intervals = [];
    for (let i = 1; i < vehicleFuelLogs.length; i++) {
      const previousLog = vehicleFuelLogs[i - 1];
      const currentLog = vehicleFuelLogs[i];
      const intervalResult = calculateIntervalConsumption(previousLog, currentLog, estimatedCapacity);

      if (intervalResult) {
        const { consumption, distance } = intervalResult;
        const costPer100km = consumption * currentLog.pricePerLiter;

        intervals.push({
          date: new Date(currentLog.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }),
          fullDate: currentLog.date,
          consumption: parseFloat(consumption.toFixed(2)),
          costPer100km: parseFloat(costPer100km.toFixed(2)),
          distance: distance,
          pricePerLiter: currentLog.pricePerLiter,
          totalCost: parseFloat((currentLog.totalCost || 0).toFixed(2)),
          quantity: parseFloat((currentLog.quantity || 0).toFixed(2)),
          mileage: currentLog.mileage,
        });
      }
    }

    return {
      consumptionHistory: intervals.slice(-3),
      lastThreeRefills,
      totalLastThreeCost,
      estimatedCapacity,
    };
  }, [vehicle, fuelLogs]);

  if (consumptionHistory.length === 0 && lastThreeRefills.length === 0) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Historique de Consommation</DialogTitle>
            <DialogDescription>
              {vehicle.brand} {vehicle.model} - {vehicle.licensePlate}
            </DialogDescription>
          </DialogHeader>
          <Card>
            <CardContent className="pt-6">
              <p className="text-center text-sm text-muted-foreground">
                Pas assez de données pour afficher l'historique. Ajoutez au moins 2 pleins de carburant.
              </p>
            </CardContent>
          </Card>
        </DialogContent>
      </Dialog>
    );
  }

  const effectiveView = consumptionHistory.length === 0 ? 'cost' : chartView;
  const activeChartData = effectiveView === 'cost' ? lastThreeRefills : consumptionHistory;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-4 sm:p-6 overflow-y-auto">
        <DialogHeader className="pb-2">
          <div className="flex items-center justify-between gap-2 flex-wrap pr-6">
            <DialogTitle className="text-base sm:text-lg">3 Derniers Pleins & Consommations</DialogTitle>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted/80 text-muted-foreground border">
              <Fuel className="h-3 w-3 text-primary shrink-0" />
              Réservoir : <strong className="text-foreground font-semibold">{estimatedCapacity} L</strong>
            </span>
          </div>
          <DialogDescription className="text-xs">
            {vehicle.brand} {vehicle.model} - {vehicle.licensePlate}
          </DialogDescription>
        </DialogHeader>

        <Card className="border">
          <CardContent className="p-3 sm:p-4 space-y-4">
            {/* Switch entre graphique Conso (L/100km) et Montant des pleins (Dt) */}
            {consumptionHistory.length > 0 && lastThreeRefills.length > 0 && (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex p-0.5 rounded-lg bg-muted border text-xs">
                  <button
                    type="button"
                    onClick={() => setChartView('consumption')}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-all",
                      effectiveView === 'consumption'
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Droplets className="h-3.5 w-3.5 text-primary" />
                    Conso (L/100km)
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartView('cost')}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-all",
                      effectiveView === 'cost'
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Wallet className="h-3.5 w-3.5 text-emerald-500" />
                    Pleins (Dt)
                  </button>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {effectiveView === 'cost' ? 'Montants payés à la pompe' : 'Consommation sur les 3 derniers intervalles'}
                </span>
              </div>
            )}

            {activeChartData.length > 0 && (
              <div className="h-[200px] sm:h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={activeChartData} margin={{ top: 15, right: 20, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="date"
                      stroke="hsl(var(--foreground))"
                      tick={{ fill: 'hsl(var(--foreground))', fontSize: 11 }}
                    />
                    <YAxis
                      stroke="hsl(var(--foreground))"
                      tick={{ fill: 'hsl(var(--foreground))', fontSize: 11 }}
                      label={{
                        value: effectiveView === 'cost' ? 'Dt' : 'L/100km',
                        angle: -90,
                        position: 'insideLeft',
                        style: { fill: 'hsl(var(--foreground))', fontSize: 11 }
                      }}
                    />
                    <Tooltip
                      cursor={{ fill: 'hsl(var(--muted))' }}
                      contentStyle={{
                        background: 'hsl(var(--background))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 'var(--radius)',
                        color: 'hsl(var(--foreground))',
                        fontSize: '12px',
                        padding: '8px'
                      }}
                      formatter={(value: number, _name: string, props: any) => {
                        if (effectiveView === 'cost') {
                          return [
                            `${value.toFixed(2)} Dt (${props.payload.quantity?.toFixed(2) ?? '-'} L)`,
                            props.payload.mileage ? `Compteur : ${props.payload.mileage.toLocaleString('fr-FR')} km` : 'Montant'
                          ];
                        }
                        const costInfo = props.payload.costPer100km ?
                          ` (≈ ${props.payload.costPer100km.toFixed(2)} Dt/100km)` : '';
                        return [
                          `${value.toFixed(2)} L/100km${costInfo}`,
                          `Distance: ${props.payload.distance} km`
                        ];
                      }}
                      labelFormatter={(label) => `Plein du : ${label}`}
                    />
                    <Bar
                      dataKey={effectiveView === 'cost' ? 'totalCost' : 'consumption'}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={60}
                    >
                      {activeChartData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Bar>
                    <Line
                      type="monotone"
                      dataKey={effectiveView === 'cost' ? 'totalCost' : 'consumption'}
                      stroke="hsl(var(--primary))"
                      strokeWidth={2.5}
                      dot={{ fill: 'hsl(var(--primary))', r: 5 }}
                      activeDot={{ r: 7 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* 3 Dernières Consommations (L/100km) */}
            {consumptionHistory.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Droplets className="h-3.5 w-3.5 text-primary" />
                    Consommation par intervalle
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {consumptionHistory.map((item, index) => {
                    let trendIndicator = '';
                    let trendColor = '';
                    if (index > 0) {
                      const diff = item.consumption - consumptionHistory[index - 1].consumption;
                      if (diff > 0.5) {
                        trendIndicator = '↗️';
                        trendColor = 'text-red-500';
                      } else if (diff < -0.5) {
                        trendIndicator = '↘️';
                        trendColor = 'text-green-500';
                      } else {
                        trendIndicator = '→';
                        trendColor = 'text-blue-500';
                      }
                    }

                    return (
                      <div key={index} className="text-center p-2 sm:p-2.5 rounded-lg border bg-card relative" style={{ borderColor: COLORS[index % COLORS.length] }}>
                        {trendIndicator && (
                          <div className={`absolute top-1.5 right-1.5 text-xs sm:text-sm ${trendColor}`} title={
                            trendIndicator === '↗️' ? 'Consommation en hausse' :
                              trendIndicator === '↘️' ? 'Consommation en baisse' :
                                'Consommation stable'
                          }>
                            {trendIndicator}
                          </div>
                        )}
                        <div className="text-[11px] font-medium text-muted-foreground">{item.date}</div>
                        <div className="text-lg sm:text-xl font-bold mt-0.5" style={{ color: COLORS[index % COLORS.length] }}>
                          {item.consumption.toFixed(2)}
                        </div>
                        <div className="text-[10px] text-muted-foreground">L/100km</div>
                        <div className="text-[11px] font-semibold text-primary mt-1">
                          ≈ {item.costPer100km.toFixed(2)} Dt/100km
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {item.distance} km
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3 Derniers Pleins en terme de Dt */}
            {lastThreeRefills.length > 0 && (
              <div className="space-y-2 pt-2 border-t">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-emerald-500" />
                    {lastThreeRefills.length === 1 ? 'Dernier plein (en Dt)' : `${lastThreeRefills.length} derniers pleins (en Dt)`}
                  </span>
                  <span className="text-[11px] text-muted-foreground font-medium">
                    Total : <strong className="text-foreground">{totalLastThreeCost.toFixed(2)} Dt</strong>
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {lastThreeRefills.map((refill, index) => (
                    <div
                      key={refill.id || index}
                      className="text-center p-2 sm:p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5"
                    >
                      <div className="text-[11px] font-medium text-muted-foreground">{refill.date}</div>
                      <div className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {refill.totalCost.toFixed(2)} <span className="text-xs font-semibold">Dt</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        {refill.quantity.toFixed(1)} L
                        {refill.gaugeBeforePercent !== null && ` · jauge ${refill.gaugeBeforePercent}%`}
                      </div>
                      {refill.mileage > 0 && (
                        <div className="text-[10px] text-muted-foreground/80">
                          {refill.mileage.toLocaleString('fr-FR')} km
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  );
}
