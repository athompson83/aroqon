import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { appearance, restoreTheme, themeKey } from "@/lib/appearance";

describe("HQ appearance before hydration", () => {
  it.each(["light", "dark", "system", "invalid", "", null])(
    "matches the switch for %j",
    (saved) => {
      const root = { dataset: {} as { theme?: string } };
      const localStorage = { getItem: (key: string) => (key === themeKey ? saved : null) };
      runInNewContext(restoreTheme, { document: { documentElement: root }, localStorage });
      expect(root.dataset.theme ?? "system").toBe(appearance(saved));
      expect(root.dataset.theme).toBe(saved === "dark" || saved === "light" ? saved : undefined);
    },
  );
  it("leaves the system colors active when storage is blocked", () => {
    const root = { dataset: {} };
    runInNewContext(restoreTheme, {
      document: { documentElement: root },
      localStorage: {
        getItem() {
          throw new Error("Blocked");
        },
      },
    });
    expect(root.dataset).toEqual({});
  });
});
