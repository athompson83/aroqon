"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { z } from "zod";

const attachments = z.array(
  z.object({ id: z.uuid(), name: z.string(), size: z.int().nonnegative() }),
);
type Props = { id: string; direction: "sent" | "received" };

export function MailAttachments({ id, direction }: Props) {
  const url = "/api/mail-attachments?" + new URLSearchParams({ id, direction });
  const [attempt, retry] = useState(0);
  const [state, setState] = useState<{ url: string; files: z.infer<typeof attachments> | null }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // Avoid provider requests for messages skipped during rapid navigation.
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(url, { cache: "no-store", signal });
        if (!response.ok || response.redirected) throw new Error();
        const files = attachments.parse(await response.json());
        if (!signal.aborted) setState({ url, files });
      } catch {
        if (!signal.aborted) setState({ url, files: null });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, attempt]);
  if (state?.url !== url || state.files?.length === 0) return null;
  if (!state.files)
    return (
      <p className="my-2 text-xs text-muted-foreground" role="status">
        Could not check attachments.{" "}
        <button
          type="button"
          className="underline"
          onClick={() => {
            setState(undefined);
            retry((n) => n + 1);
          }}
        >
          Try again
        </button>
      </p>
    );
  return (
    <ul
      aria-label="Attachments"
      className="my-2 flex max-h-28 flex-wrap gap-2 overflow-auto text-xs"
    >
      {state.files.map((file) => (
        <li key={file.id} className="min-w-0 max-w-full">
          <a
            className="flex min-h-9 items-center gap-2 rounded-lg border bg-card px-3 py-2 hover:bg-muted focus-visible:outline-2"
            download={file.name}
            aria-label={"Download " + file.name}
            href={url + "&file=" + file.id}
          >
            <Download size={14} className="shrink-0" aria-hidden />
            <span className="truncate font-medium" title={file.name}>
              {file.name}
            </span>
            <span className="shrink-0 text-muted-foreground">
              {file.size < 1024
                ? file.size + " B"
                : file.size < 1048576
                  ? Math.ceil(file.size / 1024) + " KB"
                  : (file.size / 1048576).toFixed(1) + " MB"}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
