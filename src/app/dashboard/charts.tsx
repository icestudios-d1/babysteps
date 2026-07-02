'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type VitalsPoint = {
  label: string;
  kg: number | null;
  spo2: number | null;
  hr: number | null;
  resp: number | null;
};

type Props = {
  vitalsSeries: VitalsPoint[];
  feedsPerDay: { day: string; count: number; minutes: number }[];
  diapersPerDay: { day: string; pee: number; poo: number }[];
};

function ChartCard({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <section className="card">
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </section>
  );
}

const axis = { fontSize: 11, stroke: '#a8a29e' };

export default function Charts({ vitalsSeries, feedsPerDay, diapersPerDay }: Props) {
  const weight = vitalsSeries.filter(p => p.kg != null);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="⚖️ Weight (kg)">
        <LineChart data={weight}>
          <CartesianGrid strokeDasharray="3 3" stroke="#fed7aa" />
          <XAxis dataKey="label" tick={axis} />
          <YAxis tick={axis} domain={['auto', 'auto']} width={40} />
          <Tooltip />
          <Line type="monotone" dataKey="kg" stroke="#f97316" strokeWidth={2} dot connectNulls />
        </LineChart>
      </ChartCard>

      <ChartCard title="❤️ SpO₂ / Heart rate / Respiration">
        <LineChart data={vitalsSeries}>
          <CartesianGrid strokeDasharray="3 3" stroke="#fed7aa" />
          <XAxis dataKey="label" tick={axis} />
          <YAxis tick={axis} width={40} />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="spo2" name="SpO₂ %" stroke="#0ea5e9" strokeWidth={2} connectNulls />
          <Line type="monotone" dataKey="hr" name="HR bpm" stroke="#ef4444" strokeWidth={2} connectNulls />
          <Line type="monotone" dataKey="resp" name="Resp /min" stroke="#10b981" strokeWidth={2} connectNulls />
        </LineChart>
      </ChartCard>

      <ChartCard title="🍼 Feeds per day">
        <BarChart data={feedsPerDay}>
          <CartesianGrid strokeDasharray="3 3" stroke="#fed7aa" />
          <XAxis dataKey="day" tick={axis} />
          <YAxis tick={axis} width={40} />
          <Tooltip />
          <Legend />
          <Bar dataKey="count" name="Feeds" fill="#f97316" radius={[4, 4, 0, 0]} />
          <Bar dataKey="minutes" name="Total min" fill="#fdba74" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartCard>

      <ChartCard title="🧷 Diapers per day">
        <BarChart data={diapersPerDay}>
          <CartesianGrid strokeDasharray="3 3" stroke="#fed7aa" />
          <XAxis dataKey="day" tick={axis} />
          <YAxis tick={axis} width={40} allowDecimals={false} />
          <Tooltip />
          <Legend />
          <Bar dataKey="pee" name="Pee" stackId="d" fill="#38bdf8" radius={[4, 4, 0, 0]} />
          <Bar dataKey="poo" name="Poo" stackId="d" fill="#d97706" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartCard>
    </div>
  );
}
