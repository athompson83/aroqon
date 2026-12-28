"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { appearance, themeKey, type Theme } from "@/lib/appearance";

const options = [
  { mode: "light", label: "Light", Icon: Sun },
  { mode: "dark", label: "Dark", Icon: Moon },
  { mode: "system", label: "System", Icon: Monitor },
] as const;

function apply(mode: Theme) {
  const root = document.documentElement;
  if (mode === "system") root.removeAttribute("data-theme");
  else root.dataset.theme = mode;
}

function subscribe(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key !== themeKey && event.key !== null) return;
    apply(appearance(event.newValue));
    notify();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(themeKey, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(themeKey, notify);
  };
}

function select(mode: Theme) {
  apply(mode);
  window.dispatchEvent(new Event(themeKey));
  try {
    if (mode === "system") localStorage.removeItem(themeKey);
    else localStorage.setItem(themeKey, mode);
  } catch {
    // The selected theme still works for this page in restricted browsers.
  }
}

export function ThemeSwitch() {
  const current = useSyncExternalStore(
    subscribe,
    () => appearance(document.documentElement.getAttribute("data-theme")),
    () => "system",
  );
  return (
    <fieldset className="hq-themes flex items-center rounded-xl border bg-muted p-0.5">
      <legend className="sr-only">Appearance</legend>
      {options.map(({ mode, label, Icon }) => (
        <label key={mode} className="relative cursor-pointer" title={label + " theme"}>
          <input
            type="radio"
            className="peer sr-only"
            name="hq-appearance"
            aria-label={label + " theme"}
            value={mode}
            checked={mode === current}
            onChange={() => select(mode)}
          />
          <span className="grid size-8 place-items-center rounded-[9px] text-muted-foreground hover:text-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-ring sm:w-9">
            <Icon size={17} aria-hidden />
          </span>
        </label>
      ))}
    </fieldset>
  );
}
