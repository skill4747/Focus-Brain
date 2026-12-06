import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { formatShortDate } from '@/lib/utils';

/** Chart palette derived from the design tokens. */
export const chartColors = {
  brand: '#2558C7',
  brandSoft: '#BFD5FB',
  teal: '#24998F',
  tealSoft: '#A9E5DD',
  grid: '#E3ECF6',
  axis: '#8A97AB',
  success: '#10B981',
  danger: '#E11D48',
  warning: '#F59E0B',
};

const axisProps = { stroke: chartColors.axis, fontSize: 11, tickLine: false, axisLine: false } as const;

function TooltipBox({ active, payload, label, labelFormatter, valueSuffix }: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string }[];
  label?: string | number;
  labelFormatter?: (l: string | number) => string;
  valueSuffix?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-ice-200 bg-white px-3 py-2 text-xs shadow-raised">
      <p className="mb-1 font-medium text-ink">{labelFormatter && label != null ? labelFormatter(label) : label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-ink-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} aria-hidden />
          {p.name}: <span className="font-semibold text-ink tabular-nums">{p.value}{valueSuffix}</span>
        </p>
      ))}
    </div>
  );
}

interface SeriesDef {
  key: string;
  name: string;
  color: string;
}

export function TrendChart({ data, xKey = 'date', series, height = 240 }: { data: Record<string, unknown>[]; xKey?: string; series: SeriesDef[]; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.18} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke={chartColors.grid} vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} tickFormatter={(v: string) => formatShortDate(v)} minTickGap={24} />
          <YAxis {...axisProps} allowDecimals={false} width={40} />
          <Tooltip content={<TooltipBox labelFormatter={(l) => formatShortDate(String(l))} />} cursor={{ stroke: chartColors.grid }} />
          {series.map((s) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} fill={`url(#fill-${s.key})`} dot={false} activeDot={{ r: 4 }} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ScoreLineChart({ data, height = 220 }: { data: { label: string; score: number }[]; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid stroke={chartColors.grid} vertical={false} />
          <XAxis dataKey="label" {...axisProps} minTickGap={16} />
          <YAxis {...axisProps} domain={[0, 100]} width={40} />
          <Tooltip content={<TooltipBox valueSuffix="%" />} />
          <Line type="monotone" dataKey="score" name="Score" stroke={chartColors.teal} strokeWidth={2.2} dot={{ r: 3, fill: chartColors.teal }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HorizontalBars({ data, height, valueSuffix = '%', max = 100 }: { data: { name: string; value: number }[]; height?: number; valueSuffix?: string; max?: number }) {
  const h = height ?? Math.max(120, data.length * 34 + 20);
  return (
    <div style={{ height: h }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }} barCategoryGap={8}>
          <CartesianGrid stroke={chartColors.grid} horizontal={false} />
          <XAxis type="number" {...axisProps} domain={[0, max]} hide />
          <YAxis type="category" dataKey="name" {...axisProps} width={150} tick={{ fill: '#33415C', fontSize: 12 }} />
          <Tooltip content={<TooltipBox valueSuffix={valueSuffix} />} cursor={{ fill: '#F7FAFD' }} />
          <Bar dataKey="value" name="Accuracy" radius={[0, 6, 6, 0]} maxBarSize={18}>
            {data.map((d) => (
              <Cell key={d.name} fill={d.value >= 70 ? chartColors.teal : d.value >= 50 ? chartColors.brand : chartColors.warning} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ColumnChart({ data, xKey, yKey, name, height = 220, color = chartColors.brand }: { data: Record<string, unknown>[]; xKey: string; yKey: string; name: string; height?: number; color?: string }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke={chartColors.grid} vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} interval={0} fontSize={10} />
          <YAxis {...axisProps} allowDecimals={false} width={40} />
          <Tooltip content={<TooltipBox />} cursor={{ fill: '#F7FAFD' }} />
          <Bar dataKey={yKey} name={name} fill={color} radius={[6, 6, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Answers per day as stacked bars: correct (teal) on the bottom, incorrect on top. Reads well even with sparse activity. */
export function DailyBars({ data, height = 220 }: { data: { date: string; attempts: number; correct: number }[]; height?: number }) {
  const rows = data.map((d) => ({ date: d.date, correct: d.correct, incorrect: Math.max(0, d.attempts - d.correct) }));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid stroke={chartColors.grid} vertical={false} />
          <XAxis dataKey="date" {...axisProps} tickFormatter={(v: string) => formatShortDate(v)} minTickGap={18} />
          <YAxis {...axisProps} allowDecimals={false} width={40} />
          <Tooltip content={<TooltipBox labelFormatter={(l) => formatShortDate(String(l))} />} cursor={{ fill: '#F7FAFD' }} />
          <Bar dataKey="correct" name="Correct" stackId="a" fill={chartColors.teal} maxBarSize={26} animationDuration={400} />
          <Bar dataKey="incorrect" name="Incorrect" stackId="a" fill="#F4A3B4" radius={[4, 4, 0, 0]} maxBarSize={26} animationDuration={400} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Compact ring for a single percentage. */
export function ScoreRing({ value, size = 120, stroke = 10, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  const color = v >= 70 ? chartColors.teal : v >= 50 ? chartColors.brand : chartColors.warning;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${label ?? 'Score'} ${v}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={chartColors.grid} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} style={{ transition: 'stroke-dashoffset 600ms ease' }} />
      </svg>
      <div className="absolute text-center">
        <p className="font-display text-2xl font-semibold tabular-nums text-ink">{Math.round(v * 10) / 10}%</p>
        {label && <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{label}</p>}
      </div>
    </div>
  );
}
