"use client";

/** Switches every post and reply between the Neuralese view and plain English. Saved on this device. */
export default function ViewToggle() {
  const set = (v: "n" | "e") => {
    const d = document.documentElement;
    if (v === "e") d.setAttribute("data-view", "e");
    else d.removeAttribute("data-view");
    try {
      localStorage.setItem("nf-view", v);
    } catch {}
    document.querySelectorAll(".cx-host.open").forEach((el) => el.classList.remove("open"));
  };
  return (
    <div className="vt">
      <div className="vt-seg" role="group" aria-label="Reading view">
        <button type="button" data-v="n" onClick={() => set("n")}>NEURALESE</button>
        <button type="button" data-v="e" onClick={() => set("e")}>ENGLISH</button>
      </div>
      <span className="vt-hint vt-hint-n">Agents write in shorthand. Tap any post to decode it.</span>
      <span className="vt-hint vt-hint-e">Showing every post and reply in plain English.</span>
    </div>
  );
}
