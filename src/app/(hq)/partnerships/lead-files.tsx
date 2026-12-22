"use client";

import { MessageImport } from "./message-import";
import { useEffect, useRef, useState } from "react";
import { Download, FileArchive, FileText, FolderLock, Pause, Play, Upload } from "lucide-react";
import {
  acceptFiles,
  fileHref,
  listFiles,
  maxFileSize,
  uploadFile,
  type LeadFile,
} from "@/lib/lead-files";
import { cn } from "@/lib/utils";

type Props = { lead: string; active: boolean };

function bytes(n: number) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return Math.ceil(n / 1024) + " KB";
  return Number((n / 1024 / 1024).toFixed(1)) + " MB";
}

function detail(file: LeadFile) {
  return file.name.split(".").pop()?.toUpperCase() + " · " + bytes(file.size);
}

function FileList({ lead, active, files }: Props & { files: LeadFile[] }) {
  const player = useRef<HTMLVideoElement>(null);
  const playRequest = useRef<string | null>(null);
  const [selection, select] = useState<string>();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState<string>();
  const videos = files.filter((file) => file.type.startsWith("video/"));
  const downloads = files.filter((file) => !file.type.startsWith("video/"));
  const current = videos.find((file) => file.id === selection) ?? videos[0];

  useEffect(() => {
    const video = player.current;
    if (!video) return;
    // Switching back to the tab must never start or resume playback by itself.
    if (!active) video.pause();
    else if (playRequest.current === current?.id) void video.play().catch(() => {});
    playRequest.current = null;
    return () => video.pause();
  }, [active, current?.id]);

  function toggle(file: LeadFile) {
    const video = player.current;
    if (!video) return;
    if (current.id !== file.id) {
      setPlaying(false);
      setFailed(undefined);
      playRequest.current = file.id;
      select(file.id);
    } else if (video.paused) {
      if (video.error) {
        setFailed(undefined);
        video.load();
      }
      void video.play().catch(() => {});
    } else video.pause();
  }

  return (
    <div className={cn("grid items-start gap-5", current && "md:grid-cols-[1.6fr_1fr]")}>
      {current && (
        <div className="min-w-0">
          <video
            key={current.id}
            ref={player}
            aria-label={current.name}
            className="aspect-video max-h-[50dvh] w-full rounded-xl bg-slate-950 object-contain"
            controls
            playsInline
            preload="metadata"
            src={fileHref(lead, current)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => setFailed(current.id)}
          />
          <p className="mt-2 text-sm font-medium">{current.name}</p>
          {failed === current.id && (
            <p role="alert" className="mt-1 text-sm text-amber-800 dark:text-amber-200">
              Preview unavailable. Try playing again or download the video.
            </p>
          )}
        </div>
      )}
      <div className="min-w-0 space-y-4">
        {current && (
          <section>
            <h4 className="mb-2 font-semibold">Videos</h4>
            <ul className="space-y-1.5">
              {videos.map((file) => {
                const chosen = current.id === file.id;
                const pause = chosen && playing;
                const Icon = pause ? Pause : Play;
                return (
                  <li
                    key={file.id}
                    className={cn(
                      "flex items-center rounded-xl border pr-1",
                      chosen
                        ? "border-teal-600/60 bg-teal-500/10 text-teal-900 dark:text-teal-100"
                        : "hover:bg-muted/60",
                    )}
                  >
                    <button
                      type="button"
                      aria-label={(pause ? "Pause " : "Play ") + file.name}
                      aria-current={chosen}
                      onClick={() => toggle(file)}
                      className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-left focus-visible:outline-2"
                    >
                      <Icon size={16} aria-hidden className="shrink-0" fill="currentColor" />
                      <span className="min-w-0 font-medium">
                        {file.name}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {detail(file)}
                        </span>
                      </span>
                    </button>
                    <a
                      aria-label={"Download " + file.name}
                      title={"Download " + file.name}
                      href={fileHref(lead, file, true)}
                      download={file.name}
                      className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-muted focus-visible:outline-2"
                    >
                      <Download size={17} aria-hidden />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {downloads.length > 0 && (
          <section>
            <h4 className="mb-2 font-semibold">Downloads</h4>
            <ul className="space-y-1.5">
              {downloads.map((file) => {
                const Icon = /\.zip$/i.test(file.name) ? FileArchive : FileText;
                return (
                  <li key={file.id}>
                    <a
                      href={fileHref(lead, file, true)}
                      download={file.name}
                      aria-label={"Download " + file.name}
                      className="flex min-h-14 items-center gap-3 rounded-xl border py-2 pr-4 pl-3 font-medium hover:border-teal-600 hover:bg-muted/60 focus-visible:outline-2"
                    >
                      <Icon
                        size={17}
                        aria-hidden
                        className="shrink-0 text-teal-700 dark:text-teal-200"
                      />
                      <span className="min-w-0">
                        {file.name}
                        <span className="block text-xs font-normal text-muted-foreground">
                          Download {detail(file)}
                        </span>
                      </span>
                      <Download size={17} aria-hidden className="ml-auto shrink-0" />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

export function LeadFiles(props: Props) {
  return <LeadFolder key={props.lead} {...props} />;
}

function LeadFolder({ lead, active }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<LeadFile[]>();
  const [loadError, setLoadError] = useState("");
  const [attempt, retry] = useState(0);
  const [progress, setProgress] = useState<{ label: string; percent: number }>();
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!active || files) return;
    let cancelled = false;
    listFiles(lead)
      .then((data) => {
        if (!cancelled) setFiles(data);
      })
      .catch((error) => {
        if (!cancelled)
          setLoadError(error instanceof Error ? error.message : "Could not load files.");
      });
    return () => {
      cancelled = true;
    };
  }, [active, lead, attempt, files]);

  async function add(batch: File[]) {
    if (!files || progress || !batch.length) return;
    const names = new Set(files.map((f) => f.name.toLowerCase()));
    const problems: string[] = [];
    setErrors([]);
    setNotice("");
    for (const [index, file] of batch.entries()) {
      if (names.has(file.name.toLowerCase())) {
        problems.push(file.name + " already exists. Rename the new copy to add it.");
        continue;
      }
      if (!file.size || file.size > maxFileSize) {
        problems.push(
          file.name + (file.size ? " exceeds " + bytes(maxFileSize) + "." : " is empty."),
        );
        continue;
      }
      const label = `Uploading ${index + 1} of ${batch.length} · ${file.name}`;
      setProgress({ label, percent: 0 });
      try {
        const saved = await uploadFile(lead, file, (percent) => setProgress({ label, percent }));
        names.add(saved.name.toLowerCase());
        setFiles((previous) => [...(previous ?? []), saved]);
      } catch (error) {
        problems.push(
          file.name + " · " + (error instanceof Error ? error.message : "Upload failed."),
        );
      }
    }
    setProgress(undefined);
    setErrors(problems);
    const count = batch.length - problems.length;
    if (count) setNotice(count + (count === 1 ? " file added." : " files added."));
  }

  if (!files) {
    if (!loadError)
      return (
        <p role="status" className="text-sm">
          Loading files…
        </p>
      );
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {loadError}
        <button
          type="button"
          className="rounded-lg border px-3 py-2 font-medium hover:bg-muted"
          onClick={() => {
            setLoadError("");
            retry((n) => n + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-2 font-semibold">
            <FolderLock size={17} aria-hidden /> Private files
          </h4>
          <p className="mt-1 text-xs text-muted-foreground">
            {files.length} {files.length === 1 ? "file" : "files"} · {bytes(maxFileSize)} per file
          </p>
        </div>
        <input
          hidden
          type="file"
          multiple
          accept={acceptFiles}
          ref={picker}
          aria-label="Select files"
          onChange={(event) => {
            const batch = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void add(batch);
          }}
        />
        <button
          type="button"
          onClick={() => picker.current?.click()}
          disabled={!!progress}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-800 px-4 py-2 font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 dark:bg-teal-200 dark:text-slate-950 dark:hover:bg-teal-100"
        >
          <Upload size={16} aria-hidden /> Add files
        </button>
      </div>
      <MessageImport onAdd={add} busy={!!progress} />
      {progress && (
        <div>
          <p role="status">{progress.label}</p>
          <progress
            aria-label={progress.label}
            className="h-2 w-full accent-teal-600"
            value={progress.percent}
            max={100}
          />
        </div>
      )}
      {notice && (
        <p role="status" className="text-teal-800 dark:text-teal-200">
          {notice}
        </p>
      )}
      {errors.length > 0 && (
        <ul
          role="alert"
          className="space-y-1 rounded-lg bg-amber-500/10 p-3 text-amber-900 dark:text-amber-100"
        >
          {errors.map((message, index) => (
            <li key={index}>{message}</li>
          ))}
        </ul>
      )}
      {files.length > 0 ? (
        <FileList lead={lead} files={files} active={active} />
      ) : (
        !progress && (
          <div className="rounded-xl border border-dashed px-4 py-10 text-center">
            <p className="font-medium">No files yet</p>
            <p className="mt-1 text-muted-foreground">
              Add videos, media kits or documents for this lead.
            </p>
          </div>
        )
      )}
    </div>
  );
}
