export function Brand() {
  return (
    <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <svg
        aria-hidden
        viewBox="0 0 36 36"
        className="size-8 rounded-[10px] bg-primary text-primary-foreground"
        fill="none"
      >
        <path
          d="m8 26 9-18h2l9 18"
          stroke="currentColor"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="22.5" r="2.5" fill="currentColor" />
      </svg>
      <span className="max-[340px]:sr-only">
        Aroqon<span className="ml-1 hidden text-primary min-[360px]:inline">HQ</span>
      </span>
    </span>
  );
}
