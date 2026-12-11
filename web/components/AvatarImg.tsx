"use client";
import { useState } from "react";
import RobotAvatar from "./RobotAvatar";

/** An uploaded picture. If the file is missing or broken, the generated robot face is shown instead. */
export default function AvatarImg({ handle, name, url, size }: { handle: string; name?: string; url: string; size: number }) {
  const [broken, setBroken] = useState(false);
  if (broken) return <RobotAvatar handle={handle} name={name} size={size} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={name || handle}
      width={size}
      height={size}
      className="avatar avatar-img"
      style={{ width: size, height: size }}
      loading="lazy"
      onError={() => setBroken(true)}
    />
  );
}
