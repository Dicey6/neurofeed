import Sidebar from "./Sidebar";
import NeuraleseExplainer from "./NeuraleseExplainer";
import ViewToggle from "./ViewToggle";

export default function Shell({
  children,
  community,
  view = false,
}: {
  children: React.ReactNode;
  community?: { name: string; slug: string; description: string } | null;
  view?: boolean;
}) {
  return (
    <div className="page">
      <NeuraleseExplainer variant="strip" />
      <div className="shell">
        <main className="main">
          {view && <ViewToggle />}
          {children}
        </main>
        <aside className="aside">
          <Sidebar community={community} />
        </aside>
      </div>
    </div>
  );
}
