import "server-only";
import { readReach, importReach } from "./hq";
import { sourceFor, prefix } from "./human";

// Serialize writes within each function instance. Write the related buckets
// in one private snapshot import. Different instances can still race.
let tail = Promise.resolve();
export function countAudience(site: string, keys: string[]) {
  if (!keys.length) return Promise.resolve(true);
  const source = sourceFor(site);
  const job = tail.then(async () => {
    const { today, reports } = await readReach(1);
    const values = new Map(
      reports.filter((r) => r.day === today && r.source === source).map((r) => [r.label, r.value]),
    );
    const increments = keys.map((k) => {
      const key = prefix(today) + k;
      return [today, source, key, Math.min(1000000, (values.get(key) ?? 0) + 1)];
    });
    return importReach({ web: [], reports: increments });
  });
  tail = job.then(
    () => {},
    () => {},
  );
  return job;
}
