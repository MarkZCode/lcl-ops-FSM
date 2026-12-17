"use client";

// Remedial quote — its own form and its own PDF layout (lib/generateQuote.js,
// the Harvist Road design), kept separate from the standard quote so neither
// gets crowded. Each item is a heading with a price and the works included as
// bullet points; a works line starting with "!" prints in green (the
// certificate issued on completion). Saved on the job as `remedialQuote`, so
// reopening it shows what was last sent.
import { useEffect, useState } from "react";
import { FiDownload, FiPlus, FiTrash2, FiSave } from "react-icons/fi";
import Modal from "./Modal";
import { gbp } from "@/lib/format";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { REMEDIAL_TEMPLATES } from "@/lib/generateQuote";

const todayISO = () => new Date().toISOString().slice(0, 10);
const blankItem = () => ({ desc: "", price: "", works: "" });

export default function RemedialQuoteModal({ open, onClose, job, prefill }) {
  const { updateJob } = useStore();
  const [ref, setRef] = useState("");
  const [dateISO, setDateISO] = useState(todayISO());
  const [clientName, setClientName] = useState("");
  const [clientAddr, setClientAddr] = useState("");
  const [jobAddr, setJobAddr] = useState("");
  const [items, setItems] = useState([blankItem()]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const saved = job?.remedialQuote;
    setRef(saved?.ref || `Q-${String(job?.id || "").replace(/^JOB-/, "")}R`);
    setDateISO(todayISO());
    setClientName(saved?.clientName ?? prefill?.clientName ?? "");
    setClientAddr(saved?.clientAddr ?? prefill?.clientAddr ?? "");
    setJobAddr(saved?.jobAddr ?? [prefill?.propAddr1, prefill?.propAddr2].filter(Boolean).join(", "));
    setItems(saved?.items?.length ? saved.items.map((i) => ({ desc: i.desc || "", price: i.price ?? "", works: (i.bullets || []).join("\n") })) : [blankItem()]);
    setNotes(saved?.notes ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setItem = (i, k, v) => setItems((prev) => prev.map((it, n) => (n === i ? { ...it, [k]: v } : it)));
  const applyTemplate = (key) => {
    const t = REMEDIAL_TEMPLATES[key];
    const filled = items.filter((it) => it.desc.trim() || it.works.trim() || it.price);
    setItems([...filled, { desc: t.desc, price: "", works: t.bullets.join("\n") }]);
    if (!notes.trim()) setNotes(t.notes.join("\n"));
  };
  const total = items.reduce((s, it) => s + (parseFloat(it.price) || 0), 0);

  const payload = () => ({
    ref, clientName, clientAddr, jobAddr, notes,
    items: items
      .filter((it) => it.desc.trim() || it.price)
      .map((it) => ({ desc: it.desc.trim(), price: parseFloat(it.price) || 0, bullets: it.works.split(/\n+/).map((w) => w.trim()).filter(Boolean) })),
  });

  const save = (silent) => {
    if (!job?.id) return;
    updateJob(job.id, { remedialQuote: { ...payload(), savedAt: new Date().toISOString() } });
    if (!silent) toast.success("Remedial quote saved on the job");
  };

  const download = async () => {
    const p = payload();
    if (!p.items.length) { toast.error("Add at least one item"); return; }
    setBusy(true);
    try {
      const { generateQuotePDF } = await import("@/lib/generateQuote");
      generateQuotePDF({
        invNo: p.ref, dateISO, clientName: p.clientName, clientAddr: p.clientAddr,
        propAddr1: p.jobAddr, notes: p.notes,
        lines: p.items.map((i) => ({ desc: i.desc, price: i.price, qty: 1, bullets: i.bullets })),
      });
      save(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} wide title="Remedial quote"
      footer={<>
        <button className="btn-outline" onClick={onClose}>Close</button>
        <button className="btn-secondary" onClick={() => save(false)}><FiSave /> Save</button>
        <button className="btn-primary" onClick={download} disabled={busy}><FiDownload /> Download PDF ({gbp(total)})</button>
      </>}>
      <div className="space-y-4">
        <div>
          <label className="label">Start from</label>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(REMEDIAL_TEMPLATES).map(([k, t]) => (
              <button key={k} onClick={() => applyTemplate(k)}
                className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white">
                + {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div><label className="label">Quotation #</label><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></div>
          <div><label className="label">Date</label><input type="date" className="input" value={dateISO} onChange={(e) => setDateISO(e.target.value)} /></div>
          <div><label className="label">Quotation for</label><input className="input" value={clientName} onChange={(e) => setClientName(e.target.value)} /></div>
          <div><label className="label">Their address (optional)</label><input className="input" value={clientAddr} onChange={(e) => setClientAddr(e.target.value)} /></div>
        </div>
        <div><label className="label">Job address</label><input className="input" value={jobAddr} onChange={(e) => setJobAddr(e.target.value)} /></div>

        <div className="space-y-3">
          {items.map((it, i) => (
            <div key={i} className="rounded-xl border border-navy-200 p-3 dark:border-white/10">
              <div className="grid grid-cols-[1fr,110px,36px] gap-2">
                <input className="input font-semibold" placeholder="e.g. Heating System Repair, Boiler Service & Gas Safety Certificate" value={it.desc} onChange={(e) => setItem(i, "desc", e.target.value)} />
                <input type="number" step="0.01" min="0" className="input" placeholder="£ price" value={it.price} onChange={(e) => setItem(i, "price", e.target.value)} />
                <button onClick={() => setItems((prev) => (prev.length > 1 ? prev.filter((_, n) => n !== i) : [blankItem()]))}
                  className="grid place-items-center rounded-lg border border-navy-200 text-rose-500 hover:bg-rose-50" aria-label="Remove item"><FiTrash2 /></button>
              </div>
              <textarea className="input mt-2 min-h-[110px] text-sm" value={it.works} onChange={(e) => setItem(i, "works", e.target.value)}
                placeholder={"Works included — one per line.\nStart a line with ! to print it in green, e.g. !Issue new Gas Safety Certificate (CP12) on completion"} />
            </div>
          ))}
          <button onClick={() => setItems((prev) => [...prev, blankItem()])}
            className="w-full rounded-lg border border-dashed border-brand-300 bg-brand-50/50 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">
            <FiPlus className="-mt-0.5 mr-1 inline" /> Add another item
          </button>
        </div>

        <div>
          <label className="label">Notes (one per line)</label>
          <textarea className="input min-h-[90px] text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <p className="mt-1 text-xs text-navy-500">&ldquo;This quotation is valid for 30 days&rdquo; is added automatically if you don&apos;t include it.</p>
        </div>
      </div>
    </Modal>
  );
}
