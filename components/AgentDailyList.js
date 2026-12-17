"use client";

// Today's letting-agent emails — the office sends these BY HAND, one at a
// time, capped at 30 a day so the mailbox never looks like a bulk sender.
//
// The list is built from the "Letting agents" prospects: one row per email
// address (an agency with ten properties is still one email), never anyone
// already contacted, replied, booked or marked do-not-contact. Real agency
// addresses come first; Gmail/Hotmail-type addresses are mostly landlords who
// were tagged as agents, so they are left out unless asked for.
//
// Each send stamps `agentOutreachAt` on every prospect sharing that address,
// which is what the daily count reads — so two people working the list on
// two computers share the same 30.
import { useMemo, useState } from "react";
import { FiMail, FiCheckCircle } from "react-icons/fi";
import QuickEmailModal from "./QuickEmailModal";
import { greetingName } from "@/lib/prospects";
import { AGENT_SUBJECT, AGENT_BODY } from "@/lib/agentOutreach";

export const AGENT_DAILY_CAP = 30;
const FREE_MAIL = /@(gmail|googlemail|hotmail|yahoo|outlook|icloud|live|aol|btinternet|msn|me|sky|talktalk|virginmedia|ntlworld|protonmail)\./i;
const AGENCY = /lettings?|estate|agen|realty|residential|sales|homes|propert|manag/i;
const DONE_STAGES = new Set(["dnc", "won", "booked", "lost"]);
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || "").trim());
const today = () => new Date().toISOString().slice(0, 10);

export default function AgentDailyList({ prospects, onLog, updateProspect, company }) {
  const [includePersonal, setIncludePersonal] = useState(false);
  const [open, setOpen] = useState(null); // { key, rows }

  const { queue, sentToday, sentList, personalLeft } = useMemo(() => {
    const byEmail = new Map();
    for (const p of prospects || []) {
      if (!p.isAgent || !isEmail(p.contactEmail)) continue;
      const k = p.contactEmail.trim().toLowerCase();
      if (!byEmail.has(k)) byEmail.set(k, []);
      byEmail.get(k).push(p);
    }
    const t = today();
    const sent = [];
    const ready = [];
    let personal = 0;
    for (const [k, rows] of byEmail) {
      if (rows.some((p) => String(p.agentOutreachAt || "").slice(0, 10) === t)) { sent.push({ key: k, rows }); continue; }
      if (rows.some((p) => p.lastContactedAt || p.lastRepliedAt || p.agentOutreachAt || DONE_STAGES.has(p.stage))) continue;
      const name = rows[0].nameOnCert || rows[0].ownerName || "";
      const free = FREE_MAIL.test(k);
      if (free) personal++;
      if (free && !includePersonal) continue;
      ready.push({ key: k, rows, name, rank: free ? 2 : AGENCY.test(`${k} ${name}`) ? 0 : 1 });
    }
    ready.sort((a, b) => a.rank - b.rank || b.rows.length - a.rows.length);
    return { queue: ready, sentToday: sent.length, sentList: sent, personalLeft: personal };
  }, [prospects, includePersonal]);

  const left = Math.max(0, AGENT_DAILY_CAP - sentToday);
  const todays = queue.slice(0, left);
  const current = open?.rows?.[0];

  const bodyFor = (p) =>
    AGENT_BODY.replace(/\{\{name\}\}/g, greetingName(p)).replace(/\{\{company\}\}/g, company || "Landlord Compliance London")
      // The modal adds the signature itself — drop the template's own sign-off.
      .replace(/\n\nKind regards,[\s\S]*$/, "");

  return (
    <div className="mb-4 rounded-xl border border-navy-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-navy-900 dark:text-slate-100">Today&apos;s agent emails</div>
          <div className="text-xs text-navy-500 dark:text-slate-400">
            Sent by hand, one at a time. {sentToday} of {AGENT_DAILY_CAP} sent today · {queue.length} agencies still to contact.
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-navy-600 dark:text-slate-300" title="Gmail/Hotmail-type addresses tagged as agents are mostly landlords">
          <input type="checkbox" checked={includePersonal} onChange={(e) => setIncludePersonal(e.target.checked)} />
          Include personal addresses ({personalLeft})
        </label>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-navy-100 dark:bg-white/10">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (sentToday / AGENT_DAILY_CAP) * 100)}%` }} />
      </div>

      {left === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
          <FiCheckCircle /> Today&apos;s {AGENT_DAILY_CAP} are done. The next batch appears tomorrow — keeping it at {AGENT_DAILY_CAP} a day keeps the mailbox out of spam.
        </p>
      ) : todays.length === 0 ? (
        <p className="mt-3 text-sm text-navy-500">No agencies left to contact.</p>
      ) : (
        <ul className="mt-3 divide-y divide-navy-100 dark:divide-white/5">
          {todays.map((r) => (
            <li key={r.key} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-navy-900 dark:text-slate-100">{r.name || r.key}</div>
                <div className="truncate text-xs text-navy-500 dark:text-slate-400">
                  {r.key} · {r.rows.length} propert{r.rows.length === 1 ? "y" : "ies"}{r.rank === 2 ? " · personal address" : ""}
                </div>
              </div>
              <button className="btn-primary shrink-0 text-xs" onClick={() => setOpen(r)}>
                <FiMail className="h-3.5 w-3.5" /> Write email
              </button>
            </li>
          ))}
        </ul>
      )}

      {sentList.length > 0 && (
        <details className="mt-3 text-xs text-navy-500">
          <summary className="cursor-pointer">Sent today ({sentList.length})</summary>
          <ul className="mt-1 space-y-0.5">{sentList.map((s) => <li key={s.key}>{s.key}</li>)}</ul>
        </details>
      )}

      <QuickEmailModal
        open={!!open}
        onClose={() => setOpen(null)}
        contact={current ? { id: current.id, email: open.key, name: greetingName(current) } : null}
        defaultSubject={AGENT_SUBJECT}
        defaultBody={current ? bodyFor(current) : ""}
        campaignLabel="Agent outreach (manual)"
        onSent={() => {
          const at = new Date().toISOString();
          for (const p of open.rows) {
            updateProspect(p.id, { agentOutreachAt: at });
            onLog?.(p.id, { channel: "email", note: "Agent outreach email (manual)" }, p.stage === "new" ? "contacted" : undefined);
          }
        }}
      />
    </div>
  );
}
