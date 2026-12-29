import React from 'react';
import { type StrategyResult } from '../engine/f1Simulation';

interface StrategyChartProps {
  results: StrategyResult[];
  env: {
    rainEnabled: boolean;
    rainStartLap: number;
    rainDuration: number;
    rainIntensity?: 'LIGHT' | 'HEAVY';
  };
  totalLaps: number;
}

export const StrategyChart: React.FC<StrategyChartProps> = ({ results, env, totalLaps }) => {
  const width = 720;
  const height = 240;
  const pad = { top: 18, right: 20, bottom: 30, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allTimes = results.flatMap((r) => r.points.map((p) => p.lapTime));
  const minTime = Math.floor(Math.min(...allTimes) - 0.5);
  const maxTime = Math.ceil(Math.max(...allTimes) + 0.5);
  const timeRange = Math.max(2, maxTime - minTime);

  const xForLap = (lap: number) => pad.left + ((lap - 1) / Math.max(1, totalLaps - 1)) * plotW;
  const yForTime = (t: number) => pad.top + ((maxTime - t) / timeRange) * plotH;

  const rainX1 = xForLap(env.rainStartLap);
  const rainX2 = xForLap(Math.min(totalLaps, env.rainStartLap + env.rainDuration - 1));

  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-800 bg-[#0b0f17] p-3">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span className="font-semibold uppercase tracking-wider text-slate-300">
          Lap-by-Lap Pace Prediction (s)
        </span>
        <div className="flex items-center gap-4">
          {results.map((r) => (
            <div key={r.plan.id} className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: r.plan.color }}
              />
              <span className={r.isWinner ? 'font-bold text-white' : 'text-slate-400'}>
                {r.plan.name}
              </span>
            </div>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full select-none">
        {/* Horizontal grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const val = minTime + frac * timeRange;
          const y = yForTime(val);
          return (
            <g key={frac}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="#1e293b"
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] tabular-nums"
              >
                {val.toFixed(1)}s
              </text>
            </g>
          );
        })}

        {/* Rain window highlight */}
        {env.rainEnabled && (
          <g>
            <rect
              x={rainX1}
              y={pad.top}
              width={Math.max(8, rainX2 - rainX1)}
              height={plotH}
              fill="rgba(56, 189, 248, 0.12)"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeDasharray="4 2"
            />
            <text
              x={rainX1 + 4}
              y={pad.top + 12}
              className="fill-sky-400 text-[10px] font-semibold"
            >
              RAIN ({env.rainIntensity})
            </text>
          </g>
        )}

        {/* Strategy lines */}
        {results.map((r) => {
          const pathData = r.points
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xForLap(p.lap).toFixed(1)} ${yForTime(p.lapTime).toFixed(1)}`)
            .join(' ');

          return (
            <g key={r.plan.id}>
              <path
                d={pathData}
                fill="none"
                stroke={r.plan.color}
                strokeWidth={r.isWinner ? 2.6 : 1.7}
                strokeOpacity={r.isWinner ? 1 : 0.72}
              />
              {/* Pit stop markers */}
              {r.points
                .filter((p) => p.pitted)
                .map((p) => (
                  <circle
                    key={p.lap}
                    cx={xForLap(p.lap)}
                    cy={yForTime(p.lapTime)}
                    r={4}
                    fill="#0b0f17"
                    stroke={r.plan.color}
                    strokeWidth={2}
                  />
                ))}
            </g>
          );
        })}

        {/* X-axis lap labels */}
        {[1, Math.round(totalLaps * 0.25), Math.round(totalLaps * 0.5), Math.round(totalLaps * 0.75), totalLaps].map(
          (lap) => (
            <text
              key={lap}
              x={xForLap(lap)}
              y={height - 8}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] tabular-nums"
            >
              L{lap}
            </text>
          )
        )}
      </svg>
    </div>
  );
};
