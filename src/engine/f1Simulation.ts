export type TireCompound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTER' | 'WET';
export type CarPartId =
  | 'frontWing'
  | 'rearWing'
  | 'floor'
  | 'sidepods'
  | 'suspension'
  | 'brakes'
  | 'tires';

export interface CarPartInfo {
  id: CarPartId;
  name: string;
  summary: string;
  effect: string;
}

export const CAR_PARTS: Record<CarPartId, CarPartInfo> = {
  frontWing: {
    id: 'frontWing',
    name: 'Front Wing',
    summary: 'Generates front-axle downforce and shapes airflow around the front tires.',
    effect: 'Higher angle sharpens turn-in but adds drag on straights.',
  },
  rearWing: {
    id: 'rearWing',
    name: 'Rear Wing',
    summary: 'Produces rear downforce for high-speed stability and traction out of corners.',
    effect: 'Higher angle increases cornering grip but lowers top speed.',
  },
  floor: {
    id: 'floor',
    name: 'Venturi Floor & Diffuser',
    summary: 'Accelerates air under the car to create low-pressure suction (ground effect).',
    effect: 'Lower ride height boosts downforce efficiently with minimal drag.',
  },
  sidepods: {
    id: 'sidepods',
    name: 'Sidepods & Cooling',
    summary: 'Channel air to the radiators and guide clean flow toward the rear diffuser.',
    effect: 'Keep the power unit cool without creating excessive aerodynamic drag.',
  },
  suspension: {
    id: 'suspension',
    name: 'Pushrod Suspension',
    summary: 'Controls ride height, pitch, and body roll over bumps and through corners.',
    effect: 'Stiffer settings sharpen response; softer settings improve wet/bumpy grip.',
  },
  brakes: {
    id: 'brakes',
    name: 'Carbon-Carbon Brakes',
    summary: 'Slow the car from 320+ km/h into hairpins using extreme friction.',
    effect: 'Too much front brake bias locks the front tires under heavy braking.',
  },
  tires: {
    id: 'tires',
    name: 'Pirelli-Style Racing Tires',
    summary: 'The only contact patch with the track. Grip depends on compound and temperature.',
    effect: 'Softer compounds are faster but wear out sooner; cold or overheated tires lose grip.',
  },
};

export interface CarSetup {
  frontWing: number; // 0 - 45 deg
  rearWing: number; // 0 - 45 deg
  suspensionStiffness: number; // 1 - 10
  brakeBias: number; // 50 - 65 %
  tirePressure: number; // 18 - 26 psi
  trackWetness: number; // 0 - 100 %
  startingCompound: TireCompound;
}

export const BASELINE_SETUP: CarSetup = {
  frontWing: 22,
  rearWing: 22,
  suspensionStiffness: 6,
  brakeBias: 56,
  tirePressure: 22.0,
  trackWetness: 0,
  startingCompound: 'MEDIUM',
};

export const COMPOUND_META: Record<
  TireCompound,
  {
    label: string;
    short: string;
    color: string;
    gripBonus: number;
    degPerLap: number;
    optMin: number;
    optMax: number;
  }
> = {
  SOFT: { label: 'Soft', short: 'S', color: '#ef4444', gripBonus: -1.15, degPerLap: 3.5, optMin: 85, optMax: 105 },
  MEDIUM: { label: 'Medium', short: 'M', color: '#eab308', gripBonus: -0.55, degPerLap: 2.1, optMin: 88, optMax: 108 },
  HARD: { label: 'Hard', short: 'H', color: '#e2e8f0', gripBonus: 0.0, degPerLap: 1.25, optMin: 92, optMax: 114 },
  INTER: { label: 'Intermediate', short: 'I', color: '#22c55e', gripBonus: 1.5, degPerLap: 1.8, optMin: 55, optMax: 78 },
  WET: { label: 'Full Wet', short: 'W', color: '#3b82f6', gripBonus: 2.9, degPerLap: 1.4, optMin: 40, optMax: 65 },
};

export interface LapPrediction {
  predictedLapTime: number;
  baselineLapTime: number;
  deltaToBaseline: number;
  topSpeedKmh: number;
  corneringG: number;
  downforceN: number;
  dragN: number;
  downforceIndex: number;
  dragIndex: number;
  aeroBalancePct: number;
  tireTempC: number;
  explanation: string;
}

export function formatLapTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(3).padStart(6, '0')}`;
}

export function formatRaceTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = (seconds % 60).toFixed(1).padStart(4, '0');
  return hrs > 0 ? `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs}s` : `${mins}m ${secs}s`;
}

export function predictSetup(setup: CarSetup, windSpeedKmh = 250): LapPrediction {
  const avgWing = (setup.frontWing + setup.rearWing) / 2;
  const optimalWing = 26;
  const wingDiff = Math.abs(avgWing - optimalWing);

  // Rule 1: More wing adds downforce and drag
  const aeroPenalty = Math.pow(wingDiff / 11, 1.4) * 1.65;
  const balanceDiff = setup.frontWing - setup.rearWing;
  const aeroBalancePct = Math.round(50 + balanceDiff * 0.65);

  // Rule 2: Downforce and drag grow with the square of speed
  const speedRatio = Math.pow(windSpeedKmh / 250, 2);
  const downforceN = Math.round((4200 + avgWing * 210) * speedRatio);
  const dragN = Math.round((1350 + avgWing * 78) * speedRatio);

  // Rule 6: Too much front brake balance (>60%) locks front tires
  const brakeLockPenalty = setup.brakeBias > 60 ? (setup.brakeBias - 60) * 0.22 : 0;

  // Suspension & tire pressure
  const suspPenalty = Math.abs(setup.suspensionStiffness - 6) * 0.06;
  const pressPenalty = Math.abs(setup.tirePressure - 22) * 0.09;

  // Rule 7: Rain reduces grip, most of all on slick tires
  let weatherPenalty = 0;
  const wet = setup.trackWetness / 100;
  const isSlick = setup.startingCompound === 'SOFT' || setup.startingCompound === 'MEDIUM' || setup.startingCompound === 'HARD';
  if (wet > 0.05) {
    if (isSlick) weatherPenalty = wet * 11.5;
    else if (setup.startingCompound === 'INTER') weatherPenalty = wet > 0.65 ? (wet - 0.65) * 4.5 : 0;
    else if (setup.startingCompound === 'WET') weatherPenalty = wet < 0.35 ? (0.35 - wet) * 5.0 : 0;
  } else {
    if (setup.startingCompound === 'INTER') weatherPenalty = 3.2;
    if (setup.startingCompound === 'WET') weatherPenalty = 6.4;
  }

  const tireTempC = Math.round(
    78 + avgWing * 0.45 + (24 - setup.tirePressure) * 1.4 - wet * 28
  );
  const meta = COMPOUND_META[setup.startingCompound];
  const thermalPenalty =
    tireTempC < meta.optMin
      ? (meta.optMin - tireTempC) * 0.045
      : tireTempC > meta.optMax
      ? (tireTempC - meta.optMax) * 0.055
      : 0;

  const baseTime = 81.4;
  const predictedLapTime =
    baseTime +
    meta.gripBonus +
    aeroPenalty +
    brakeLockPenalty +
    suspPenalty +
    pressPenalty +
    weatherPenalty +
    thermalPenalty;

  const baselineLapTime = baseTime + COMPOUND_META.MEDIUM.gripBonus + 0.45;
  const topSpeedKmh = Math.round(344 - avgWing * 1.12 - wet * 28);
  const corneringG = Number((3.3 + (avgWing / 45) * 1.8 - wet * 1.1).toFixed(2));

  let explanation = 'Balanced setup for mixed corners and straights.';
  if (wet > 0.2 && isSlick) explanation = 'Slick tires lose massive grip on a wet track — switch to Inter or Wet.';
  else if (setup.brakeBias > 60) explanation = 'High front brake bias risks locking the front tires into heavy braking zones.';
  else if (avgWing > 33) explanation = 'High downforce boosts cornering G but increases drag, lowering top speed.';
  else if (avgWing < 14) explanation = 'Low wing minimizes drag for high top speed but reduces cornering grip.';

  return {
    predictedLapTime,
    baselineLapTime,
    deltaToBaseline: predictedLapTime - baselineLapTime,
    topSpeedKmh,
    corneringG,
    downforceN,
    dragN,
    downforceIndex: Math.round((avgWing / 45) * 100),
    dragIndex: Math.round((avgWing / 45) * 90 + 10),
    aeroBalancePct,
    tireTempC,
    explanation,
  };
}

export interface PitStop {
  lap: number;
  compound: TireCompound;
}

export interface StrategyPlan {
  id: string;
  name: string;
  color: string;
  startCompound: TireCompound;
  stops: PitStop[];
}

export interface StrategyResult {
  plan: StrategyPlan;
  totalTime: number;
  gapToWinner: number;
  isWinner: boolean;
  points: { lap: number; lapTime: number; cumulativeTime: number; pitted: boolean }[];
}

export function simulateStrategies(
  setup: CarSetup,
  plans: StrategyPlan[],
  totalLaps: number,
  rainStartLap: number | null,
  rainDuration: number
): StrategyResult[] {
  const pred = predictSetup(setup);
  const carBase = pred.predictedLapTime - COMPOUND_META[setup.startingCompound].gripBonus;
  const pitLoss = 21.2;

  const results = plans.map((plan) => {
    let comp = plan.startCompound;
    let wear = 100;
    let cumTime = 0;
    const points: { lap: number; lapTime: number; cumulativeTime: number; pitted: boolean }[] = [];
    const sorted = [...plan.stops].sort((a, b) => a.lap - b.lap);

    for (let lap = 1; lap <= totalLaps; lap++) {
      const isRain = rainStartLap !== null && lap >= rainStartLap && lap < rainStartLap + rainDuration;
      const stop = sorted.find((s) => s.lap === lap);
      let pitted = false;
      if (stop) {
        comp = stop.compound;
        wear = 100;
        cumTime += pitLoss;
        pitted = true;
      }

      const meta = COMPOUND_META[comp];
      // Rule 5: More fuel makes the car heavier and slower early in the race
      const fuelPenalty = ((totalLaps - lap) / totalLaps) * 1.8;
      const wearLoss = Math.pow((100 - wear) / 28, 1.35) * 0.45;
      let weatherPen = 0;
      if (isRain && (comp === 'SOFT' || comp === 'MEDIUM' || comp === 'HARD')) weatherPen = 8.5;
      if (!isRain && comp === 'INTER') weatherPen = 3.5;
      if (!isRain && comp === 'WET') weatherPen = 6.8;

      const lapTime = carBase + meta.gripBonus + fuelPenalty + wearLoss + weatherPen;
      cumTime += lapTime;
      points.push({ lap, lapTime, cumulativeTime: cumTime, pitted });
      wear = Math.max(5, wear - meta.degPerLap);
    }

    return { plan, totalTime: cumTime, gapToWinner: 0, isWinner: false, points };
  });

  const minT = Math.min(...results.map((r) => r.totalTime));
  return results.map((r) => ({
    ...r,
    gapToWinner: r.totalTime - minT,
    isWinner: r.totalTime === minT,
  }));
}

export function optimizeStrategy(
  setup: CarSetup,
  totalLaps: number,
  rainStartLap: number | null,
  rainDuration: number
): StrategyPlan {
  const candidates: StrategyPlan[] = [
    {
      id: 'opt-1',
      name: '1-Stop Optimal',
      color: '#10b981',
      startCompound: 'MEDIUM',
      stops: [{ lap: Math.round(totalLaps * 0.45), compound: 'HARD' }],
    },
    {
      id: 'opt-2',
      name: '2-Stop Aggressive',
      color: '#10b981',
      startCompound: 'SOFT',
      stops: [
        { lap: Math.round(totalLaps * 0.3), compound: 'MEDIUM' },
        { lap: Math.round(totalLaps * 0.65), compound: 'SOFT' },
      ],
    },
  ];
  if (rainStartLap !== null) {
    candidates.push({
      id: 'opt-rain',
      name: 'Rain-Reactive',
      color: '#10b981',
      startCompound: 'MEDIUM',
      stops: [
        { lap: rainStartLap, compound: 'INTER' },
        { lap: Math.min(totalLaps - 2, rainStartLap + rainDuration), compound: 'MEDIUM' },
      ],
    });
  }
  const res = simulateStrategies(setup, candidates, totalLaps, rainStartLap, rainDuration);
  return res.find((r) => r.isWinner)?.plan ?? candidates[0];
}
