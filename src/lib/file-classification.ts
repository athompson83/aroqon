import { applyLabels, type AccountFile, type FileChange } from "./account-files";
import { fileType } from "./lead-file-schema";

const sourceFolder = {
  lead: "Leads",
  inquiry: "Inquiries",
  draft: "Drafts",
  sent: "Sent",
  received: "Received",
  upload: "Uploads",
};

function companySegment(value: string) {
  const name = value
    .normalize("NFKC")
    .replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, " ")
    .replace(/[\\/]+/g, " - ")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, 80)
    .replace(/\p{Cs}$/u, "")
    .trimEnd();
  return /[\p{L}\p{N}]/u.test(name) && !name.includes("@") ? name : "";
}

function leadCompany(file: AccountFile) {
  if (!file.account || (file.source !== "lead" && file.source !== "inquiry")) return "";
  const name = companySegment(file.context.split(" · ")[0]);
  return /^Partnership (lead|inquiry)$/i.test(name) ? "" : name;
}

const normalized = (name: string) =>
  name
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[-_\s]+/g, " ");
const signature = (f: AccountFile) => JSON.stringify([f.account, normalized(f.name), f.size]);
const kit = /\b(?:media|press|partner|publishing|sponsorship) kit\b/i;

// Use only explicit partner references in outgoing campaign subjects. A
// subject never determines the account, nor can it introduce another level.
function campaignCompany(file: AccountFile) {
  if (file.account !== "promotions@theresuscitationist.com") return "";
  const subject = file.context.replace(/^(?:(?:re|fw|fwd):\s*)+/i, "").trim();
  const name = normalized(file.name);
  if (kit.test(name)) {
    const brand = subject.match(/^(.{1,80}?)\s+×\s+/u)?.[1];
    if (brand && name.startsWith(normalized(brand) + " ")) return companySegment(brand);
    const partner = subject.match(/\bfor ([\p{L}\p{N}& .-]{1,80})[’']s\s/iu)?.[1];
    if (partner && /\bpartner kit\b/i.test(name)) return companySegment(partner);
  }
  if (/\bchallenge\b/i.test(name)) {
    const partner = subject.match(/\bchallenge with ([\p{L}\p{N}& .-]{1,80})$/iu)?.[1];
    if (partner) return companySegment(partner);
  }
  return "";
}

function category(f: AccountFile, partnership: boolean) {
  const type = fileType(f.name);
  const name = normalized(f.name);
  if (type.startsWith("video/")) return "Videos";
  if (type.startsWith("image/")) return "Images";
  if (kit.test(name)) return "Media kits";
  if (/\binvoices?\b/.test(name)) return "Invoices";
  if (/\breceipts?\b/.test(name)) return "Receipts";
  if (/\b(?:contracts?|agreements?)\b/.test(name)) return "Agreements";
  if (type === "application/zip") return "Archives";
  if (/\.(?:csv|xlsx)$/.test(name)) return "Spreadsheets";
  if (/\.(?:srt|vtt)$/.test(name)) return "Captions";
  if (/\.(?:mp3|wav|m4a|ogg)$/.test(name)) return "Audio";
  if (partnership && (type === "application/pdf" || /\bproposal\b/.test(name))) return "Proposals";
  return "Documents";
}

function generalFolder(f: AccountFile) {
  const kind = category(f, false);
  const text = normalized(f.name + " " + f.context);
  if (
    f.account &&
    (/^billing@/i.test(f.account) ||
      /\b(?:invoice|receipt|payout|billing|refund|payment)s?\b/.test(text))
  ) {
    return "Billing/" + kind;
  }
  if (
    f.account &&
    (/^support@/i.test(f.account) || /\b(?:support ticket|support request|help desk)\b/.test(text))
  ) {
    return "Support/" + kind;
  }
  return sourceFolder[f.source] + "/" + kind;
}

export function organizedFiles(files: AccountFile[], overrides: FileChange[]): AccountFile[] {
  const original = new Map(files.map((f) => [f.id, f]));
  const manual = new Set(overrides.map((o) => o.id));
  const labeled = applyLabels(files, overrides);
  const partners = new Map<string, string>();
  for (const f of labeled) {
    const company = leadCompany(f);
    const raw = original.get(f.id)!;
    if (!company || !f.size || raw.account !== f.account) continue;
    const key = signature(raw);
    // Different partners can use the same asset. Preserve ambiguity even
    // when a later lead matches one of the earlier candidates.
    const previous = partners.get(key);
    partners.set(key, previous === undefined || previous === company ? company : "");
  }
  return labeled.map((f) => {
    if (manual.has(f.id) || (f.folder && f.folder !== sourceFolder[f.source])) return f;
    const company =
      f.source === "sent" && f.account
        ? (partners.get(signature(f)) ?? campaignCompany(f))
        : leadCompany(f);
    const folder = company ? "Partnerships/" + company + "/" + category(f, true) : generalFolder(f);
    return { ...f, folder };
  });
}
