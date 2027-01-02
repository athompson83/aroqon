import { it, expect } from "vitest";
import { releases } from "@/lib/release-desk";
it("keeps file verification separate from publication and ignores summaries", () => {
  const rows = releases(`## Summary
| Collection | 5 | Staged |
### Studio — 3 files
| Asset | Format | Status |
| [Alpha](https://www.dropbox.com/preview/Alpha.mp4) | Short | Staged; verify platform |
| [Beta](https://www.dropbox.com.example.org/preview/b) | Short | Exact revision unverified |
## Show releases
| Asset | Status | Evidence |
| Episode | Episode published, exact version unknown | Manual |
## Previously recorded release tracker
| Content | Recorded state | Next action |
| Review | Historical clinical review hold | Check |
| Series | Jan 12 scheduled (owner report) | Verify |`);
  expect(rows.map((x) => x.status)).toEqual([
    "Staged",
    "Verify status",
    "Published",
    "Hold",
    "Scheduled",
  ]);
  expect(rows[0].url).toBe("https://www.dropbox.com/preview/Alpha.mp4");
  expect(rows[1].url).toBeUndefined();
});
