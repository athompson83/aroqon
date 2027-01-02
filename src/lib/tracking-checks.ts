import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { trackingStatus } from "./hq";
import { probeSignature } from "./scrubs-probe";
import { platforms } from "./show-clicks";
import { sources, medSource } from "./practice";
import catalog from "./book-routes.json";

const ems = "master-the-nremt",
  cardio = "masteringcardiology",
  resus = "the-resuscitationist";
export const checkedSite = z.enum([ems, cardio, resus]);
type Site = z.infer<typeof checkedSite>;
const origins = {
  [ems]: "https://masterthenremt.com",
  [cardio]: "https://www.masteringcardiology.com",
  [resus]: "https://www.theresuscitationist.com",
};
type Test = { label: string; path: string; check: Record<string, unknown> };
const affiliate = "/api/affiliate-events",
  server = "/api/nremt-events";
const receipt = () => randomBytes(32).toString("hex");

export function trackingCases(site: Site) {
  const items: Test[] = [];
  const reach = site === resus ? "/api/practice-events?audience=2" : "/api/reach";
  const add = (label: string, check: Test["check"], path = reach) => {
    items.push({ label, path, check });
  };
  const attribution = { campaign: "study_bridge", via: "youtube" };
  for (const kind of ["view", "engaged", "amazon", "lulu", "newsletter"]) {
    add("Audience · " + kind, {
      v: 2,
      kind,
      channel: "direct",
      page: "/",
      gap: kind === "view" || kind === "engaged" ? 29 : 0,
      ...attribution,
    });
  }
  add("Returning browser", { v: 2, kind: "view", channel: "newsletter", page: "/books", gap: 1 });
  add("Blocked storage", { v: 2, kind: "view", channel: "referral", page: "other", gap: -1 });
  for (const kind of [
    "signup",
    "pricing",
    "study",
    "download",
    ...(site === resus ? ["play", "listen60"] : []),
  ]) {
    add("Action · " + kind, { channel: "owned", kind, ...attribution });
  }
  if (site === resus) {
    for (const show of ["hotwash", "handoff"])
      for (const platform of Object.keys(platforms))
        add(show + " · " + platform, { v: 3, show, platform });
    add("Hotwash · episode minute", { v: 4, kind: "listen60", show: "hotwash", episode: "S1E1" });
    for (const source of Object.keys(sources))
      for (const kind of medSource(source) ? ["arrival", "download"] : ["arrival", "answer", "lab"])
        add(source + " · " + kind, { source, kind }, "/api/practice-events");
  } else if (site === cardio) {
    for (const channel of ["direct", "owned", "other"])
      for (const kind of ["home_view", "quiz_start", "nremt_sample"])
        add(channel + " · " + kind, { v: 5, channel, kind });
    for (const channel of ["masterthenremt", "theresuscitationist"])
      add(channel + " · quiz arrival", { v: 5, channel, kind: "quiz_arrival" });
  } else {
    add("Quiz link", { v: 5, kind: "quiz_link", channel: "masterthenremt" });
    add("Sample arrival", { v: 5, kind: "sample_arrival", channel: cardio });
    for (const path of ["direct", "sample", "other"]) {
      for (const stage of path === "other"
        ? []
        : path === "sample"
          ? ["signup", "pricing"]
          : ["landing", "started", "completed", "signup", "pricing"])
        add(path + " · " + stage, { v: 6, stage, path });
      for (const stage of ["requested", "account", "checkout", "monthly", "pass"]) {
        const extra =
          path === "other"
            ? {}
            : stage === "checkout"
              ? { entry: "home" }
              : ["monthly", "pass"].includes(stage)
                ? { link: receipt() }
                : {};
        add(path + " · " + stage, { stage, path, receipt: receipt(), ...extra }, server);
      }
    }
    for (const stage of ["workspace", "finished"])
      add("Free · " + stage, { v: 7, stage, entry: "workspace" });
    for (const entry of ["home", "study", "session", "exam", "cody", "ecg", "anatomy", "access"])
      for (const stage of ["compare", "review"]) add(entry + " · " + stage, { v: 7, stage, entry });
  }
  const domain = new URL(origins[site]).hostname.replace(/^www\./, "");
  for (const [i, r] of catalog.routes
    .filter((r) => r.site === domain && (r.tag.startsWith("arq") || r.tag.startsWith("ap-nr-")))
    .entries()) {
    const kinds = r.tag.startsWith("ap-")
      ? ["view", "preview", "card_click", "reader_click", "click"]
      : ["view", "click"];
    for (const kind of kinds)
      add(
        r.placement + " · " + kind,
        { kind, tag: r.tag, placement: r.placement, asin: r.skus[i % r.skus.length] },
        affiliate,
      );
  }
  const tools =
    site === ems
      ? [["arqnremtkit-20", "1423251385"]]
      : site === cardio
        ? [["arqecgtools-20", "1423251490"]]
        : [
            ["arqresusgear-20", "B0001VNZQO"],
            ["arqstudyyt-20", "1423251490"],
          ];
  for (const [tag, asin] of tools)
    for (const kind of ["view", "click"]) add(tag + " · " + kind, { kind, tag, asin }, affiliate);
  return items;
}

async function send(site: Site, { path, label, check }: Test) {
  const origin = origins[site];
  const raw = JSON.stringify({ check });
  const ts = String(Date.now());
  try {
    const res = await fetch("https://hq.aroqon.com" + path, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5500),
      headers: {
        "content-type": path === server ? "application/json" : "text/plain",
        origin,
        ...(path === server ? { authorization: "Bearer " + process.env.NREMT_EVENT_KEY } : {}),
        "user-agent": "Aroqon HQ diagnostics",
        "x-hq-time": ts,
        "x-hq-probe": probeSignature(path.split("?")[0], raw, ts, origin),
      },
      body: raw,
    });
    return {
      label,
      ok:
        res.status === 204 &&
        res.headers.get("access-control-allow-origin") === origin &&
        res.headers.get("x-hq-probe-result") === "rolled-back",
    };
  } catch {
    return { label, ok: false };
  }
}

export async function runTracking(site: Site) {
  const items = trackingCases(site);
  const results = [];
  for (let i = 0; i < items.length; i += 5) {
    results.push(...(await Promise.all(items.slice(i, i + 5).map((item) => send(site, item)))));
  }
  const failures = results.filter((r) => !r.ok).map((r) => r.label);
  const saved = await trackingStatus(site, { total: results.length, failures });
  if (!saved) throw Error("Unable to save check summary");
  return results;
}
