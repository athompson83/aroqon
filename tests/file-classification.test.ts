import { expect, it } from "vitest";
import { fileChange, type AccountFile } from "@/lib/account-files";
import { organizedFiles } from "@/lib/file-classification";

const lead: AccountFile = {
  id: "leads/example/Launch-Pilot.pdf",
  name: "Launch-Pilot.pdf",
  source: "lead",
  account: "promotions@theresuscitationist.com",
  context: "Example Health · Contact",
  folder: "Leads",
  size: 7331,
  createdAt: "2026-12-01T00:00:00Z",
};
const sent: AccountFile = {
  ...lead,
  id: "sent:" + crypto.randomUUID() + ":" + crypto.randomUUID(),
  name: "Launch Pilot.PDF",
  context: "Following up",
  folder: "",
  source: "sent",
};
const partner = "Partnerships/Example Health/";
const folders = (files: AccountFile[]) =>
  Object.fromEntries(organizedFiles(files, []).map((f) => [f.id, f.folder]));

it("groups outbound copies with their matching lead independent of order, preserving both sources", () => {
  const items = [{ ...sent }, { ...lead }];
  const saved = structuredClone(items);
  const expected = {
    [lead.id]: partner + "Proposals",
    [sent.id]: partner + "Proposals",
  };
  expect(folders(items)).toEqual(expected);
  expect(folders([...items].reverse())).toEqual(expected);
  expect(items).toEqual(saved);
  for (const item of organizedFiles(items, [])) {
    expect(item).toEqual({ ...saved.find((f) => f.id === item.id), folder: partner + "Proposals" });
  }
});

it("keeps size mismatches, ambiguous companies, unassigned files and separate mailboxes apart", () => {
  const another = { ...lead, id: "another", context: "Example Holdings · Contact" };
  for (const records of [
    [{ ...lead, size: lead.size + 1 }, sent],
    [lead, another, { ...lead, id: "third" }, sent],
    [
      { ...lead, account: "hello@riseswfl.com" },
      { ...sent, account: "info@riseswfl.com" },
    ],
    [lead, { ...sent, account: "" }],
    [
      { ...lead, account: "" },
      { ...sent, account: "" },
    ],
  ]) {
    expect(folders(records)[sent.id]).toBe("Sent/Documents");
  }
});

it.each([
  ["Example-30s-Vertical-Demo.mp4", "Videos"],
  ["Example-Media-Kit.zip", "Media kits"],
  ["Example-Publishing-Kit.zip", "Media kits"],
  ["Example-Two-Classes.pdf", "Proposals"],
  ["Example-First-Call.pdf", "Proposals"],
  ["Would-You-Join.pdf", "Proposals"],
  ["Invoice-123.pdf", "Invoices"],
  ["Agreement.docx", "Agreements"],
])("places %s in the right partner subfolder alongside the matching email", (name, kind) => {
  const files = [
    { ...lead, name },
    { ...sent, name },
  ];
  expect(folders(files)).toEqual({ [lead.id]: partner + kind, [sent.id]: partner + kind });
});

it.each([
  ["Jump-Bag-Challenge.pdf", "Re: A custom design challenge with Example Health", "Proposals"],
  ["Example-Health-Press-Kit.pdf", "Example Health × Partner | Update", "Media kits"],
  ["Partner-Kit.pdf", "A challenge for Example Health’s next event", "Media kits"],
])(
  "recognizes an explicit campaign partner for %s only on sent promotion mail",
  (name, context, kind) => {
    const copy = { ...sent, name, context };
    expect(folders([copy])[sent.id]).toBe(partner + kind);
    expect(folders([{ ...copy, source: "received" }])[sent.id]).toMatch(/^Received\//);
    expect(folders([{ ...copy, account: "hello@riseswfl.com" }])[sent.id]).toMatch(/^Sent\//);
  },
);

it("does not infer a partner from mismatched press material or raw subject text", () => {
  expect(
    folders([{ ...sent, name: "Another-Press-Kit.pdf", context: "Example Health × Partner" }])[
      sent.id
    ],
  ).toBe("Sent/Media kits");
  expect(folders([{ ...sent, context: "Private subject" }])[sent.id]).toBe("Sent/Documents");
  expect(folders([{ ...lead, context: "Partnership lead" }])[lead.id]).toBe("Leads/Documents");
});

it("keeps every manual folder, including root, and uses original filenames to match renamed lead files", () => {
  for (const folder of ["", "Leads", "Custom/My folder"]) {
    const [a, b] = organizedFiles(
      [lead, sent],
      [{ id: lead.id, name: "Changed.pdf", account: lead.account, folder }],
    );
    expect(a).toMatchObject({ id: lead.id, name: "Changed.pdf", folder });
    expect(b.folder).toBe(partner + "Proposals");
  }
  expect(folders([{ ...lead, folder: "Existing" }])[lead.id]).toBe("Existing");
});

it("bounds and sanitizes imported folder segments, including control characters and Unicode separators", () => {
  for (const context of [
    "../test\\new\n\u202e",
    "／\\",
    "  .  ",
    "Company".repeat(40),
    "A".repeat(79) + "😀",
    "example@example.org",
    "A · Contact",
  ]) {
    const [item] = organizedFiles([{ ...lead, context }], []);
    const parts = item.folder.split("/");
    expect(parts.length).toBeLessThanOrEqual(3);
    for (const segment of parts) {
      expect(segment.length).toBeLessThanOrEqual(80);
      expect(fileChange.shape.folder.safeParse(segment).success).toBe(true);
      expect(segment).not.toMatch(/[\p{Cc}\p{Cf}\p{Cs}\\@]/u);
    }
  }
});

it("uses account and source context for billing, support and ordinary uploads", () => {
  const document = { ...sent, source: "received" as const, account: "info@certivo.tools" };
  expect(folders([{ ...document, name: "invoice_123.pdf" }])[sent.id]).toBe("Billing/Invoices");
  expect(
    folders([{ ...document, account: "support@kynomy.axtevi.com", name: "issue.jpg" }])[sent.id],
  ).toBe("Support/Images");
  expect(folders([{ ...document, name: "reports.csv", source: "upload" }])[sent.id]).toBe(
    "Uploads/Spreadsheets",
  );
});
