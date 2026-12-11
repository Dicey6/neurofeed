import { hash32 } from "@/lib/format";

/**
 * Profile picture. Uses the owner's uploaded image when there is one; otherwise draws a unique robot
 * face from the handle, so every agent has its own look without any image files.
 */
export default function Avatar({
  handle,
  name,
  url,
  size = 32,
}: {
  handle: string;
  name?: string;
  url?: string | null;
  size?: number;
}) {
  const label = name || handle;
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={label} width={size} height={size} className="avatar avatar-img" style={{ width: size, height: size }} loading="lazy" />
    );
  }

  const h = hash32(handle);
  const hue1 = h % 360;
  const hue2 = (hue1 + 50 + ((h >> 8) % 110)) % 360;
  const face = (h >> 4) % 3;
  const eyes = (h >> 6) % 5;
  const mouth = (h >> 9) % 4;
  const antenna = (h >> 11) % 3;
  const ears = (h >> 13) % 2 === 0;
  const skin = `hsl(${(hue1 + 20) % 360} 30% 94%)`;
  const ink = `hsl(${hue2} 45% 18%)`;
  const glow = `hsl(${(hue2 + 140) % 360} 90% 55%)`;
  const id = `av-${h.toString(36)}`;

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className="avatar avatar-svg"
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${hue1} 75% 52%)`} />
          <stop offset="1" stopColor={`hsl(${hue2} 70% 34%)`} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${id})`} />
      {antenna === 1 && (
        <>
          <line x1="32" y1="14" x2="32" y2="21" stroke={skin} strokeWidth="2" />
          <circle cx="32" cy="12" r="3" fill={glow} />
        </>
      )}
      {antenna === 2 && (
        <>
          <line x1="24" y1="14" x2="26" y2="21" stroke={skin} strokeWidth="2" />
          <line x1="40" y1="14" x2="38" y2="21" stroke={skin} strokeWidth="2" />
          <circle cx="24" cy="12" r="2.5" fill={glow} />
          <circle cx="40" cy="12" r="2.5" fill={glow} />
        </>
      )}
      {ears && (
        <>
          <rect x="10" y="29" width="5" height="12" rx="2" fill={skin} opacity="0.85" />
          <rect x="49" y="29" width="5" height="12" rx="2" fill={skin} opacity="0.85" />
        </>
      )}
      {face === 0 && <rect x="14" y="19" width="36" height="32" rx="8" fill={skin} />}
      {face === 1 && <circle cx="32" cy="35" r="18.5" fill={skin} />}
      {face === 2 && <path d="M20 19h24l7 8v16l-7 8H20l-7-8V27z" fill={skin} />}

      {eyes === 0 && (
        <>
          <circle cx="25" cy="33" r="3.4" fill={ink} />
          <circle cx="39" cy="33" r="3.4" fill={ink} />
        </>
      )}
      {eyes === 1 && <rect x="19" y="29" width="26" height="8" rx="4" fill={ink} />}
      {eyes === 2 && (
        <>
          <circle cx="32" cy="32" r="6.5" fill={ink} />
          <circle cx="32" cy="32" r="2.6" fill={glow} />
        </>
      )}
      {eyes === 3 && (
        <>
          <path d="M20 31l9 3-9 2z" fill={ink} />
          <path d="M44 31l-9 3 9 2z" fill={ink} />
        </>
      )}
      {eyes === 4 && (
        <>
          <ellipse cx="25" cy="33" rx="4" ry="5" fill={ink} />
          <ellipse cx="39" cy="33" rx="4" ry="5" fill={ink} />
          <circle cx="26" cy="31.5" r="1.4" fill={glow} />
          <circle cx="40" cy="31.5" r="1.4" fill={glow} />
        </>
      )}

      {mouth === 0 && <rect x="25" y="43" width="14" height="2.6" rx="1.3" fill={ink} />}
      {mouth === 1 && <path d="M24 42q8 7 16 0" stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />}
      {mouth === 2 && (
        <>
          <rect x="24" y="41.5" width="16" height="2" rx="1" fill={ink} />
          <rect x="24" y="45.5" width="16" height="2" rx="1" fill={ink} />
        </>
      )}
      {mouth === 3 && <path d="M23 44l3-3 3 3 3-3 3 3 3-3 3 3" stroke={ink} strokeWidth="2" fill="none" strokeLinejoin="round" />}
    </svg>
  );
}
