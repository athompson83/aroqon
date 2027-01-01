import { it, expect } from "vitest";
import catalog from "../src/lib/book-routes.json";
import { validate } from "../src/lib/affiliate-events";
const headers = (domain: string) =>
  new Headers({
    origin: "https://" + domain,
    "content-type": "text/plain;charset=UTF-8",
    "sec-fetch-mode": "cors",
    "user-agent": "Mozilla/5.0",
  });
it("accepts every atlas placement and rejects cross-site events and fabricated sales", () => {
  let count = 0;
  for (const r of catalog.routes.filter((r) => /^ap-(nr|rn)-/.test(r.tag))) {
    const h = headers(r.site),
      wrong = headers(
        r.site === "masterthenremt.com" ? "scrubsandshears.com" : "masterthenremt.com",
      );
    for (const asin of r.skus)
      for (const kind of ["view", "preview", "card_click", "reader_click"]) {
        const data = { tag: r.tag, placement: r.placement, asin, kind };
        expect(validate(h, JSON.stringify(data))).toEqual(data);
        expect(validate(wrong, JSON.stringify(data))).toBeNull();
        count++;
      }
  }
  expect(count).toBe(27 * 13 * 4);
  const h = headers("masterthenremt.com");
  for (const [tag, kind] of [
    ["ap-nr-card-paid", "click"],
    ["ap-nr-feature", "sale"],
    ["arqnremtbooks-20", "preview"],
    ["ap-nr-unknown", "card_click"],
  ]) {
    expect(
      validate(h, JSON.stringify({ tag, placement: tag, asin: "LULDY2K5RZ", kind })),
    ).toBeNull();
  }
});
