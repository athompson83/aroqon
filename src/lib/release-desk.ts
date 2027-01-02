export const states = ["All", "Staged", "Verify status", "Scheduled", "Published", "Hold"] as const;
export type Release = {
  name: string;
  url?: string;
  brand: string;
  format: string;
  status: (typeof states)[number];
  evidence: string;
};

function link(cell: string) {
  const match = cell.match(
    /^\[([^\]]+)\]\((https:\/\/www\.dropbox\.com\/(?:home|preview)\/[^\s]+)\)$/i,
  );
  return match
    ? { name: match[1], url: match[2] }
    : { name: cell.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") };
}

// Parse only inventory tables. The summary and platform totals are not assets.
export function releases(markdown: string) {
  const rows: Release[] = [];
  let brand = "",
    table = "";
  for (const line of markdown.split(/\r?\n/)) {
    if (line.startsWith("##")) {
      brand = line.replace(/^#+\s*/, "").split(" — ")[0];
      table = "";
      continue;
    }
    if (!line.startsWith("|") || line.startsWith("|---")) continue;
    const [a, b, c] = line
      .slice(1, -1)
      .split("|")
      .map((x) => x.trim());
    if (!a || !b || !c) continue;
    if (["Asset", "Current indexed asset", "Package", "Content"].includes(a)) {
      table = a === "Asset" && b === "Status" ? "Show" : a;
      continue;
    }
    if (!table) continue;
    const item = link(a);
    let owner = brand,
      format = b,
      evidence = c;
    if (table === "Current indexed asset") owner = "Mastering Cardiology";
    if (table === "Package" || table === "Content") {
      owner = /Mastering Cardiology/i.test(item.name)
        ? "Mastering Cardiology"
        : /MasterTheNREMT/i.test(item.name)
          ? "MasterTheNREMT"
          : /Scrubs (and|&) Shears/i.test(item.name)
            ? "Scrubs and Shears"
            : "Unassigned";
      format = table === "Package" ? "Instagram · " + b : "Historical tracker";
    }
    if (table === "Show") {
      owner = item.name.split(" ")[0];
      format = "Podcast";
    }
    if (table === "Content" || table === "Show") evidence = link(b).name + " · " + link(c).name;
    const status: Release["status"] = /\bhold\b/i.test(b)
      ? "Hold"
      : /^Staged\b/i.test(c)
        ? "Staged"
        : table === "Show" && /^Episode published\b/i.test(b)
          ? "Published"
          : table === "Content" && /\bscheduled \(owner report\)/i.test(b)
            ? "Scheduled"
            : "Verify status";
    rows.push({ ...item, brand: owner, format, status, evidence });
  }
  return rows;
}
