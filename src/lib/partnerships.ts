import { z } from "zod";

export const partnershipStatus = z.enum(["new", "contacted", "proposal", "booked", "declined"]);

export const partnershipStatusLabel: Record<z.infer<typeof partnershipStatus>, string> = {
  new: "New",
  contacted: "Contacted",
  proposal: "Proposal",
  booked: "Booked",
  declined: "Declined",
};

const singleLine = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\x00-\x1f\x7f]+$/u);
const multiline = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]*$/u);

export const partnershipSubmission = z.strictObject({
  submissionId: z.uuid(),
  source: z
    .string()
    .min(1)
    .max(70)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: singleLine(120),
  company: singleLine(160),
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .transform((value) => value.toLowerCase()),
  message: multiline(1, 4000),
});

export type PartnershipSubmission = z.infer<typeof partnershipSubmission>;
export const partnershipIngestResult = z.enum(["created", "duplicate", "conflict"]);
const dateTime = z.iso.datetime({ offset: true });
export const partnershipInquiry = partnershipSubmission.extend({
  id: z.uuid(),
  receivedAt: dateTime,
  updatedAt: dateTime,
  status: partnershipStatus,
  notes: multiline(0, 4000),
});
export const partnershipPage = z.array(partnershipInquiry).max(26);

export const partnershipUpdate = z.strictObject({
  id: z.uuid(),
  updatedAt: dateTime,
  status: partnershipStatus,
  notes: multiline(0, 4000),
});
