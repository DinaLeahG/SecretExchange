// Email designs shared by the server (which sends them) and the website (which previews them),
// so the preview is exactly what people get. No secrets here: this file is public.
(function (root) {
  "use strict";

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));

  // ---------- the three kinds of email and their default wording ----------
  // Placeholders: {name} the person getting the email, {match} who they're buying for,
  // {when} "tomorrow" / "in 3 days" / "on Sunday, December 20", {day} "Tuesday" (or the full date
  // if it's a week or more away), {occasion}, {budget}.
  const TYPES = {
    match: {
      label: "Match email",
      placeholders: ["name", "match", "occasion", "budget"],
      subject: "Your Secret Macabi match is here!",
      message: "Hi {name},\n\nThe names have been drawn. Here's who you're shopping for."
    },
    headsUp: {
      label: "Heads-up email",
      placeholders: ["name", "when", "day", "occasion", "budget"],
      subject: "The Secret Macabi drawing is {when}!",
      message: "Hi {name},\n\nGet ready! Add a few gift ideas to your wishlist so your Secret Macabi knows what you love."
    },
    party: {
      label: "Party reminder",
      placeholders: ["name", "match", "when", "day", "occasion", "budget"],
      subject: "Reminder: Did you get your gift yet for the Secret Macabi Party {day}?",
      message: "Hi {name},\n\nJust a reminder: have you gotten your gift for {match} yet?"
    }
  };
  const MAX_SUBJECT = 200;
  const MAX_MESSAGE = 3000;

  // The wording to use: what the organizer typed, else what they saved, else the default.
  // The match email's subject used to be its own setting (email_subject); it still counts.
  function defaultsFor(type, family) {
    const t = TYPES[type];
    return { subject: (type === "match" && family && family.email_subject) || t.subject, message: t.message };
  }
  function resolveTemplate(type, family, override) {
    const saved = (family && family.email_templates && family.email_templates[type]) || {};
    const typed = override || {};
    const def = defaultsFor(type, family);
    // Subjects are one line (no line breaks can sneak into the email header).
    const oneLine = (v) => String(v || "").replace(/[\r\n]+/g, " ").trim().slice(0, MAX_SUBJECT);
    const para = (v) => String(v || "").replace(/\r\n?/g, "\n").trim().slice(0, MAX_MESSAGE);
    return {
      subject: oneLine(typed.subject) || oneLine(saved.subject) || def.subject,
      message: para(typed.message) || para(saved.message) || def.message
    };
  }
  const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, key) => (vars[key] != null ? vars[key] : all));

  // ---------- dates ----------
  // Dates are plain "YYYY-MM-DD" strings. `today` comes from the organizer's browser so
  // "tomorrow" matches their calendar, not the server's time zone.
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  function describeDate(dateStr, todayStr) {
    if (!ISO_DATE.test(dateStr || "") || !ISO_DATE.test(todayStr || "")) return null;
    const toUtc = (d) => { const [y, m, day] = d.split("-").map(Number); return Date.UTC(y, m - 1, day); };
    const days = Math.round((toUtc(dateStr) - toUtc(todayStr)) / 86400000);
    if (!Number.isFinite(days) || days < 0 || days > 365) return null;
    const asText = (opts) => new Date(toUtc(dateStr)).toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, opts));
    const full = asText({ weekday: "long", month: "long", day: "numeric" });
    const day = days < 7 ? asText({ weekday: "long" }) : full;
    if (days === 0) return { phrase: "today", title: "Today", full, day };
    if (days === 1) return { phrase: "tomorrow", title: "Tomorrow", full, day };
    if (days < 7) return { phrase: `in ${days} days`, title: `In ${days} days`, full, day };
    return { phrase: `on ${full}`, title: full, full: "", day };
  }

  // ---------- design pieces ----------
  const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const SERIF = "Georgia,'Times New Roman',serif";

  // The white card with "Secret Macabi" header and a quiet footer.
  // `preview` is the hidden inbox-preview line; padding stops Gmail pulling body text into it.
  function emailShell({ preview, inner, signoff, footer }) {
    const previewPad = "&#8204;&nbsp;".repeat(120);
    return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#f4f4f1">
  <div style="display:none;font-size:1px;color:#f4f4f1;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${escapeHtml(preview)}${previewPad}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f1">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
        <tr><td align="center" style="padding:0 0 20px;font:20px/1 ${SERIF};color:#2446c7">Secret Macabi</td></tr>
        <tr><td style="background:#ffffff;border:1px solid #e4e4e0;border-radius:14px;padding:32px 32px 28px">
${inner}
        </td></tr>
        <tr><td align="center" style="padding:20px 8px 0;font:13px/1.6 ${FONT};color:#8a8e96">
          ${escapeHtml(footer)}${signoff ? `<br>${escapeHtml(signoff)}` : ""}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  }

  // The organizer's message: blank lines start a new paragraph, single line breaks stay.
  function messageHtml(text) {
    const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    return paras.map((p, i) => `<p style="margin:${i === paras.length - 1 ? "0 0 24px" : "0 0 12px"};font:15px/1.5 ${FONT};color:#17191e">${
      escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("\n");
  }

  function highlightBox(label, value, sub) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1fc;border-radius:10px">
            <tr><td align="center" style="padding:22px 16px">
              <div style="font:600 12px/1 ${FONT};letter-spacing:1.5px;text-transform:uppercase;color:#2446c7">${escapeHtml(label)}</div>
              <div style="padding-top:10px;font:28px/1.2 ${SERIF};color:#17191e">${escapeHtml(value)}</div>
              ${sub ? `<div style="padding-top:6px;font:14px/1.4 ${FONT};color:#6b6f78">${escapeHtml(sub)}</div>` : ""}
            </td></tr>
          </table>`;
  }

  function detailRows(family) {
    const row = (label, value) => value ? `
      <tr>
        <td style="padding:10px 0;border-top:1px solid #ececea;font:14px/1.4 ${FONT};color:#6b6f78">${label}</td>
        <td align="right" style="padding:10px 0;border-top:1px solid #ececea;font:600 14px/1.4 ${FONT};color:#17191e">${escapeHtml(value)}</td>
      </tr>` : "";
    const rows = row("Occasion", family.occasion) + row("Budget", family.budget);
    return rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px">${rows}
      <tr><td colspan="2" style="border-top:1px solid #ececea;font-size:0;line-height:0">&nbsp;</td></tr>
    </table>` : "";
  }

  const giftLink = (url, label) =>
    `<p style="margin:24px 0 0;font:15px/1.5 ${FONT}">🎁&nbsp; <a href="${escapeHtml(url)}" style="color:#2446c7;font-weight:600;text-decoration:underline">${escapeHtml(label)}</a></p>`;

  // Plain-text version for mail apps that don't show HTML; collapses repeated blank lines.
  const plainText = (lines) => lines.filter((line, i, all) => line !== "" || all[i - 1] !== "").join("\n").trim();

  // ---------- build one email ----------
  // type: "match" | "headsUp" | "party"; when: from describeDate (headsUp/party only);
  // template: { subject, message } typed by the organizer, or omit to use saved/default wording.
  function build({ type, family, name, match, when, wishlistUrl, template }) {
    if (!TYPES[type]) throw new Error("Unknown email type");
    family = family || {};
    const tpl = resolveTemplate(type, family, template);
    const vars = {
      name, match,
      when: when ? when.phrase : "", day: when ? when.day : "",
      occasion: family.occasion || "", budget: family.budget || ""
    };
    const subject = fill(tpl.subject, vars);
    const message = fill(tpl.message, vars);

    const box = type === "match" ? highlightBox("Your match", match)
      : highlightBox(type === "party" ? "The party is" : "The drawing is", when.title, when.full);
    const linkLabel = type === "headsUp" ? "Add to your wishlist" : `See ${match}'s wishlist`;
    const footer = type === "headsUp" ? "See you soon!" : "Remember, it's a secret 🤫";

    const body = plainText([
      message, "",
      type === "match" ? `Your match: ${match}` : `${type === "party" ? "The party" : "The drawing"} is ${when.phrase}${when.full ? ` (${when.full})` : ""}`,
      family.occasion ? `Occasion: ${family.occasion}` : "",
      family.budget ? `Budget: ${family.budget}` : "", "",
      `🎁 ${linkLabel}: ${wishlistUrl}`, "",
      footer.replace(" 🤫", "!"), family.signoff || ""
    ]);
    const html = emailShell({
      preview: message.replace(/\s+/g, " ").slice(0, 150),
      signoff: family.signoff,
      footer,
      inner: messageHtml(message) + box + detailRows(family) + giftLink(wishlistUrl, linkLabel)
    });
    return { subject, body, html };
  }

  const api = { TYPES, MAX_SUBJECT, MAX_MESSAGE, defaultsFor, resolveTemplate, describeDate, build };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SecretMacabiEmails = api;
})(typeof window !== "undefined" ? window : this);
