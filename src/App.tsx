import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BASELINE_SETUP,
  CAR_PARTS,
  type CarPartId,
  type CarSetup,
  COMPOUND_META,
  formatLapTime,
  formatRaceTime,
  optimizeStrategy,
  predictSetup,
  simulateStrategies,
  type StrategyPlan,
  type TireCompound,
} from './engine/f1Simulation';
import { Apex3DViewport, type LiveTelemetryFrame } from './components/Apex3DViewport';
import { TelemetryGraphs, type TelemetrySample } from './components/TelemetryGraphs';
import { StrategyChart } from './components/StrategyChart';

type ActiveView = 'GARAGE' | 'CIRCUIT' | 'WIND_TUNNEL' | 'STRATEGY';

const INITIAL_STRATEGIES: StrategyPlan[] = [
  {
    id: 's1',
    name: '1-Stop (M → H)',
    color: '#00d2be',
    startCompound: 'MEDIUM',
    stops: [{ lap: 24, compound: 'HARD' }],
  },
  {
    id: 's2',
    name: '2-Stop (S → M → S)',
    color: '#e10600',
    startCompound: 'SOFT',
    stops: [
      { lap: 16, compound: 'MEDIUM' },
      { lap: 35, compound: 'SOFT' },
    ],
  },
  {
    id: 's3',
    name: 'Rain Reactive (M → I → M)',
    color: '#38bdf8',
    startCompound: 'MEDIUM',
    stops: [
      { lap: 22, compound: 'INTER' },
      { lap: 34, compound: 'MEDIUM' },
    ],
  },
];

export function App() {
  const [view, setView] = useState<ActiveView>('GARAGE');
  const [setup, setSetup] = useState<CarSetup>(BASELINE_SETUP);
  const [selectedPart, setSelectedPart] = useState<CarPartId>('frontWing');
  const [windSpeed, setWindSpeed] = useState(250);
  const [demoActive, setDemoActive] = useState(false);

  // Strategy state
  const [raceLaps, setRaceLaps] = useState(50);
  const [rainEnabled, setRainEnabled] = useState(false);
  const [rainStartLap] = useState(22);
  const [rainDuration] = useState(12);
  const [strategies, setStrategies] = useState<StrategyPlan[]>(INITIAL_STRATEGIES);

  // Live telemetry state (updated at 10Hz from Circuit or synthesized in other views)
  const [telemetry, setTelemetry] = useState<LiveTelemetryFrame>({
    speed: 285,
    rpm: 11200,
    gear: 7,
    throttle: 100,
    brake: 0,
    gForce: 2.4,
    tireTemp: 94,
    tireWear: 98,
    fuelKg: 104.2,
    lap: 1,
    sector: 1,
    lapTimeSec: 0,
    lastLapSec: null,
  });
  const [history, setHistory] = useState<TelemetrySample[]>([]);

  const prediction = useMemo(() => predictSetup(setup, windSpeed), [setup, windSpeed]);

  const strategyResults = useMemo(
    () =>
      simulateStrategies(
        setup,
        strategies,
        raceLaps,
        rainEnabled ? rainStartLap : null,
        rainDuration
      ),
    [setup, strategies, raceLaps, rainEnabled, rainStartLap, rainDuration]
  );

  const handleTelemetryTick = useCallback((frame: LiveTelemetryFrame) => {
    setTelemetry(frame);
    setHistory((prev) => [
      ...prev.slice(-79),
      {
        t: Date.now(),
        speed: frame.speed,
        throttle: frame.throttle,
        brake: frame.brake,
        tireTemp: frame.tireTemp,
      },
    ]);
  }, []);

  // Keep telemetry graphs alive when not in Circuit view
  useEffect(() => {
    if (view === 'CIRCUIT') return;
    const id = setInterval(() => {
      setHistory((prev) => [
        ...prev.slice(-79),
        {
          t: Date.now(),
          speed: prediction.topSpeedKmh * 0.85,
          throttle: 85,
          brake: 0,
          tireTemp: prediction.tireTempC,
        },
      ]);
    }, 250);
    return () => clearInterval(id);
  }, [view, prediction.topSpeedKmh, prediction.tireTempC]);

  // Guided Demo sequence
  useEffect(() => {
    if (!demoActive) return;
    const steps: { delay: number; fn: () => void }[] = [
      { delay: 0, fn: () => { setView('GARAGE'); setSelectedPart('rearWing'); } },
      { delay: 2500, fn: () => { setView('CIRCUIT'); } },
      { delay: 6000, fn: () => { setView('WIND_TUNNEL'); setSetup((s) => ({ ...s, rearWing: 38 })); } },
      { delay: 9500, fn: () => { setView('STRATEGY'); setRainEnabled(true); } },
      { delay: 13000, fn: () => { setDemoActive(false); } },
    ];
    const timers = steps.map((st) => setTimeout(st.fn, st.delay));
    return () => timers.forEach(clearTimeout);
  }, [demoActive]);

  const handleOptimize = () => {
    const best = optimizeStrategy(
      setup,
      raceLaps,
      rainEnabled ? rainStartLap : null,
      rainDuration
    );
    setStrategies((prev) => [best, prev[1], prev[2]]);
  };

  const partInfo = CAR_PARTS[selectedPart];

  return (
    <div className="min-h-screen bg-[#06080c] text-slate-200">
      {/* Top Header */}
      <header className="border-b border-[#1f2633] bg-[#090c12]">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="bg-[#e10600] px-2.5 py-1 font-mono-tech text-xs font-extrabold tracking-widest text-white">
              APEXLAB
            </div>
            <span className="hidden font-mono-tech text-[11px] text-slate-400 sm:inline">
              APEXLAB RACING // SIMULATED_DATA
            </span>
          </div>

          <nav className="flex flex-wrap items-center gap-1">
            {(['GARAGE', 'CIRCUIT', 'WIND_TUNNEL', 'STRATEGY'] as ActiveView[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`border px-3 py-1 font-mono-tech text-xs font-bold transition ${
                  view === v
                    ? 'border-[#e10600] bg-[#e10600] text-white'
                    : 'border-[#273042] bg-[#0d1118] text-slate-400 hover:text-white'
                }`}
              >
                {v.replace('_', ' ')}
              </button>
            ))}
          </nav>

          <button
            onClick={() => setDemoActive((d) => !d)}
            className={`border px-3 py-1 font-mono-tech text-xs font-bold ${
              demoActive
                ? 'border-[#00d2be] bg-[#00d2be]/20 text-[#00d2be]'
                : 'border-[#273042] bg-[#0d1118] text-slate-200 hover:border-white'
            }`}
          >
            {demoActive ? 'STOP DEMO' : 'GUIDED DEMO'}
          </button>
        </div>
      </header>

      {/* 3-Column Layout: Left Setup | Center View + Graphs | Right Live Telemetry */}
      <main className="mx-auto grid max-w-[1600px] grid-cols-1 gap-3 p-3 lg:grid-cols-12">
        {/* LEFT: Persistent Car Setup */}
        <aside className="space-y-3 border border-[#1f2633] bg-[#0b0e14] p-3 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-[#1f2633] pb-2">
            <h2 className="font-mono-tech text-xs font-bold tracking-wider text-white">
              CAR_SETUP
            </h2>
            <button
              onClick={() => setSetup(BASELINE_SETUP)}
              className="font-mono-tech text-[10px] font-bold text-slate-400 hover:text-white"
            >
              RESET
            </button>
          </div>

          <div className="border border-[#1f2633] border-l-2 border-l-[#e10600] bg-[#06080c] p-2.5">
            <div className="font-mono-tech text-[10px] text-slate-400">PREDICTED LAP</div>
            <div className="font-mono-tech text-xl font-extrabold text-white">
              {formatLapTime(prediction.predictedLapTime)}
            </div>
            <div
              className={`font-mono-tech text-[11px] font-bold ${
                prediction.deltaToBaseline <= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {prediction.deltaToBaseline <= 0 ? '' : '+'}
              {prediction.deltaToBaseline.toFixed(3)}s vs baseline
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
              {prediction.explanation}
            </p>
          </div>

          <div className="space-y-2.5 font-mono-tech text-[11px]">
            {[
              { label: 'FRONT WING', key: 'frontWing' as const, min: 0, max: 45, step: 1, unit: '°' },
              { label: 'REAR WING', key: 'rearWing' as const, min: 0, max: 45, step: 1, unit: '°' },
              { label: 'SUSPENSION', key: 'suspensionStiffness' as const, min: 1, max: 10, step: 1, unit: '' },
              { label: 'BRAKE BALANCE', key: 'brakeBias' as const, min: 50, max: 65, step: 1, unit: '%' },
              { label: 'TIRE PRESSURE', key: 'tirePressure' as const, min: 18, max: 26, step: 0.5, unit: ' psi' },
              { label: 'TRACK WETNESS', key: 'trackWetness' as const, min: 0, max: 100, step: 5, unit: '%' },
            ].map((item) => (
              <div key={item.key}>
                <div className="mb-1 flex justify-between text-slate-300">
                  <span>{item.label}</span>
                  <span className="font-bold text-white">
                    {setup[item.key]}
                    {item.unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={setup[item.key]}
                  onChange={(e) =>
                    setSetup((s) => ({ ...s, [item.key]: Number(e.target.value) }))
                  }
                  className="f1-slider w-full"
                />
              </div>
            ))}
          </div>

          <div>
            <div className="mb-1.5 font-mono-tech text-[10px] text-slate-400">TIRE COMPOUND</div>
            <div className="grid grid-cols-5 gap-1">
              {(['SOFT', 'MEDIUM', 'HARD', 'INTER', 'WET'] as TireCompound[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setSetup((s) => ({ ...s, startingCompound: c }))}
                  className={`border py-1 font-mono-tech text-xs font-bold ${
                    setup.startingCompound === c
                      ? 'border-white bg-[#1a2230] text-white'
                      : 'border-[#1f2633] bg-[#06080c] text-slate-400'
                  }`}
                >
                  <span
                    className="mr-1 inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: COMPOUND_META[c].color }}
                  />
                  {COMPOUND_META[c].short}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* CENTER: Active View + Live Graphs */}
        <section className="space-y-3 lg:col-span-6">
          {view !== 'STRATEGY' ? (
            <>
              <Apex3DViewport
                mode={view}
                setup={setup}
                prediction={prediction}
                selectedPart={selectedPart}
                onSelectPart={setSelectedPart}
                windSpeed={windSpeed}
                onTelemetryTick={handleTelemetryTick}
              />

              {view === 'GARAGE' && (
                <div className="border border-[#1f2633] bg-[#0b0e14] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2633] pb-2">
                    <span className="font-mono-tech text-xs font-bold text-[#00d2be]">
                      INSPECTED PART: {partInfo.name.toUpperCase()}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(CAR_PARTS) as CarPartId[]).map((pid) => (
                        <button
                          key={pid}
                          onClick={() => setSelectedPart(pid)}
                          className={`border px-1.5 py-0.5 font-mono-tech text-[10px] ${
                            selectedPart === pid
                              ? 'border-[#e10600] bg-[#e10600]/20 text-white'
                              : 'border-[#1f2633] text-slate-400'
                          }`}
                        >
                          {CAR_PARTS[pid].name.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-200">{partInfo.summary}</p>
                  <p className="mt-1 text-xs text-slate-400">{partInfo.effect}</p>
                </div>
              )}

              {view === 'WIND_TUNNEL' && (
                <div className="grid grid-cols-1 gap-2.5 border border-[#1f2633] bg-[#0b0e14] p-3 sm:grid-cols-4">
                  <div className="sm:col-span-2">
                    <div className="mb-1 flex justify-between font-mono-tech text-[11px]">
                      <span className="text-slate-400">WIND SPEED</span>
                      <span className="font-bold text-white">{windSpeed} KM/H</span>
                    </div>
                    <input
                      type="range"
                      min={80}
                      max={340}
                      value={windSpeed}
                      onChange={(e) => setWindSpeed(Number(e.target.value))}
                      className="f1-slider w-full"
                    />
                  </div>
                  <div className="font-mono-tech text-[11px]">
                    <div className="text-slate-400">DOWNFORCE</div>
                    <div className="text-sm font-bold text-emerald-400">{prediction.downforceN} N</div>
                  </div>
                  <div className="font-mono-tech text-[11px]">
                    <div className="text-slate-400">DRAG / BAL</div>
                    <div className="text-sm font-bold text-rose-400">
                      {prediction.dragN} N / {prediction.aeroBalancePct}%
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3 border border-[#1f2633] bg-[#0b0e14] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2633] pb-2">
                <span className="font-mono-tech text-xs font-bold text-white">
                  RACE STRATEGY PLANNER ({raceLaps} LAPS)
                </span>
                <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px]">
                  <label className="flex items-center gap-1 text-slate-400">
                    LAPS:
                    <input
                      type="number"
                      min={20}
                      max={78}
                      value={raceLaps}
                      onChange={(e) => setRaceLaps(Math.max(20, Math.min(78, Number(e.target.value))))}
                      className="w-12 border border-[#273042] bg-[#06080c] px-1 py-0.5 text-white"
                    />
                  </label>
                  <button
                    onClick={() => setRainEnabled((r) => !r)}
                    className={`border px-2 py-0.5 font-bold ${
                      rainEnabled
                        ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                        : 'border-[#273042] bg-[#06080c] text-slate-400'
                    }`}
                  >
                    {rainEnabled ? `RAIN L${rainStartLap}` : 'ADD RAIN'}
                  </button>
                  <button
                    onClick={handleOptimize}
                    className="border border-emerald-500/50 bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300"
                  >
                    OPTIMIZE
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {strategyResults.map((res) => (
                  <div
                    key={res.plan.id}
                    className={`border p-2.5 ${
                      res.isWinner
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-[#1f2633] bg-[#06080c]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono-tech text-[11px]">
                      <span className="font-bold text-white">{res.plan.name}</span>
                      {res.isWinner && <span className="font-bold text-emerald-400">FASTEST</span>}
                    </div>
                    <div className="mt-1 font-mono-tech text-base font-extrabold text-white">
                      {formatRaceTime(res.totalTime)}
                    </div>
                    <div className="font-mono-tech text-[10px] text-slate-400">
                      {res.isWinner ? 'WINNER' : `+${res.gapToWinner.toFixed(1)}s`}
                    </div>
                  </div>
                ))}
              </div>

              <StrategyChart
                results={strategyResults.map((r) => ({
                  ...r,
                  avgLapTime: r.totalTime / raceLaps,
                  pitCount: r.plan.stops.length,
                  points: r.points.map((p) => ({
                    ...p,
                    compound: 'MEDIUM',
                    isRain: rainEnabled && p.lap >= rainStartLap && p.lap < rainStartLap + rainDuration,
                    tireWear: 80,
                  })),
                }))}
                env={{
                  rainEnabled,
                  rainStartLap,
                  rainDuration,
                  rainIntensity: 'LIGHT',
                }}
                totalLaps={raceLaps}
              />
            </div>
          )}

          <TelemetryGraphs history={history} />
        </section>

        {/* RIGHT: Persistent Live Telemetry */}
        <aside className="space-y-3 border border-[#1f2633] bg-[#0b0e14] p-3 lg:col-span-3">
          <div className="border-b border-[#1f2633] pb-2 font-mono-tech text-xs font-bold tracking-wider text-white">
            LIVE_TELEMETRY
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono-tech">
            <div className="border border-[#1f2633] bg-[#06080c] p-2">
              <div className="text-[10px] text-slate-400">SPEED</div>
              <div className="text-lg font-extrabold text-[#00d2be]">
                {Math.round(telemetry.speed)} <span className="text-[10px] text-slate-400">KM/H</span>
              </div>
            </div>
            <div className="border border-[#1f2633] bg-[#06080c] p-2">
              <div className="text-[10px] text-slate-400">GEAR / RPM</div>
              <div className="text-lg font-extrabold text-white">
                G{telemetry.gear} <span className="text-xs text-slate-400">{telemetry.rpm}</span>
              </div>
            </div>
            <div className="border border-[#1f2633] bg-[#06080c] p-2">
              <div className="text-[10px] text-slate-400">THROTTLE</div>
              <div className="text-base font-bold text-emerald-400">{Math.round(telemetry.throttle)}%</div>
            </div>
            <div className="border border-[#1f2633] bg-[#06080c] p-2">
              <div className="text-[10px] text-slate-400">BRAKE</div>
              <div className="text-base font-bold text-[#e10600]">{Math.round(telemetry.brake)}%</div>
            </div>
            <div className="border border-[#1f2633] bg-[#06080c] p-2">
              <div className="text-[10px] text-slate-400">LAT_ACCEL</div>
              <div className="text-base font-bold text-white">{telemetry.gForce} G</div>
            </div>
            <div className="border border-[#1f2633] bg-[#06080c] p-2">
              <div className="text-[10px] text-slate-400">TIRE_TEMP</div>
              <div className="text-base font-bold text-amber-400">{telemetry.tireTemp}°C</div>
            </div>
            <div className="border border-[#1f2633] bg-[#06080c] p-2">
              <div className="text-[10px] text-slate-400">TIRE_WEAR</div>
              <div className="text-base font-bold text-white">{telemetry.tireWear}%</div>
            </div>
            <div className="border border-[#1f2633] bg-[#06080c] p-2">
              <div className="text-[10px] text-slate-400">FUEL_LOAD</div>
              <div className="text-base font-bold text-white">{telemetry.fuelKg} kg</div>
            </div>
          </div>

          <div className="border border-[#1f2633] bg-[#06080c] p-2.5 font-mono-tech text-xs">
            <div className="flex justify-between text-slate-400">
              <span>LAP {telemetry.lap}</span>
              <span>SECTOR {telemetry.sector}/3</span>
            </div>
            <div className="mt-1 flex justify-between font-bold text-white">
              <span>CURRENT</span>
              <span>{telemetry.lapTimeSec.toFixed(2)}s</span>
            </div>
            <div className="mt-0.5 flex justify-between text-slate-400">
              <span>LAST_LAP</span>
              <span>{telemetry.lastLapSec ? `${telemetry.lastLapSec.toFixed(2)}s` : '--.--s'}</span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

export default App;
