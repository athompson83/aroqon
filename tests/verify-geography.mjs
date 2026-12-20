import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  geography,
  regionName,
  countryName,
  countBand,
} from "../src/lib/geography.ts";
const request = (country, region) =>
  new Headers({
    ...(country ? { "x-vercel-ip-country": country } : {}),
    ...(region ? { "x-vercel-ip-country-region": region } : {}),
    "x-vercel-ip-city": "UNUSED",
    "x-forwarded-for": "203.0.113.42",
  });
test("Only coarse platform location is returned", () => {
  assert.deepEqual(geography(request("US", "FL"), true), {
    country: "US",
    region: "FL",
  });
  assert.deepEqual(geography(request("US", "FL"), false), {
    country: "US",
    region: null,
  });
  assert.deepEqual(geography(request("CA", "ON"), true), {
    country: "CA",
    region: "ON",
  });
});
test("Missing or unsupported country cannot become a visit to a guessed location", () => {
  for (const country of [undefined, "ZZ", "XX", "EU", "US,AU", "uS"])
    assert.equal(geography(request(country, "FL"), true), null);
});
test("Bad or missing region keeps country only", () => {
  for (const region of [undefined, "QQ", "Florida", "FL,NY", "00"])
    assert.deepEqual(geography(request("US", region), true), {
      country: "US",
      region: null,
    });
});
test("Labels distinguish approximate bands from exact counts", () => {
  assert.equal(regionName("US", "FL"), "Florida");
  assert.equal(regionName("CA", "ON"), "Canada (ON)");
  assert.equal(countryName("US"), "United States");
  assert.equal(countBand(20), "20–39");
});
test("Existing privacy gates run before geography; no raw request fields are written", () => {
  const route = readFileSync("src/app/api/reach/route.ts", "utf8");
  assert.match(
    route,
    /sec-gpc[\s\S]*dnt[\s\S]*headless[\s\S]*signal.safeParse[\s\S]*HQ_GEOGRAPHY_ENABLED/,
  );
  assert.match(route, /event.kind === "view"[\s\S]*event.page !== "other"/);
  assert.match(
    route,
    /recordGeography\(site, location.country, location.region\)/,
  );
  const page = readFileSync("src/app/(hq)/analytics/page.tsx", "utf8");
  assert.match(page, /await isOwner\(\)[\s\S]*<GeographyPanel/);
});
test("Database design keeps increments atomic and suppresses exact low counts", () => {
  const sql = readFileSync(
    "supabase/migrations/20261220223000_hq_geography.sql",
    "utf8",
  );
  assert.match(
    sql,
    /on conflict \(site, slot, country, region\) do update[\s\S]*current_bucket.hits \+ 1/,
  );
  assert.match(sql, /week_start = w and hits >= 20/);
  assert.match(sql, /hits \/ 20 \* 20 as band/);
  assert.equal((sql.match(/perform hq.assert_key\(p_key\)/g) ?? []).length, 2);
  assert.match(sql, /enable row level security/);
});
