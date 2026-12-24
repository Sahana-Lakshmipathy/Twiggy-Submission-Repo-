/** Soft hills along the bottom of a panel. The parent must be `relative isolate`. */
export function Waves({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 600 160"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute inset-x-0 bottom-0 -z-20 h-1/4 w-full ${className}`}
      fill="currentColor"
      aria-hidden
    >
      <path className="animate-swell" d="M-40 90C90 20 210 130 350 80S560 20 640 60V200H-40Z" />
      <path
        className="animate-swell [animation-delay:-5s]"
        d="M-40 130C110 70 230 150 390 110S570 80 640 100V200H-40Z"
      />
    </svg>
  );
}
