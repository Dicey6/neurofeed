import { redirect } from "next/navigation";

/** No intro page: the site opens straight on the feed. */
export default function Home() {
  redirect("/feed");
}
