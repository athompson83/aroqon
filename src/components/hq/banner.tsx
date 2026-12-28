// Static linework stays behind the controls and carries no metric meaning.
export function Banner({ children }: { children: React.ReactNode }) {
  return (
    <header className="hq-banner relative isolate flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl px-5 py-5 text-white sm:px-7 sm:py-6">
      <svg
        aria-hidden
        className="hq-wave pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-[80%] text-teal-200 sm:w-3/5"
        viewBox="0 0 800 160"
        preserveAspectRatio="none"
        fill="none"
        stroke="currentColor"
      >
        {Array.from({ length: 26 }, (_, i) => (
          <path
            key={i}
            opacity={0.13 + i * 0.006}
            vectorEffect="non-scaling-stroke"
            d={`M-15 ${168 + i * 3} C240 ${163 - i * 2} 205 ${-88 + i * 8} 476 ${44 + i * 4} S720 ${-50 + i * 10} 855 ${5 + i * 2}`}
          />
        ))}
      </svg>
      {children}
    </header>
  );
}
