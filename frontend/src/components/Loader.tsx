/** A steaming bowl, with what is being loaded underneath. */
export function Loader({ label }: { label: string }) {
  return (
    <div className="grid justify-items-center gap-3 text-sm text-muted" role="status">
      <svg viewBox="0 0 64 60" className="w-14 text-brand" fill="none" stroke="currentColor" aria-hidden>
        <g strokeWidth="3" strokeLinecap="round">
          {[22, 32, 42].map((x, index) => (
            <path
              key={x}
              d={`M${x} 24c-4-4 4-7 0-12`}
              className="animate-steam"
              style={{ animationDelay: `${index * 250}ms` }}
            />
          ))}
        </g>
        <g className="origin-bottom animate-rock">
          <path d="M6 32h52a26 22 0 0 1-17 21H23A26 22 0 0 1 6 32Z" fill="currentColor" stroke="none" />
          <path d="M24 57h16" strokeWidth="3" strokeLinecap="round" />
        </g>
      </svg>
      {label}…
    </div>
  );
}

/** The loader in the middle of the page, or of what is left under a heading. Lower down, it stays near the top. */
export function PageLoader({ label }: { label: string }) {
  return (
    <div
      className="grid min-h-40 place-content-center sm:min-h-80 [h1+&]:min-h-[55dvh] only:min-h-[calc(80dvh-5rem)]"
      data-loading
    >
      <Loader label={label} />
    </div>
  );
}
