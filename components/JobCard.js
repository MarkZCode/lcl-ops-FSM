"use client";

import { useState } from "react";
import Link from "next/link";
import { FiMapPin, FiUser, FiClock, FiClipboard } from "react-icons/fi";
import { useStore } from "@/lib/store";
import { fmtDateTime, gbp, jobTags } from "@/lib/format";
import { jobEngineerIds, getUpcomingScheduledVisit } from "@/lib/visits";
import StatusBadge from "./StatusBadge";
import { jobStage } from "@/lib/stages";

// Left-border accent colour per job status
const STATUS_ACCENT = {
  quote:       "border-l-navy-300",
  scheduled:   "border-l-blue-400",
  in_progress: "border-l-amber-400",
  completed:   "border-l-brand-500",
  invoiced:    "border-l-purple-400",
  paid:        "border-l-emerald-500",
  cancelled:   "border-l-rose-400",
};

import { nextAction } from "@/lib/nextAction";
import { enquiryWaitMs, waitLabel } from "@/lib/quoteChecks";

export default function JobCard({ job, onJobCard, compact = false, owner, unseen = false, highlighted = false, selecting = false, selected = false, onToggle }) {
  const { clientById, engineerById, updateJob } = useStore();
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const client = clientById(job.clientId);
  const property = client?.properties?.find((p) => p.id === job.propertyId);
  const engineers = jobEngineerIds(job).map(engineerById);
  const accent = STATUS_ACCENT[job.status] || "border-l-navy-200";
  const tags = jobTags(job);

  // Every card says what the job needs next, so the board reads as a list
  // of things to do rather than a list of things that exist.
  const next = nextAction(job, {
    engineerName: (id) => engineerById(id)?.name || "the engineer",
    clientEmail: client?.email || "",
    clientPhone: client?.phone || "",
    client,
    engineerById: (id) => engineerById(id),
  });

  const waitMs = enquiryWaitMs(job);
  const upcomingVisit = getUpcomingScheduledVisit(job);
  const displayDate = upcomingVisit?.scheduledAt || job.scheduledAt;

  // Same job.notes field the job detail page already reads/writes (see
  // JobModal.js's notes textarea) — this is just a second, faster place to
  // edit it, not a separate note store. Draft state only exists while
  // actively editing, so there's nothing to keep in sync the rest of the time.
  const startEditingNote = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setNoteDraft(job.notes || "");
    setEditingNote(true);
  };
  const saveNote = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmed = noteDraft.trim();
    if (trimmed !== (job.notes || "")) updateJob(job.id, { notes: trimmed });
    setEditingNote(false);
  };
  const cancelEditingNote = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setEditingNote(false);
  };

  return (
    <Link
      href={`/jobs/${job.id}`}
      id={`job-row-${job.id}`}
      onClick={(e) => {
        if (selecting) { e.preventDefault(); onToggle?.(job.id); return; }
        try {
          sessionStorage.setItem("lcl-last-clicked-job", job.id);
          const mainScroll = document.getElementById("app-main-scroll");
          const y = (mainScroll && mainScroll.scrollTop) || window.scrollY || document.documentElement.scrollTop || 0;
          if (y > 0) sessionStorage.setItem("lcl-jobs-scroll-y", String(y));
        } catch {}
      }}
      className={`card job-card block min-w-0 border-l-4 transition hover:shadow-md hover:-translate-y-px ${compact ? "p-3" : "p-4"} ${accent} ${selected ? "ring-2 ring-brand-400" : highlighted ? "ring-2 ring-navy-300" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-400">
            {selecting && <input type="checkbox" readOnly checked={selected} aria-label={`Select ${job.id}`} />}
            {unseen && <span className="h-2 w-2 rounded-full bg-blue-500" title="Changed since you last opened it" />}
            {job.id}
          </p>
          <p className="mt-0.5 truncate text-sm font-bold text-navy-900">{client?.name || "Unknown client"}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 justify-end">
          {onJobCard && (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onJobCard(job); }}
              className="grid h-7 w-7 place-items-center rounded-lg border border-navy-200 text-navy-400 hover:border-brand-300 hover:text-brand-600"
              aria-label="Job card"
              title="Job card"
            >
              <FiClipboard className="h-3.5 w-3.5" />
            </button>
          )}
          {waitMs != null && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${waitMs > 3600_000 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}
              title="New enquiry — time waiting for a first reply"
            >
              Waiting {waitLabel(waitMs)}
            </span>
          )}
          <StatusBadge status={jobStage(job)} size="sm" />
          {upcomingVisit && ["paid", "invoiced", "completed"].includes(job.status) && (
            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
              Visit Scheduled
            </span>
          )}
        </div>
      </div>

      {/* Service tags */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {tags.map((t) => (
          <span key={t.key} className="rounded-lg bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
            {t.label}
          </span>
        ))}
      </div>

      {/* Details */}
      <div className={`mt-3 space-y-1.5 text-xs text-navy-500 ${compact ? "hidden" : ""}`}>
        {property && (
          <p className="flex items-center gap-2 min-w-0">
            <FiMapPin className="shrink-0 text-brand-400" />
            {/* An address that is only the postcode would read "SE10 9QF, SE10 9QF". */}
            <span className="truncate min-w-0">{[property.label, property.postcode].filter((v, i, a) => v && a.findIndex((x) => String(x || "").replace(/\s/g, "").toUpperCase() === String(v).replace(/\s/g, "").toUpperCase()) === i).join(", ")}</span>
          </p>
        )}
        <p className="flex items-center gap-2">
          <FiClock className="shrink-0 text-navy-400" />
          <span>
            {fmtDateTime(displayDate)}
            {upcomingVisit && (
              <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                (Upcoming Visit)
              </span>
            )}
          </span>
        </p>
        <p className="flex items-start gap-2">
          <FiUser className="mt-0.5 shrink-0 text-navy-400" />
          <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            {engineers.map((e) => (
              <span key={e.id} className="inline-flex min-w-0 items-center gap-1.5">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
                <span className="truncate">{e.name}</span>
              </span>
            ))}
          </span>
        </p>
      </div>

      {/* Footer */}
      <div className="mt-3 flex items-center justify-between border-t border-navy-100 pt-3">
        <span className="min-w-0 truncate text-xs text-navy-400">
          {compact && property?.postcode ? `${property.postcode} · ` : ""}{tags.length} service{tags.length !== 1 ? "s" : ""}{owner ? ` · ${owner}` : ""}
        </span>
        <span className="text-base font-black text-navy-900">{gbp(job.price)}</span>
      </div>

      {next && (
        // The reason sits under the step, on the card — a bare "Chase the
        // quote" with no "because…" reads as made up.
        <div
          className={`mt-2 rounded-md px-2 py-1.5 text-[11px] ${
            next.severity === "urgent" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"
          } dark:bg-white/5`}
          title={next.detail || ""}
        >
          <p className="flex items-center gap-1.5 truncate font-semibold">
            <span className="shrink-0">Next:</span>
            <span className="truncate">{next.title}</span>
          </p>
          {next.detail && !compact && <p className="mt-0.5 line-clamp-2 opacity-80">{next.detail}</p>}
        </div>
      )}
      {/* Note — reads/writes job.notes directly, so it's the exact same note
          the job detail page shows, editable here without opening the job. */}
      <div className={`mt-2 border-t border-navy-100 pt-2 dark:border-white/10 ${compact ? "hidden" : job.notes ? "" : "hidden sm:block"}`}>
        {editingNote ? (
          <div onClick={(e) => { e.preventDefault(); e.stopPropagation(); }} className="space-y-1.5">
            <textarea
              autoFocus
              rows={2}
              className="input w-full resize-none text-xs"
              value={noteDraft}
              placeholder="Add a note for this quote…"
              onChange={(e) => setNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") cancelEditingNote(e);
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveNote(e);
              }}
            />
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={cancelEditingNote}
                className="rounded-md px-2 py-1 text-[11px] font-medium text-navy-400 hover:text-navy-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveNote}
                className="rounded-md bg-brand-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-600"
              >
                Save note
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={startEditingNote}
            title={job.notes || "Click to add a note"}
            className={`${job.notes ? "flex" : "hidden sm:flex"} w-full items-start gap-1.5 rounded-md px-1 py-1 text-left hover:bg-navy-50 dark:hover:bg-white/5`}
          >
            <span className="mt-0.5 shrink-0 text-[10px] font-bold uppercase tracking-wide text-navy-400">Note:</span>
            <span className={`min-w-0 flex-1 truncate text-xs ${job.notes ? "text-navy-600 dark:text-slate-300" : "italic text-navy-400"}`}>
              {job.notes || "No note added — click to add"}
            </span>
          </button>
        )}
      </div>
    </Link>
  );
}
