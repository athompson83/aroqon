// Run locally on already verified live Checkout sessions. No network or logging.
// Mirrors MasterTheNREMT server/entitlement.mjs purchaseId and server/field-notes.mjs.
import { createHash } from "node:crypto";
const digest = (input) => createHash("sha256").update(input).digest("hex");

export function matchPaidSession(id) {
  if (typeof id !== "string" || !/^cs_live_[A-Za-z0-9]{8,240}$/.test(id)) {
    throw Error("Expected a verified live Checkout session");
  }
  const h = digest("nremt-purchase:" + id);
  const purchase = [
    h.slice(0, 8),
    h.slice(8, 12),
    "8" + h.slice(13, 16),
    (8 | (parseInt(h[16], 16) & 3)).toString(16) + h.slice(17, 20),
    h.slice(20, 32),
  ].join("-");
  return digest("notes-v1:" + purchase);
}
