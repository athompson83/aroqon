import { it, expect } from "vitest";
import {
  fileBusiness,
  fileChanges,
  applyLabels,
  mailLocation,
  fileLocation,
  type AccountFile,
} from "@/lib/account-files";
const original: AccountFile = {
  id: "leads/example/Proposal.pdf",
  source: "lead",
  name: "Proposal.pdf",
  account: "promotions@theresuscitationist.com",
  folder: "Leads",
  size: 1000,
  createdAt: "2026-12-01T00:00:00Z",
  context: "Example",
};
const change = {
  id: original.id,
  account: "info@certivo.tools",
  folder: "Proposals",
  name: "December offer.pdf",
};
it("organizes by mailbox without rewriting the source", () => {
  const edits = fileChanges.parse({ revision: "new", changes: [change] });
  const file = applyLabels([original, original], edits.changes);
  expect(file).toEqual([{ ...original, ...change }]);
  expect(fileBusiness(file[0].account)).toBe("certivo");
  expect(fileLocation(file[0].id)).toEqual({ lead: "example", name: "Proposal.pdf" });
  expect(original.name).toBe("Proposal.pdf");
  expect(fileBusiness("support@kynomy.axtevi.com")).toBe("axtevi");
  expect(fileBusiness("")).toBe("review");
});
it("keeps attachment IDs separate from object keys", () => {
  const id = crypto.randomUUID(),
    file = crypto.randomUUID();
  const key = "received:" + id + ":" + file;
  expect(mailLocation(key)).toEqual({ message: id, file, direction: "received" });
  expect(fileLocation(key)).toBeNull();
  expect(fileLocation("accounts/adam@riseswfl.com/Offer.pdf")).toEqual({
    lead: "account:adam@riseswfl.com",
    name: "Offer.pdf",
  });
  for (const patch of [
    { id: key + ":more" },
    { id: "leads/example/../Offer.pdf" },
    { folder: "../hidden" },
    { account: "evil@notriseswfl.com" },
    { name: "a\r\nb.pdf" },
  ])
    expect(
      fileChanges.safeParse({ revision: "new", changes: [{ ...change, ...patch }] }).success,
    ).toBe(false);
  expect(fileChanges.safeParse({ revision: "new", changes: [change, change] }).success).toBe(false);
});
