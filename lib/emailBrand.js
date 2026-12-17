// The look of every email a client receives: the logo and company name on
// top, the message in a clean white panel, and the company's contact details
// underneath. Built with tables and inline styles because that is what
// Outlook, Gmail and Apple Mail all render the same way.
//
// The words are exactly the plain-text message — nothing is added to or
// taken from what was written; this only dresses it.
import { invoiceConfig } from "./invoiceConfig";

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://lcl-ops.vercel.app");
// Always the public address, so the logo loads from a preview deployment too.
const LOGO_URL = "https://lcl-ops.vercel.app/logo-mark.png";

const NAVY = "#14213D";
const GREEN = "#1F8A3B";
const MUTED = "#64748B";
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const button = (url, label) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px 0"><tr><td bgcolor="${GREEN}" style="border-radius:8px"><a href="${esc(url)}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">${esc(label)}</a></td></tr></table>`;

// Plain text → paragraphs. Links become links; the "accept your quote" line
// becomes a button; lines starting with a bullet keep their indent.
function bodyHtml(text) {
  const linkify = (s) => s.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, (u) => `<a href="${u}" style="color:${GREEN};text-decoration:underline">${u}</a>`);
  return String(text || "")
    .split(/\n{2,}/)
    .map((para) => {
      const accept = para.match(/^You can view and accept your quote online here:\s*(https?:\/\/\S+)\s*$/i);
      if (accept) return button(accept[1], "View and accept your quote");
      return `<p style="margin:0 0 16px 0;font-family:${FONT};font-size:15px;line-height:1.6;color:#1F2937">${linkify(esc(para)).replace(/\n/g, "<br>")}</p>`;
    })
    .join("\n");
}

// ── Signature card ─────────────────────────────────────────────────────
// Every email ends on a proper signature (name, role, contact details, the
// services we do) instead of a few plain lines. The sender's name is taken
// from the sign-off the message already has ("Kind regards,\nLisa"), so it
// works for whoever sends. No accreditation logos — only add one here for a
// scheme LCL is actually registered with.
const SIGN_OFF = /^(kind regards|warm regards|best regards|many thanks|thanks|regards|best wishes),?\s*\n([^\n]{1,40})(?:\n[\s\S]*)?$/i;
const ROLE = { lisa: "Client Services Manager" };
const SERVICES = ["Gas Safety", "Electrical Safety", "Fire Safety", "EPC", "PAT Testing"];

function splitSignature(text) {
  const paras = String(text || "").trim().split(/\n{2,}/);
  const last = paras[paras.length - 1] || "";
  const m = last.match(SIGN_OFF);
  if (!m) return { body: text, signOff: "", name: "" };
  const name = m[2].trim();
  // Not a person's name (e.g. the company on its own line) — leave as written.
  if (/landlord compliance|ltd|limited|\d|@/i.test(name)) return { body: text, signOff: "", name: "" };
  return { body: paras.slice(0, -1).join("\n\n"), signOff: m[1].replace(/^./, (c) => c.toUpperCase()) + ",", name };
}

function signatureHtml(name) {
  const c = invoiceConfig;
  const role = ROLE[name.toLowerCase()] || "Client Services";
  const site = (c.website || "landlordcompliancelondon.uk").replace(/^https?:\/\//, "");
  const row = (label, value, href) => value
    ? `<tr><td style="padding:3px 10px 3px 0;font-family:${FONT};font-size:12px;color:${MUTED};white-space:nowrap">${label}</td><td style="padding:3px 0;font-family:${FONT};font-size:13px;color:#1F2937">${href ? `<a href="${esc(href)}" style="color:#1F2937;text-decoration:none">${esc(value)}</a>` : esc(value)}</td></tr>`
    : "";
  const chips = SERVICES.map((sv) => `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border:1px solid #D6E4DA;border-radius:999px;background:#F3F9F5;font-family:${FONT};font-size:11px;font-weight:600;color:${GREEN}">${esc(sv)}</span>`).join("");
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:6px;border-top:2px solid ${GREEN}">
  <tr>
    <td style="padding:16px 0 6px 0;vertical-align:top">
      <div style="font-family:${FONT};font-size:22px;font-weight:700;color:${NAVY};line-height:1.2">${esc(name)}</div>
      <div style="font-family:${FONT};font-size:13px;font-weight:600;color:#374151;margin-top:2px">${esc(role)} &middot; ${esc(c.company)}</div>
    </td>
    <td align="right" style="padding:14px 0 6px 0;vertical-align:top;width:64px"><img src="${LOGO_URL}" width="52" height="52" alt="${esc(c.company)}" style="display:block;border:0;border-radius:10px"></td>
  </tr>
  <tr><td colspan="2" style="padding:6px 0 10px 0">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      ${row("Phone", c.phone, c.phone ? `tel:${String(c.phone).replace(/\s+/g, "")}` : "")}
      ${row("Email", c.email, c.email ? `mailto:${c.email}` : "")}
      ${row("Web", site, `https://${site}`)}
      ${row("Office", c.address)}
    </table>
  </td></tr>
  <tr><td colspan="2" style="padding:4px 0 2px 0">
    <div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:.06em;color:${NAVY};margin-bottom:6px">OUR SERVICES</div>
    ${chips}
  </td></tr>
  <tr><td colspan="2" bgcolor="${NAVY}" style="background:${NAVY};border-radius:10px;padding:12px 14px;font-family:${FONT};font-size:12px;color:#E5E7EB">
    <strong style="color:#ffffff">${esc(c.company)}</strong> &nbsp;&middot;&nbsp; Proudly serving landlords and agents across London
  </td></tr>
  <tr><td colspan="2" style="padding:10px 0 0 0;font-family:${FONT};font-size:10.5px;line-height:1.5;color:#94A3B8;font-style:italic">
    This email and any attachments are confidential and intended only for the named recipient. If you have received it in error, please let us know and delete it.
  </td></tr>
</table>`;
}

// `extraFooter` is optional small print (the unsubscribe line on outreach);
// `pixel` an optional tracking image tag.
export function brandedHtml({ text, extraFooter = "", pixel = "" }) {
  const c = invoiceConfig;
  const sig = splitSignature(text);
  const contact = [c.phone, c.email, c.website].filter(Boolean).map(esc).join(" &nbsp;·&nbsp; ");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(c.company)}</title>
</head>
<body style="margin:0;padding:0;background:#F1F4F8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F1F4F8">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
    <tr><td style="padding:0 4px 16px 4px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="padding-right:12px"><img src="${LOGO_URL}" width="44" height="44" alt="" style="display:block;border:0;border-radius:10px;background:#ffffff"></td>
        <td style="font-family:${FONT}">
          <div style="font-size:17px;font-weight:700;color:${NAVY};line-height:1.2">${esc(c.company)}</div>
          <div style="font-size:12px;color:${MUTED};line-height:1.4">Your compliance, our priority</div>
        </td>
      </tr></table>
    </td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:14px;border-top:4px solid ${GREEN};padding:30px 32px 16px 32px">
${sig.name ? `${bodyHtml(sig.body)}<p style="margin:0 0 4px 0;font-family:${FONT};font-size:15px;line-height:1.6;color:#1F2937">${esc(sig.signOff)}</p>${signatureHtml(sig.name)}` : bodyHtml(text)}
    </td></tr>
    <tr><td style="padding:18px 8px 0 8px;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED}" align="center">
      <strong style="color:${NAVY}">${esc(c.company)}</strong><br>
      ${contact}<br>
      ${esc(c.address)}
      ${extraFooter ? `<br><br>${extraFooter}` : ""}
    </td></tr>
  </table>
</td></tr>
</table>
${pixel}
</body>
</html>`;
}

export { APP_URL };
