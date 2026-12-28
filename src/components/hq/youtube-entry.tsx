"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { recordYouTube } from "@/lib/actions";
import { keys, labels, unit } from "@/lib/youtube";

export function YouTubeEntry() {
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const router = useRouter();
  return (
    <details className="col-span-full min-w-0 rounded-xl border bg-card p-5">
      <summary className="cursor-pointer font-semibold">Record a Studio review</summary>
      <p className="mt-3 text-sm text-muted-foreground">
        Use the same completed 28 days for every field. Enter percentages on a scale of 0 to 100.
        Leave unavailable figures blank. Only enter site revenue matched to YouTube campaigns and
        verified purchases.
      </p>
      <form
        className="mt-4 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          const values = Object.fromEntries(
            keys.flatMap((k) => (fd.get(k) ? [[k, Number(fd.get(k))]] : [])),
          );
          setBusy(true);
          setStatus("Saving review…");
          try {
            const result = await recordYouTube({
              ...values,
              end: fd.get("end"),
              notes: fd.get("notes"),
            });
            if (result.ok) {
              form.reset();
              setStatus("Saved review for " + result.data);
              router.refresh();
            } else setStatus(result.error);
          } catch {
            setStatus("Check the latest saved date before retrying.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <label className="text-sm">
            Period ending
            <input
              className="mt-1 block w-full rounded border bg-background p-2"
              type="date"
              name="end"
              required
            />
          </label>
          {keys.map((k) => (
            <label key={k} className="text-sm">
              {labels[k]}
              {unit(k) === "pct" ? " (%)" : unit(k) === "usd" ? " (USD)" : ""}
              <input
                required={["net", "hours", "revenue", "views"].includes(k)}
                name={k}
                type="number"
                step="any"
                className="mt-1 block w-full rounded border bg-background p-2"
              />
            </label>
          ))}
        </div>
        <label className="block text-sm">
          Findings and next actions
          <textarea
            name="notes"
            className="mt-1 block w-full rounded border bg-background p-3"
            rows={5}
            required
            minLength={8}
            maxLength={3000}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          Save weekly review
        </button>
        <span role="status" className="ml-4 text-sm">
          {status}
        </span>
      </form>
    </details>
  );
}
