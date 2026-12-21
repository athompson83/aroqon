"use client";
import { useState } from "react";
import { submitProposal } from "./actions";
export function ProposalForm({
  source,
  id,
  time,
  signature,
}: {
  source: string;
  id: string;
  time: number;
  signature: string;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  if (status === "saved")
    return (
      <section role="status" className="my-auto p-8">
        <p className="text-sm font-semibold text-teal-800">INQUIRY RECEIVED</p>
        <h2 className="mt-4 text-3xl font-semibold">Thanks for reaching out.</h2>
        <p className="mt-3">
          Your message is in our private partnerships inbox. We’ll use your email to follow up.
        </p>
      </section>
    );
  const field =
    "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal text-base text-slate-900 focus:outline-2 focus:outline-teal-600";
  return (
    <form
      className="grid gap-4 p-6 text-sm font-semibold sm:p-9"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setStatus("");
        try {
          setStatus(
            await submitProposal(source, id, time, signature, new FormData(e.currentTarget)),
          );
        } catch {
          setStatus("Connection interrupted. Please retry without closing this page.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="text-2xl tracking-tight">Tell us about your campaign</h2>
      <input type="text" name="website" hidden tabIndex={-1} autoComplete="off" />
      <label>
        Your name
        <input className={field} name="name" required maxLength={120} autoComplete="name" />
      </label>
      <label>
        Organization
        <input
          className={field}
          name="company"
          required
          maxLength={160}
          autoComplete="organization"
        />
      </label>
      <label>
        Work email
        <input
          className={field}
          type="email"
          name="email"
          required
          maxLength={254}
          autoComplete="email"
        />
      </label>
      <label>
        Campaign idea
        <textarea
          className={field}
          name="message"
          rows={4}
          required
          maxLength={4000}
          placeholder="What are you promoting, who should it reach, and when?"
        />
      </label>
      <p className="text-xs leading-5 font-normal text-slate-600">
        We store your details privately to review your proposal and contact you. Please leave out
        patient information.
      </p>
      {status && (
        <p role="alert" className="text-red-800">
          {status}
        </p>
      )}
      <button
        disabled={busy}
        className="cursor-pointer rounded-lg bg-teal-800 p-3 text-base text-white hover:bg-teal-900 disabled:opacity-60"
      >
        {busy ? "Sending…" : "Send inquiry →"}
      </button>
    </form>
  );
}
