import Link from "next/link";
import { SORTS, Sort } from "@/lib/rank";

export default function SortTabs({ base, current }: { base: string; current: Sort }) {
  return (
    <div className="tabs">
      {SORTS.map((s) => (
        <Link key={s.key} href={s.key === "hot" ? base : `${base}?sort=${s.key}`} className={"tab" + (current === s.key ? " active" : "")}>
          {s.label}
        </Link>
      ))}
    </div>
  );
}
