// Quotation PDF — the clean white layout first used for the Harvist Road
// remedial quotes (Q-6026 / Q-6027), now used for EVERY quote: logo + name
// top-left, "QUOTATION" + company block + ref/date/valid-until top-right,
// navy "Description of works" bar, each line as a bold title with its amount
// and optional bullet points of the works, navy TOTAL box, bullet notes and
// a thin green bar along the bottom.
//
// A line can carry `bullets: string[]` (what the works include). A bullet
// starting with "!" — or the last bullet when `highlightLast` is set — is
// shown in green bold: used for "Issue new Gas Safety Certificate (CP12)".
import { jsPDF } from "jspdf";
import { LOGO_B64 } from "./logoBase64";
import { invoiceConfig } from "./invoiceConfig";

const NAVY = [22, 33, 59];
const GREEN = [34, 139, 34];
const TEXT = [70, 70, 70];
const MUTED = [110, 110, 110];
const RULE = [215, 219, 226];
const WHITE = [255, 255, 255];

function d(raw) {
  const x = raw ? new Date(raw + "T00:00:00") : new Date();
  return Number.isNaN(+x) ? new Date() : x;
}
const fmt = (x) => x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const money = (n) => `${n < 0 ? "-" : ""}£${Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function generateQuotePDF(data, opts = {}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const PW = 595.28, PH = 841.89, L = 40, R = PW - 40;
  const fill = (c) => doc.setFillColor(...c);
  const ink = (c) => doc.setTextColor(...c);
  const draw = (c) => doc.setDrawColor(...c);
  const font = (w, s) => { doc.setFont("helvetica", w); doc.setFontSize(s); };

  const ref = data.invNo || "—";
  const issued = d(data.dateISO);
  const valid = new Date(issued); valid.setDate(valid.getDate() + 30);
  const company = invoiceConfig.company || "Landlord Compliance London";
  const website = (invoiceConfig.website || "landlordcompliancelondon.uk").replace(/^https?:\/\//, "");
  const addrLines = String(invoiceConfig.address || "").split(",").map((s) => s.trim()).filter(Boolean);

  // ── Header: logo + name (left) ───────────────────────────────────────
  try {
    doc.addImage(invoiceConfig.logo || "data:image/png;base64," + LOGO_B64,
      /^data:image\/jpeg/.test(invoiceConfig.logo || "") ? "JPEG" : "PNG", L, 46, 90, 90);
  } catch {}
  ink(NAVY); font("bold", 16);
  const nameLines = doc.splitTextToSize(company.toUpperCase(), 210);
  doc.text(nameLines, L + 104, 84);
  ink(MUTED); font("normal", 8.5);
  doc.text("Property Compliance Specialists", L + 104, 84 + nameLines.length * 17 - 4);

  // ── Header: title + company block + meta (right) ─────────────────────
  ink(NAVY); font("bold", 26);
  doc.text("QUOTATION", R, 72, { align: "right" });
  draw(RULE); doc.setLineWidth(0.6); doc.line(R - 190, 82, R, 82);
  let ry = 98;
  ink(NAVY); font("bold", 9); doc.text(company, R, ry, { align: "right" });
  ink(MUTED); font("normal", 8.5);
  for (const a of [...addrLines, website]) { ry += 13; doc.text(a, R, ry, { align: "right" }); }
  ry += 22;
  for (const [k, v] of [["Quotation #", ref], ["Date", fmt(issued)], ["Valid Until", fmt(valid)]]) {
    ink(MUTED); font("normal", 8.5); doc.text(k, R - 80, ry, { align: "right" });
    ink(NAVY); font("bold", 8.5); doc.text(String(v), R, ry, { align: "right" });
    ry += 13;
  }

  // ── Quotation for / job address ─────────────────────────────────────
  let y = Math.max(ry - 26, 196);
  ink(NAVY); font("bold", 9); doc.text("QUOTATION FOR", L, y);
  ink(TEXT); font("normal", 9);
  const forLines = [data.clientName, ...String(data.clientAddr || "").split(/,|\n/)].map((s) => (s || "").trim()).filter(Boolean);
  for (const t of forLines) { y += 14; doc.text(t, L, y); }
  const job = [data.propAddr1, data.propAddr2].map((s) => (s || "").trim()).filter(Boolean).join(", ");
  if (job) {
    y += 24; ink(NAVY); font("bold", 9); doc.text("JOB ADDRESS", L, y);
    y += 14; ink(TEXT); font("normal", 9); doc.text(doc.splitTextToSize(job, R - L), L, y);
  }

  // ── Works table ─────────────────────────────────────────────────────
  y += 22;
  const header = () => {
    fill(NAVY); doc.rect(L, y, R - L, 24, "F");
    ink(WHITE); font("bold", 7.5);
    doc.text("DESCRIPTION OF WORKS", L + 12, y + 15);
    doc.text("AMOUNT (GBP)", R - 12, y + 15, { align: "right" });
    y += 24;
  };
  const room = (h) => { if (y + h > PH - 70) { doc.addPage(); y = 50; header(); } };
  header();

  let total = 0;
  const lines = (data.lines || []).filter((l) => (l.desc || "").trim() || parseFloat(l.price));
  lines.forEach((l, i) => {
    const qty = parseFloat(l.qty) || 1;
    const amt = l.discounted ? 0 : (parseFloat(l.price) || 0) * qty;
    total += amt;
    // Parking / congestion are only charged if actually incurred — said up
    // front on a quote, same as the old layout did.
    const extra = amt > 0 && (l.code === "PARKING" || /parking/i.test(l.desc || "")) ? " (only where paid parking is needed)"
      : amt > 0 && (l.code === "CONGESTION" || /congestion/i.test(l.desc || "")) ? " (only if the visit falls in the zone)" : "";
    const title = `${(l.desc || "").trim()}${extra}${qty > 1 ? `  × ${qty}` : ""}`;
    const tl = doc.splitTextToSize(title, R - L - 130);
    room(tl.length * 13 + 16);
    y += 18;
    ink(NAVY); font("bold", 10); doc.text(tl, L + 12, y);
    doc.text(l.discounted ? "Discounted" : money(amt), R - 12, y, { align: "right" });
    y += (tl.length - 1) * 13;
    const bullets = (Array.isArray(l.bullets) ? l.bullets : []).map((b) => String(b || "").trim()).filter(Boolean);
    bullets.forEach((b, bi) => {
      const hi = b.startsWith("!") || (l.highlightLast && bi === bullets.length - 1);
      const text = b.replace(/^!\s*/, "");
      const bl = doc.splitTextToSize(text, R - L - 60);
      room(bl.length * 12 + 10);
      y += 17;
      fill(hi ? GREEN : NAVY); doc.circle(L + 20, y - 3, 1.6, "F");
      ink(hi ? GREEN : TEXT); font(hi ? "bold" : "normal", 9);
      doc.text(bl, L + 30, y);
      y += (bl.length - 1) * 12;
    });
    y += i === lines.length - 1 ? 14 : 8;
  });
  draw(RULE); doc.setLineWidth(0.8); doc.line(L, y, R, y);

  // ── Total ──────────────────────────────────────────────────────────
  room(60);
  y += 18;
  fill(NAVY); doc.rect(R - 200, y, 200, 32, "F");
  ink(WHITE); font("bold", 12);
  doc.text("TOTAL", R - 186, y + 21);
  doc.text(money(total), R - 12, y + 21, { align: "right" });
  y += 32;

  // ── Notes ──────────────────────────────────────────────────────────
  const notes = [
    ...String(data.notes || "").split(/\n+/).map((s) => s.replace(/^[•\-*]\s*/, "").trim()).filter(Boolean),
    ...(Number(data.noAccessFee) > 0 ? [`If nobody is available to give access at the booked time, a £${Number(data.noAccessFee)} no-access fee applies.`] : []),
  ];
  if (!notes.some((n) => /valid for/i.test(n))) notes.push("This quotation is valid for 30 days from the date above. To accept, simply reply to confirm and we'll book you in.");
  room(30 + notes.length * 14);
  y += 36;
  ink(NAVY); font("bold", 9); doc.text("NOTES", L, y);
  ink(TEXT); font("normal", 8.5);
  for (const n of notes) {
    const nl = doc.splitTextToSize(`• ${n}`, R - L);
    room(nl.length * 12 + 4);
    y += 14; doc.text(nl, L, y); y += (nl.length - 1) * 12;
  }

  // ── Footer on every page ───────────────────────────────────────────
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    ink(MUTED); font("normal", 8);
    doc.text(`${company}  •  ${website}  •  Thank you for your business`, PW / 2, PH - 28, { align: "center" });
    fill(GREEN); doc.rect(0, PH - 8, PW, 8, "F");
  }

  const safe = String(data.clientName || "Client").replace(/[^a-zA-Z0-9]/g, "_");
  const filename = `Quotation_${String(ref).replace(/[^a-zA-Z0-9-]/g, "_")}_${safe}.pdf`;
  if (opts.output === "base64") {
    const uri = doc.output("datauristring");
    return { filename, base64: uri.substring(uri.indexOf(",") + 1) };
  }
  doc.save(filename);
}

// Starting points for a remedial quote. The office edits the wording and
// price; these just save retyping the usual structure.
export const REMEDIAL_TEMPLATES = {
  gas: {
    label: "Gas remedial",
    desc: "Gas Remedial Works & Gas Safety Certificate",
    bullets: [
      "Carry out the remedial works listed on the Gas Safety Record",
      "Supply and fit all parts required",
      "Fully test the appliance and system on completion",
      "!Issue new Gas Safety Certificate (CP12) on completion",
    ],
    notes: [
      "Price covers all parts, labour and certification listed above.",
      "A new Gas Safety Certificate (CP12) will be issued once works are completed and tested.",
      "Works carried out by a Gas Safe registered engineer.",
    ],
  },
  electrical: {
    label: "Electrical remedial",
    desc: "Electrical Remedial Works & Electrical Certification",
    bullets: [
      "Carry out the remedial works (C1/C2/FI) listed on the EICR",
      "All labour and materials included",
      "Test and certify the installation on completion",
      "!Issue satisfactory Electrical Certificate (EICR), valid for 5 years",
    ],
    notes: [
      "Price covers all parts, labour and certification listed above.",
      "A satisfactory Electrical Certificate (EICR), valid for 5 years, will be issued on completion.",
      "Works carried out by a qualified, registered electrician.",
    ],
  },
  fire: {
    label: "Fire safety remedial",
    desc: "Fire Safety Remedial Works",
    bullets: [
      "Carry out the actions listed on the Fire Risk Assessment",
      "Supply and fit all parts required",
      "Test on completion",
      "!Updated documentation issued on completion",
    ],
    notes: [
      "Price covers all parts, labour and documentation listed above.",
      "Works carried out by a qualified fire safety engineer.",
    ],
  },
};
