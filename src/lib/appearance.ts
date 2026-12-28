export const themeKey = "aroqon-hq-theme";
export type Theme = "light" | "dark" | "system";

export function appearance(value: string | null): Theme {
  return value === "light" || value === "dark" ? value : "system";
}

// Only static source is interpolated. System mode leaves the browser in charge,
// including when storage is blocked or JavaScript hasn't loaded.
export const restoreTheme = `try {
  var mode = localStorage.getItem("${themeKey}");
  if (mode === "light" || mode === "dark") document.documentElement.dataset.theme = mode;
} catch {}`;
