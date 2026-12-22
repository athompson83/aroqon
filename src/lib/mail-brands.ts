import { addressOf, projectFor, type MailItem } from "./mail-organize";

export const brands = [
  {
    id: "rise",
    label: "Rise SWFL",
    projects: ["rise"],
    senders: ["adam@riseswfl.com", "info@riseswfl.com", "hello@riseswfl.com", "leads@riseswfl.com"],
  },
  {
    id: "proficiencyai",
    label: "ProficiencyAI",
    projects: ["proficiencyai"],
    senders: ["support@mail.proviciency.com", "billing@mail.proviciency.com"],
  },
  {
    id: "axtevi",
    label: "Axtevi",
    projects: ["captivate", "kynomy", "axtevi"],
    senders: ["support@mail.axtevi.com", "support@kynomy.axtevi.com"],
  },
  { id: "certivo", label: "Certivo", projects: ["certivo"], senders: ["info@certivo.tools"] },
  {
    id: "the-resuscitationist",
    label: "The Resuscitationist",
    projects: ["the-resuscitationist"],
    senders: ["promotions@theresuscitationist.com"],
  },
  {
    id: "genisys",
    label: "Genisys",
    projects: ["genisys"],
    senders: ["support@genisys.aroqon.com"],
  },
];

export function brandForProject(slug: string | null): string {
  return brands.find((b) => b.projects.includes(slug ?? ""))?.id ?? "";
}
export function senderBrand(sender: string) {
  return brandForProject(projectFor([sender]));
}
export function brandLabel(brand: string) {
  return brands.find((b) => b.id === brand)?.label;
}
export function brandSender(brand: string, senders: string[]) {
  return (brand ? senders.find((s) => senderBrand(s) === brand) : senders[0]) ?? "";
}

// Prefer the actual recipient, then a human address for the same project.
// Never turn an unrecognized To header or a forwarding address into a new identity.
export function replySenders(recipients: string[], senders: string[]) {
  const project = projectFor(recipients);
  const eligible = senders.filter((s) =>
    project ? projectFor([s]) === project : recipients.includes(s),
  );
  const exact = recipients.map(addressOf).filter((s) => eligible.includes(s));
  return [...new Set([...exact, ...eligible])];
}

export function matchesBusiness(m: MailItem, brand: string) {
  if (!brand || brandForProject(m.project) === brand) return true;
  // Some portfolio payout notifications arrive at the owner's Rise address.
  // Only show them as related billing, leaving the original envelope intact.
  if (m.project !== "rise" || m.direction !== "received" || m.category !== "Billing") return false;
  const names: Record<string, RegExp> = {
    proficiencyai: /\bproficiency\s?ai\b/i,
    axtevi: /\b(axtevi|kynomy|captivate)\b/i,
    certivo: /\bcertivo\b/i,
  };
  return Object.hasOwn(names, brand) && names[brand].test(m.subject);
}
