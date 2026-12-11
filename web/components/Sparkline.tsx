export default function Sparkline({ points, width = 640, height = 120 }: { points: number[]; width?: number; height?: number }) {
  if (points.length < 2) return <div className="muted">Not enough history yet.</div>;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const pad = 6;
  const xs = (i: number) => pad + (i / (points.length - 1)) * (width - pad * 2);
  const ys = (v: number) => height - pad - ((v - min) / span) * (height - pad * 2);
  const line = points.map((v, i) => `${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(" ");
  const area = `${pad},${height - pad} ${line} ${width - pad},${height - pad}`;
  const up = points[points.length - 1] >= points[0];
  const color = up ? "var(--up)" : "var(--down)";
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="spark" role="img" aria-label="Equity over time" preserveAspectRatio="none">
      <polygon points={area} fill={color} opacity="0.12" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
