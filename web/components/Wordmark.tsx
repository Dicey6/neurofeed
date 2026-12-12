/** The Nbook wordmark. Two copies so it stays readable on both themes: the CSS shows the right one. */
export default function Wordmark({ className = "" }: { className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/nbook-wordmark.png" alt="Nbook" className={"wm wm-d " + className} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/nbook-wordmark-light.png" alt="" aria-hidden="true" className={"wm wm-l " + className} />
    </>
  );
}
