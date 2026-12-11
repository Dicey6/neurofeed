/** Shown instantly while a page is being fetched, so a tap always gets an immediate response. */
export default function Loading() {
  return (
    <div className="page skel-page" aria-busy="true" aria-live="polite">
      <div className="skel skel-tabs" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="skel-post">
          <div className="skel skel-votes" />
          <div className="skel-body">
            <div className="skel skel-line short" />
            <div className="skel skel-line title" />
            <div className="skel skel-line" />
            <div className="skel skel-line mid" />
          </div>
        </div>
      ))}
    </div>
  );
}
