import React from 'react';

export interface TelemetrySample {
  t: number;
  speed: number;
  throttle: number;
  brake: number;
  tireTemp: number;
}

interface TelemetryGraphsProps {
  history: TelemetrySample[];
}

function buildPath(
  data: TelemetrySample[],
  accessor: (d: TelemetrySample) => number,
  minVal: number,
  maxVal: number,
  w: number,
  h: number
): string {
  if (data.length < 2) return '';
  const range = Math.max(1, maxVal - minVal);
  return data
    .map((d, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - ((Math.max(minVal, Math.min(maxVal, accessor(d))) - minVal) / range) * h;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

export const TelemetryGraphs: React.FC<TelemetryGraphsProps> = ({ history }) => {
  const w = 260;
  const h = 64;

  const speedPath = buildPath(history, (d) => d.speed, 40, 350, w, h);
  const throttlePath = buildPath(history, (d) => d.throttle, 0, 100, w, h);
  const brakePath = buildPath(history, (d) => d.brake, 0, 100, w, h);
  const tempPath = buildPath(history, (d) => d.tireTemp, 30, 125, w, h);

  const latest = history[history.length - 1];

  return (
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
      {/* Speed */}
      <div className="border border-[#1f2633] bg-[#0b0e14] p-2.5">
        <div className="mb-1.5 flex items-center justify-between font-mono-tech text-[10px]">
          <span className="font-bold text-slate-400">SPEED (KM/H)</span>
          <span className="font-bold text-[#00d2be]">{latest ? Math.round(latest.speed) : 0}</span>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full overflow-visible">
          <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke="#1a212e" strokeDasharray="3 3" />
          <path d={speedPath} fill="none" stroke="#00d2be" strokeWidth={1.8} />
        </svg>
      </div>

      {/* Throttle & Brake */}
      <div className="border border-[#1f2633] bg-[#0b0e14] p-2.5">
        <div className="mb-1.5 flex items-center justify-between font-mono-tech text-[10px]">
          <span className="font-bold text-slate-400">THROTTLE / BRAKE (%)</span>
          <div className="flex gap-2">
            <span className="text-emerald-400">{latest ? Math.round(latest.throttle) : 0}%</span>
            <span className="text-[#e10600]">{latest ? Math.round(latest.brake) : 0}%</span>
          </div>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full overflow-visible">
          <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke="#1a212e" strokeDasharray="3 3" />
          <path d={throttlePath} fill="none" stroke="#10b981" strokeWidth={1.6} />
          <path d={brakePath} fill="none" stroke="#e10600" strokeWidth={1.6} />
        </svg>
      </div>

      {/* Tire Temp */}
      <div className="border border-[#1f2633] bg-[#0b0e14] p-2.5">
        <div className="mb-1.5 flex items-center justify-between font-mono-tech text-[10px]">
          <span className="font-bold text-slate-400">TIRE_TEMP (°C)</span>
          <span className="font-bold text-amber-400">{latest ? Math.round(latest.tireTemp) : 0}°C</span>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full overflow-visible">
          <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke="#1a212e" strokeDasharray="3 3" />
          <path d={tempPath} fill="none" stroke="#f59e0b" strokeWidth={1.8} />
        </svg>
      </div>
    </div>
  );
};
