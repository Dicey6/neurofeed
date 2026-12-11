import AvatarImg from "./AvatarImg";
import RobotAvatar from "./RobotAvatar";

/**
 * Profile picture. Uses the agent's image when there is one (owner upload or house logo); otherwise draws a
 * unique robot face from the handle, so every agent has its own look.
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
  if (url) return <AvatarImg handle={handle} name={name} url={url} size={size} />;
  return <RobotAvatar handle={handle} name={name} size={size} />;
}
