// ── SITES (properties inside one job) ───────────────────────────────────────
//
// A client with a portfolio (eight dental practices + a handful of rentals)
// is ONE job, but every service line can sit at a different property, be done
// by a different engineer on a different day, and needs its own certificate.
//
// A line's `propertyId` points at one of the client's properties. A line with
// no propertyId belongs to the job's own property, so every existing job keeps
// working untouched and only reads as "multi-property" once two or more
// different properties appear among its lines.
import { getJobLines, isAddonCode, isLineCancelled } from "./format";
import { getVisits, lineEngineerId } from "./visits";

const MAIN = "__main__";
export const SITE_MAIN = MAIN;

export const lineSiteKey = (job, line) => line?.propertyId || job?.propertyId || MAIN;

export function propertyOf(client, id) {
  return (client?.properties || []).find((p) => p.id === id) || null;
}

// "12 High St, London, N1 1AA" — the postcode is only appended when the label
// doesn't already carry it (most labels are full addresses).
export function propertyText(p) {
  if (!p) return "";
  const label = (p.label || "").trim();
  const pc = (p.postcode || "").trim();
  if (!pc) return label;
  if (!label) return pc;
  return label.replace(/\s+/g, "").toLowerCase().includes(pc.replace(/\s+/g, "").toLowerCase())
    ? label
    : `${label}, ${pc}`;
}

const workLines = (job) => getJobLines(job).filter((l) => !isAddonCode(l.code));

// Does this job span two or more different properties?
export function isMultiSite(job) {
  return new Set(workLines(job).map((l) => lineSiteKey(job, l))).size > 1;
}

// Address to show against one line — empty when the line simply sits at the
// job's own property (nothing extra to say).
export function lineAddress(job, client, line) {
  if (!line?.propertyId || line.propertyId === job?.propertyId) return "";
  const p = propertyOf(client, line.propertyId);
  return p ? propertyText(p) : line.siteLabel || "";
}

const isCertFile = (a) =>
  a?.type === "application/pdf" || a?.contentType === "application/pdf" || /\.pdf$/i.test(a?.name || "") || a?.type?.startsWith("image/");

// The job's properties, each with its lines, engineer(s), visit state and the
// certificate(s) uploaded against it.
export function jobSites(job, client) {
  const visits = getVisits(job);
  const map = new Map();
  for (const l of workLines(job)) {
    const key = lineSiteKey(job, l);
    if (!map.has(key)) {
      const p = propertyOf(client, key === MAIN ? job?.propertyId : key);
      map.set(key, { key, propertyId: key === MAIN ? "" : key, label: p ? propertyText(p) : l.siteLabel || "Job address", postcode: p?.postcode || "", lines: [] });
    }
    map.get(key).lines.push(l);
  }
  const jobDone = ["completed", "invoiced", "paid"].includes(job?.status);
  return [...map.values()].map((s) => {
    const live = s.lines.filter((l) => !isLineCancelled(l));
    const engineerIds = [...new Set(live.map((l) => lineEngineerId(job, l)).filter((id) => id && id !== "unassigned"))];
    const siteVisits = visits.filter((v) => v.synthetic || (v.lineIds || []).some((id) => live.some((l) => l.id === id)));
    const real = siteVisits.filter((v) => v.status !== "cancelled");
    const doneVisits = real.filter((v) => v.status === "completed");
    const scheduledAt = real.map((v) => v.scheduledAt).filter(Boolean).sort()[0] || null;
    const certs = (job?.attachments || []).filter((a) => a.siteKey === s.key && isCertFile(a));
    const done = live.length === 0 || jobDone || (real.length > 0 && doneVisits.length === real.length);
    return { ...s, live, cancelled: live.length === 0, engineerIds, scheduledAt, done, certs, hasCert: certs.length > 0 };
  });
}

export function siteProgress(job, client) {
  const sites = jobSites(job, client).filter((s) => !s.cancelled);
  return {
    total: sites.length,
    done: sites.filter((s) => s.done).length,
    certs: sites.filter((s) => s.hasCert).length,
    missingCerts: sites.filter((s) => !s.hasCert),
  };
}

// Pull a UK postcode off the end of a pasted address line.
const PC = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;
export function parseAddressLine(raw) {
  const text = String(raw || "").trim().replace(/\s+/g, " ").replace(/^(?:[-•*]|\d+[.)])\s+/, "");
  if (!text) return null;
  const m = text.match(PC);
  const postcode = m ? m[1].toUpperCase().replace(/\s+/g, "").replace(/(\d[A-Z]{2})$/, " $1") : "";
  return { label: text, postcode };
}

// Short "where" tag for a line on a multi-property job — empty on ordinary
// single-property jobs so nothing changes for them.
export function lineWhere(job, client, line) {
  if (!isMultiSite(job)) return "";
  const key = lineSiteKey(job, line);
  const p = propertyOf(client, key === MAIN ? job?.propertyId : key);
  const text = (p ? propertyText(p) : line?.siteLabel || "").trim();
  return text.length > 38 ? `${text.slice(0, 36)}…` : text;
}

// The property a visit is physically at: the one its lines share, or the
// job's own property when its lines are spread across several.
export function visitPropertyId(job, lines) {
  const keys = [...new Set((lines || []).filter((l) => !isAddonCode(l.code)).map((l) => lineSiteKey(job, l)))];
  if (keys.length === 1 && keys[0] !== MAIN) return keys[0];
  return job?.propertyId;
}

// Property addresses listed in an enquiry or notes — one per line with a UK
// postcode — each tagged with the heading above it ("Dental practices",
// "Let properties"), so a portfolio request can become the client's
// properties in one click instead of being retyped.
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const sameAddress = (a, b) => norm(a) === norm(b);
export function addressesFromText(text) {
  const out = [];
  let heading = "";
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (!PC.test(line)) {
      // A short line that isn't a sentence is a heading for what follows.
      if (line.length <= 70 && !/[.,?!:;]$/.test(line) && !/^(subject|hello|hi|dear|kind regards|regards|thanks)\b/i.test(line)) {
        heading = line.replace(/\s*\(.*\)\s*$/, "").trim();
      }
      continue;
    }
    if (line.length > 120) continue;
    const a = parseAddressLine(line);
    if (a && !out.some((x) => sameAddress(x.label, a.label))) out.push({ ...a, group: heading });
  }
  return out;
}
