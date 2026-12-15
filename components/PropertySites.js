"use client";

import { useRef, useState } from "react";
import { FiUploadCloud, FiTrash2, FiFile, FiCheckCircle, FiAlertCircle, FiMapPin, FiExternalLink } from "react-icons/fi";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { fmtDateTime } from "@/lib/format";
import { certLabel } from "@/lib/jobCard";
import { jobSites, siteProgress } from "@/lib/sites";
import { uploadFile, removeFile, fileSrc } from "@/lib/uploads";

const MAX_BYTES = 9 * 1024 * 1024;

// The checklist for a job that covers several properties: for each one, what
// is being done, who is doing it, when, and whether its certificate is in.
// Nothing about a property can be "loose" — a missing certificate is shown
// against the address it belongs to.
export default function PropertySites({ job, client }) {
  const { updateJob, engineerById } = useStore();
  const [busyKey, setBusyKey] = useState("");
  const inputRef = useRef(null);
  const targetRef = useRef(null);

  const sites = jobSites(job, client).filter((s) => !s.cancelled);
  if (sites.length < 2) return null;
  const prog = siteProgress(job, client);

  const upload = async (site, fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    setBusyKey(site.key);
    let next = [...(job.attachments || [])];
    let expiry = null;
    for (const file of incoming) {
      if (file.size > MAX_BYTES) { toast.error(`"${file.name}" is too large (max 9 MB).`); continue; }
      try {
        const up = await uploadFile(file, `jobs/${job.id}`);
        let check = null;
        if (file.type === "application/pdf") {
          try {
            const { inspectCertificate, extractCertExpiry } = await import("@/lib/certParser");
            check = await inspectCertificate(file, { postcode: site.postcode, codes: site.live.map((l) => l.code) });
            if (check.postcode === "missing") toast.error(`"${file.name}" doesn't mention ${site.postcode} — is it the right property's certificate?`);
            else if (check.service === "missing") toast.error(`"${file.name}" doesn't look like the certificate type for this property — check it.`);
            if (!expiry) expiry = await extractCertExpiry(file);
          } catch {}
        }
        next = [
          {
            id: "att-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            ...up,
            addedAt: new Date().toISOString(),
            siteKey: site.key,
            siteLabel: site.label,
            ...(check && (check.postcode || check.service) ? { check } : {}),
            ...(expiry ? { expiry } : {}),
          },
          ...next,
        ];
      } catch {
        toast.error(`Couldn't upload "${file.name}" — try again.`);
      }
    }
    const patch = { attachments: next };
    if (expiry && !job.certExpiry) patch.certExpiry = expiry;
    updateJob(job.id, patch);
    setBusyKey("");
  };

  const remove = (att) => {
    if (att.path) removeFile(att.path);
    updateJob(job.id, { attachments: (job.attachments || []).filter((a) => a.id !== att.id) });
  };

  const pick = (site) => {
    targetRef.current = site;
    inputRef.current?.click();
  };

  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-label flex items-center gap-2 text-sm">
          <FiMapPin /> Properties · {sites.length}
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className={`pill ${prog.done === prog.total ? "pill-green" : "pill-neutral"}`}>Work done {prog.done}/{prog.total}</span>
          <span className={`pill ${prog.certs === prog.total ? "pill-green" : "pill-amber"}`}>Certificates {prog.certs}/{prog.total}</span>
        </div>
      </div>

      <ul className="divide-y divide-navy-100">
        {sites.map((s) => {
          const engineers = s.engineerIds.map((id) => engineerById(id)?.name).filter(Boolean);
          return (
            <li key={s.key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold text-navy-800">
                  {s.done ? <FiCheckCircle className="shrink-0 text-brand-600" /> : <FiAlertCircle className="shrink-0 text-amber-500" />}
                  <span className="break-words">{s.label}</span>
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-xs text-navy-500">
                  {s.live.map((l) => (
                    <span key={l.id} className="rounded-full bg-navy-100 px-2 py-0.5 font-medium text-navy-600">
                      {l.code === "CUSTOM" ? l.name : certLabel(l.code)}
                    </span>
                  ))}
                  <span>{engineers.length ? engineers.join(", ") : "No engineer yet"}</span>
                  <span>·</span>
                  <span>{s.scheduledAt ? fmtDateTime(s.scheduledAt) : "Not booked"}</span>
                  <span>·</span>
                  <span className={s.done ? "font-semibold text-brand-600" : ""}>{s.done ? "Done" : "To do"}</span>
                </p>
              </div>

              <div className="pl-6 sm:max-w-[16rem] sm:shrink-0 sm:pl-0 sm:text-right">
                {s.certs.length ? (
                  <ul className="space-y-1">
                    {s.certs.map((a) => (
                      <li key={a.id} className="flex items-center gap-1.5 text-xs sm:justify-end">
                        <FiFile className="shrink-0 text-brand-600" />
                        <a href={fileSrc(a)} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate font-medium text-navy-700 hover:text-brand-600" title={a.name}>
                          {a.name}
                        </a>
                        <FiExternalLink className="h-3 w-3 shrink-0 text-navy-300" />
                        <button type="button" onClick={() => remove(a)} className="shrink-0 text-navy-300 hover:text-rose-500" title="Remove this certificate">
                          <FiTrash2 className="h-3.5 w-3.5" />
                        </button>
                        {(a.check?.postcode === "missing" || a.check?.service === "missing") && (
                          <span className="shrink-0 font-semibold text-rose-600">check</span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <button
                    type="button"
                    onClick={() => pick(s)}
                    disabled={busyKey === s.key}
                    className="btn-outline py-1.5 text-xs"
                  >
                    <FiUploadCloud /> {busyKey === s.key ? "Uploading…" : "Upload certificate"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {prog.missingCerts.length > 0 && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {prog.missingCerts.length} certificate{prog.missingCerts.length === 1 ? "" : "s"} still to come in:{" "}
          {prog.missingCerts.map((s) => s.label.split(",")[0]).join(" · ")}
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const site = targetRef.current;
          const files = e.target.files;
          if (site) upload(site, files);
          e.target.value = "";
        }}
      />
    </section>
  );
}
