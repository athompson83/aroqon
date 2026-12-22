"use client";

import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { disconnectCalendar, pairCalendar, saveEndpoint } from "./connection-actions";

const button =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-60";

export function Connection({ paired, endpoint }: { paired: boolean; endpoint: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);

  async function run(action: "copy" | "disconnect" | "save", form?: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (action === "copy") {
        const result = await pairCalendar();
        if (!result.ok) return setMessage(result.error);
        try {
          await navigator.clipboard.writeText(result.data);
          setMessage("Pairing key copied. Paste it only into the HQ_KEY script property.");
        } catch {
          setMessage("Could not copy the key. Allow clipboard access and try again.");
        }
      } else if (action === "save" && form) {
        const result = await saveEndpoint(String(new FormData(form).get("url") ?? "").trim());
        if (!result.ok) return setMessage(result.error);
        form.reset();
        setMessage("Deployment URL saved.");
      } else if (action === "disconnect") {
        const result = await disconnectCalendar();
        if (!result.ok) return setMessage(result.error);
        setConfirming(false);
        setMessage("Live connection disconnected. Hourly checks continue.");
      }
    } catch {
      setMessage("Change unconfirmed. Check the connection before trying again.");
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <details className="border-t pt-3">
      <summary className="cursor-pointer text-sm font-medium">Connection setup</summary>
      <div className="mt-3 space-y-3 text-sm">
        <p className="text-xs leading-relaxed text-muted-foreground">
          In the private Apps Script project, save the pairing key under Project Settings → Script
          Properties as <code>HQ_KEY</code>. Run <code>install</code> and authorize calendar access.
        </p>
        <button type="button" className={button} disabled={busy} onClick={() => run("copy")}>
          <Copy size={14} aria-hidden /> Copy pairing key
        </button>
        {paired && (
          <>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void run("save", event.currentTarget);
              }}
            >
              <label className="min-w-0 grow basis-64 text-xs font-medium">
                Apps Script deployment URL
                <input
                  className="mt-1 block min-h-9 w-full rounded-lg border bg-background px-3 text-sm"
                  type="url"
                  name="url"
                  required
                  autoComplete="off"
                  placeholder="https://script.google.com/macros/s/…/exec"
                />
              </label>
              <button className={button} disabled={busy} type="submit">
                Save deployment URL
              </button>
            </form>
            <p className="text-xs text-muted-foreground">
              {endpoint
                ? "A deployment URL is saved. Enter another only to replace it."
                : "Optional. A web app deployment lets HQ request a check as soon as you save."}
            </p>
            {confirming ? (
              <div className="space-y-2 rounded-lg bg-muted p-3 text-xs">
                <p>
                  Revoke the pairing key? Hourly checks and existing meetings will stay in place.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button className={button} disabled={busy} onClick={() => setConfirming(false)}>
                    Cancel
                  </button>
                  <button
                    className={button + " text-destructive"}
                    disabled={busy}
                    onClick={() => run("disconnect")}
                  >
                    Confirm disconnect
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="py-1 text-xs font-medium text-destructive hover:underline"
                disabled={busy}
                onClick={() => setConfirming(true)}
              >
                Disconnect live sync
              </button>
            )}
          </>
        )}
        <p role="status" className="text-xs font-medium empty:hidden">
          {busy ? "Working…" : message}
        </p>
      </div>
    </details>
  );
}
