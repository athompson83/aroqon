import { bySource, type Activity } from "./infrastructure";

// Each property gets a single observed action. Loads and actions can repeat.
// Compare sources only within one site and action, never to a portfolio average.
const goals = [
  {
    site: "masteringcardiology",
    label: "Mastering Cardiology",
    event: "study",
    action: "Study click",
    trial: "Check direct homepage quiz clicks and compare engagement by source.",
  },
  {
    site: "master-the-nremt",
    label: "Master The NREMT",
    event: "study",
    action: "Study click",
    trial: "Test one free sample question before the sign-in prompt.",
  },
  {
    site: "the-resuscitationist",
    label: "The Resuscitationist",
    event: "signup",
    action: "Signup click",
    trial: "Test a newsletter invitation beside the most read lesson.",
  },
  {
    site: "captivate",
    label: "Captivate",
    event: "pricing",
    action: "Pricing click",
    trial: "Check the path from the public demo to pricing.",
  },
] as const;
export const minimumLoads = 100;

export function siteOpportunities(events: Activity) {
  const groups = bySource(events);
  return goals.map((goal) => {
    const tracked = groups.filter((g) => g.site === goal.site);
    // An entire missing event stream cannot be scored as zero performance.
    const hasEvent = tracked.some((g) => (g.hits.get(goal.event) ?? 0) > 0);
    const sources = tracked.flatMap((group) => {
      const loads = group.hits.get("view") ?? 0;
      if (!loads) return [];
      const clicks = group.hits.get(goal.event) ?? (hasEvent ? 0 : null);
      return [
        {
          channel: group.channel,
          loads,
          clicks,
          per100: clicks === null ? null : (clicks * 100) / loads,
        },
      ];
    });
    const primary = sources[0];
    const reference =
      primary && primary.loads >= minimumLoads && primary.per100 !== null
        ? sources
            .slice(1)
            .filter(
              (s) => s.loads >= minimumLoads && s.per100 !== null && s.per100 > primary.per100!,
            )
            .sort((a, b) => (b.per100 ?? 0) - (a.per100 ?? 0))[0]
        : undefined;
    const state = !primary
      ? "missing"
      : primary.clicks === null
        ? "verify"
        : primary.loads < minimumLoads
          ? "collect"
          : reference || primary.clicks === 0
            ? "review"
            : "monitor";
    return { ...goal, primary, reference, state } as const;
  });
}
