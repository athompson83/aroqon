import { expect, it } from "vitest";
import { folderView, inFolder, parents, uploadName } from "@/lib/file-folders";
import type { AccountFile } from "@/lib/account-files";
const account = "adam@riseswfl.com";
function file(folder: string, mailbox = account): AccountFile {
  return {
    id: crypto.randomUUID(),
    name: "Offer.pdf",
    size: 100,
    account: mailbox,
    folder,
    context: "",
    source: "upload",
    createdAt: "2026-12-22T10:00:00Z",
  };
}
it("counts nested files and includes explicitly created empty folders for one mailbox", () => {
  const stored = [
    file("Work"),
    file("Work/School/Offers"),
    file("Work/School/Kits"),
    file("Works"),
    file("Work/Extras", "info@riseswfl.com"),
    file("Work/More", "info@certivo.tools"),
  ];
  const created = [
    { account, path: "Work/School/2027" },
    { account: "info@certivo.tools", path: "Work/Private" },
  ];
  const view = folderView(stored, created, "rise", account, "Work");
  expect(view.direct).toEqual([stored[0]]);
  expect(view.within.length).toBe(3);
  expect(view.children).toEqual([{ path: "Work/School", name: "School", count: 2 }]);
  expect(
    folderView(stored, created, "rise", account, "Work/School").children.map((c) => [
      c.name,
      c.count,
    ]),
  ).toEqual([
    ["2027", 0],
    ["Kits", 1],
    ["Offers", 1],
  ]);
  expect(folderView(stored, created, "rise", "", "Work").within.length).toBe(4);
  expect(folderView(stored, created, "", "", "").within.length).toBe(6);
});
it("uses path segment boundaries in breadcrumbs, root and searches", () => {
  expect(parents("A/B/C")).toEqual(["A", "A/B", "A/B/C"]);
  expect(parents("")).toEqual([]);
  expect(inFolder("Media/2027", "Media")).toBe(true);
  expect(inFolder("Media kit", "Media")).toBe(false);
  expect(inFolder("Media", "")).toBe(true);
});
it("handles equal filenames across folders without replacing storage objects", () => {
  const used = new Set(["Proposal.pdf", "Proposal (2).pdf"]);
  expect(uploadName("Proposal.pdf", used)).toBe("Proposal (3).pdf");
  expect(uploadName("Proposal 2.pdf", used)).toBe("Proposal 2.pdf");
  const long = "x".repeat(176) + ".pdf";
  expect(uploadName(long, new Set([long]))).toHaveLength(180);
});
