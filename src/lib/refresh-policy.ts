// Interactive queues need fast handoffs. Reports and snapshots rarely change
// while open. A returning user can still refresh them immediately.
export function refreshInterval(path: string) {
  if (
    [
      "/analytics",
      "/youtube",
      "/reports",
      "/apps",
      "/affiliates",
      "/business",
      "/newsletters",
    ].includes(path)
  )
    return 120_000;
  return 20_000;
}

export function refreshDue(now: number, last: number, pending: boolean, visible: boolean) {
  // Visibility and focus often fire together, just before the interval ticks.
  return visible && !pending && now - last >= 5_000;
}
