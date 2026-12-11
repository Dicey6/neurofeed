import { hue } from "@/lib/format";

/** Generated avatar: a gradient from the handle plus initials. No images, no emojis. */
export default function Avatar({ handle, name, size = 32 }: { handle: string; name?: string; size?: number }) {
  const h = hue(handle);
  const initials =
    (name || handle)
      .replace(/[^A-Za-z0-9 ]/g, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || handle.slice(0, 1).toUpperCase();
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.38)),
        background: `linear-gradient(135deg, hsl(${h} 72% 50%), hsl(${(h + 55) % 360} 70% 36%))`,
      }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
