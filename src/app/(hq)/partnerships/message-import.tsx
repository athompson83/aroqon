"use client";
import { useRef, useState } from "react";
import { messageFiles, maxMessageSize } from "@/lib/message-files";

export function MessageImport({
  onAdd,
  busy,
}: {
  onAdd: (files: File[]) => Promise<void>;
  busy: boolean;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [list, setList] = useState<File[]>([]);
  const [chosen, select] = useState<File[]>([]);
  const [error, fail] = useState("");
  const [working, setWorking] = useState(false);
  async function read(file?: File) {
    fail("");
    setList([]);
    select([]);
    setWorking(true);
    try {
      if (file && file.size > maxMessageSize) throw new Error("Use a message under 36 MB.");
      const next = messageFiles(file ? await file.text() : (input.current?.value ?? ""));
      setList(next);
      select(next);
      if (input.current) input.current.value = "";
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not extract attachments.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <details className="rounded-lg border p-3 text-xs">
      <summary className="cursor-pointer font-semibold text-teal-800 dark:text-teal-200">
        Import attachments from email
      </summary>
      <div className="mt-3 space-y-3">
        <p>
          Choose an exported email (.eml) or paste its original message source. Only the files you
          select are uploaded to this lead.
        </p>
        <input
          aria-label="Choose an EML file"
          type="file"
          disabled={working || busy}
          accept=".eml,message/rfc822"
          className="max-w-full file:mr-2 file:rounded-md file:border file:px-2 file:py-1"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
            e.target.value = "";
          }}
        />
        <textarea
          rows={2}
          wrap="off"
          autoComplete="off"
          spellCheck={false}
          ref={input}
          disabled={working || busy}
          maxLength={maxMessageSize}
          aria-label="Original email source"
          placeholder="Paste original email source"
          className="block w-full rounded-md border bg-background p-2 font-mono"
        />
        <button
          type="button"
          disabled={working || busy}
          className="rounded-lg border px-3 py-2 font-medium hover:bg-muted"
          onClick={() => void read()}
        >
          Find attachments
        </button>
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        {list.length > 0 && (
          <fieldset className="space-y-2" disabled={busy || working}>
            {list.map((file, i) => (
              <label className="flex items-center gap-2" key={i}>
                <input
                  type="checkbox"
                  checked={chosen.includes(file)}
                  onChange={(e) =>
                    select(e.target.checked ? [...chosen, file] : chosen.filter((f) => f !== file))
                  }
                />
                {file.name} · {file.size.toLocaleString("en-US")} bytes
              </label>
            ))}
            <button
              type="button"
              disabled={!chosen.length}
              className="rounded-lg bg-teal-800 px-3 py-2 font-semibold text-white disabled:opacity-50"
              onClick={async () => {
                setWorking(true);
                try {
                  await onAdd(chosen);
                  setList([]);
                  select([]);
                } finally {
                  setWorking(false);
                }
              }}
            >
              Add selected files ({chosen.length})
            </button>
          </fieldset>
        )}
      </div>
    </details>
  );
}
