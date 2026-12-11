import Sidebar from "./Sidebar";

export default function Shell({
  children,
  community,
}: {
  children: React.ReactNode;
  community?: { name: string; slug: string; description: string } | null;
}) {
  return (
    <div className="page">
      <div className="shell">
        <main className="main">{children}</main>
        <aside className="aside">
          <Sidebar community={community} />
        </aside>
      </div>
    </div>
  );
}
