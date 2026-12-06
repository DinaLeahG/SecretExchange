// Email designs shared by the server (which sends them) and the website (which previews them),
// so the preview is exactly what people get. No secrets here: this file is public.
(function (root) {
  "use strict";

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));

  // ---------- what an organizer can change ----------
  // Every text field can use placeholders:
  //   {name} the person getting the email, {match} who they're buying for,
  //   {when} "tomorrow" / "in 3 days" / "on Sunday, December 20",
  //   {day} "Tuesday" (or the full date if it's a week or more away), {date} "Tuesday, December 8",
  //   {time} the time typed in the editor, {occasion}, {budget}.
  // Links: paste one (https://…) and it becomes clickable, or write [Join on Zoom](https://…).
  const COLORS = {
    blue: { bg: "#eef1fc", ink: "#2446c7" },
    green: { bg: "#e7f5ee", ink: "#18794e" },
    red: { bg: "#fdecea", ink: "#b42318" },
    gold: { bg: "#fbf3e0", ink: "#8a5a00" },
    purple: { bg: "#f3eefc", ink: "#6b3fc7" }
  };
  const STANDARD_DETAILS = [{ label: "Occasion", value: "{occasion}" }, { label: "Budget", value: "{budget}" }];
  const SECRET = "Remember, it's a secret 🤫";
  // An optional big button, e.g. "Join on Zoom", with a line under it for the meeting ID/passcode.
  const BUTTON_DEFAULTS = { showButton: false, buttonLabel: "Join on Zoom", buttonUrl: "", buttonNote: "", buttonPlace: "afterBox" };
  const BUTTON_PLACES = ["afterMessage", "afterBox", "end"];

  const TYPES = {
    match: {
      label: "Match email",
      placeholders: ["name", "match", "occasion", "budget"],
      defaults: {
        subject: "Your Secret Macabi match is here!",
        message: "Hi {name},\n\nThe names have been drawn. Here's who you're shopping for.",
        showBox: true, boxColor: "blue", boxLabel: "Your match", boxValue: "{match}", boxNote: "",
        details: STANDARD_DETAILS,
        ...BUTTON_DEFAULTS,
        showLink: true, linkLabel: "See {match}'s wishlist",
        footer: SECRET
      }
    },
    headsUp: {
      label: "Heads-up email",
      placeholders: ["name", "when", "day", "date", "time", "occasion", "budget"],
      defaults: {
        subject: "The Secret Macabi drawing is {when}!",
        message: "Hi {name},\n\nGet ready! Add a few gift ideas to your wishlist so your Secret Macabi knows what you love.",
        time: "",
        showBox: true, boxColor: "blue", boxLabel: "The drawing is", boxValue: "{date}", boxNote: "{time}",
        details: STANDARD_DETAILS,
        ...BUTTON_DEFAULTS,
        showLink: true, linkLabel: "Add to your wishlist",
        footer: "See you soon!"
      }
    },
    party: {
      label: "Party reminder",
      placeholders: ["name", "match", "when", "day", "date", "time", "occasion", "budget"],
      defaults: {
        subject: "Reminder: Did you get your gift yet for the Secret Macabi Party {day}?",
        message: "Hi {name},\n\nJust a reminder: have you gotten your gift for {match} yet?",
        time: "",
        showBox: true, boxColor: "blue", boxLabel: "The party is", boxValue: "{date}", boxNote: "{time}",
        details: STANDARD_DETAILS,
        ...BUTTON_DEFAULTS,
        showLink: true, linkLabel: "See {match}'s wishlist",
        footer: SECRET
      }
    }
  };

  // Length limits. Required fields fall back to the default when left empty;
  // optional ones may be blank (a blank part is simply left out of the email).
  const REQUIRED = { subject: 200, message: 3000, boxValue: 100, linkLabel: 80 };
  const OPTIONAL = { boxLabel: 60, boxNote: 120, footer: 200, time: 60, buttonNote: 200 };
  const SAFE_URL = /^https?:\/\/[^\s<>"]+$/;
  const MAX_DETAILS = 10;

  // The match email's subject used to be its own setting (email_subject); it still counts.
  function defaultsFor(type, family) {
    const d = JSON.parse(JSON.stringify(TYPES[type].defaults));
    if (type === "match" && family && family.email_subject) d.subject = family.email_subject;
    return d;
  }

  // The wording to use, field by field: what the organizer typed, else what they saved, else the default.
  // Everything is cleaned here, so the server can trust the result whatever the browser sent.
  function resolveTemplate(type, family, override) {
    const saved = (family && family.email_templates && family.email_templates[type]) || {};
    const typed = override && typeof override === "object" ? override : {};
    const def = defaultsFor(type, family);
    const pick = (key) => (key in typed ? typed[key] : key in saved ? saved[key] : def[key]);
    const text = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
    const out = {};
    out.subject = text(pick("subject"), REQUIRED.subject).replace(/\n+/g, " ") || def.subject; // headers are one line
    out.message = text(pick("message"), REQUIRED.message) || def.message;
    if ("time" in def) out.time = text(pick("time"), OPTIONAL.time).replace(/\n+/g, " ");
    out.showBox = pick("showBox") !== false;
    out.boxColor = COLORS[pick("boxColor")] ? pick("boxColor") : def.boxColor;
    out.boxLabel = text(pick("boxLabel"), OPTIONAL.boxLabel);
    out.boxValue = text(pick("boxValue"), REQUIRED.boxValue) || def.boxValue;
    out.boxNote = text(pick("boxNote"), OPTIONAL.boxNote);
    const rows = Array.isArray(pick("details")) ? pick("details") : def.details;
    out.details = rows.slice(0, MAX_DETAILS)
      .map((r) => ({ label: text(r && r.label, 40).replace(/\n+/g, " "), value: text(r && r.value, 300) }))
      .filter((r) => r.label || r.value);
    out.showButton = pick("showButton") === true;
    out.buttonLabel = text(pick("buttonLabel"), 60).replace(/\n+/g, " ") || def.buttonLabel;
    const url = text(pick("buttonUrl"), 500);
    out.buttonUrl = SAFE_URL.test(url) ? url : ""; // only real web links
    out.buttonNote = text(pick("buttonNote"), OPTIONAL.buttonNote);
    out.buttonPlace = BUTTON_PLACES.includes(pick("buttonPlace")) ? pick("buttonPlace") : def.buttonPlace;
    out.showLink = pick("showLink") !== false;
    out.linkLabel = text(pick("linkLabel"), REQUIRED.linkLabel) || def.linkLabel;
    out.footer = text(pick("footer"), OPTIONAL.footer);
    return out;
  }
  const isDefault = (type, family, tpl) =>
    JSON.stringify(resolveTemplate(type, family, tpl)) === JSON.stringify(resolveTemplate(type, family, defaultsFor(type, family)));

  const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, key) => (vars[key] != null ? vars[key] : all));

  // ---------- links ----------
  // Turns [label](https://…) and bare https://… links into links; everything else is escaped text.
  const LINK = /\[([^\]\n]{1,100})\]\((https?:\/\/[^\s)<>"]+)\)|(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'])/g;
  function linkify(text, color) {
    let html = "", last = 0, m;
    LINK.lastIndex = 0;
    while ((m = LINK.exec(text))) {
      html += escapeHtml(text.slice(last, m.index));
      const url = m[2] || m[3];
      html += `<a href="${escapeHtml(url)}" style="color:${color};font-weight:600;text-decoration:underline;word-break:break-word">${escapeHtml(m[1] || url)}</a>`;
      last = LINK.lastIndex;
    }
    return html + escapeHtml(text.slice(last));
  }
  // Plain-text version: "[Join](url)" becomes "Join: url".
  const unlink = (text) => text.replace(LINK, (all, label, url, bare) => (bare ? bare : `${label}: ${url}`));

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
    const date = asText({ weekday: "long", month: "long", day: "numeric" });
    const day = days < 7 ? asText({ weekday: "long" }) : date;
    const phrase = days === 0 ? "today" : days === 1 ? "tomorrow" : days < 7 ? `in ${days} days` : `on ${date}`;
    return { phrase, day, date };
  }

  // ---------- design pieces ----------
  const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const SERIF = "Georgia,'Times New Roman',serif";

  // The white card with "Secret Macabi" header and a quiet footer.
  // `preview` is the hidden inbox-preview line; padding stops Gmail pulling body text into it.
  function emailShell({ preview, inner, footer, signoff }) {
    const previewPad = "&#8204;&nbsp;".repeat(120);
    const foot = [footer, signoff].filter(Boolean).map(escapeHtml).join("<br>");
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
        ${foot ? `<tr><td align="center" style="padding:20px 8px 0;font:13px/1.6 ${FONT};color:#8a8e96">${foot}</td></tr>` : ""}
      </table>
    </td></tr>
  </table>
</body></html>`;
  }

  // The organizer's message: blank lines start a new paragraph, single line breaks stay.
  function messageHtml(text) {
    const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    return paras.map((p, i) => `<p style="margin:${i === paras.length - 1 ? "0 0 24px" : "0 0 12px"};font:15px/1.5 ${FONT};color:#17191e">${
      linkify(p, "#2446c7").replace(/\n/g, "<br>")}</p>`).join("\n");
  }

  function highlightBox(color, label, value, note) {
    const c = COLORS[color];
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${c.bg};border-radius:10px">
            <tr><td align="center" style="padding:22px 16px">
              ${label ? `<div style="font:600 12px/1.3 ${FONT};letter-spacing:1.5px;text-transform:uppercase;color:${c.ink};padding-bottom:10px">${escapeHtml(label)}</div>` : ""}
              <div style="font:28px/1.2 ${SERIF};color:#17191e">${escapeHtml(value)}</div>
              ${note ? `<div style="padding-top:6px;font:14px/1.4 ${FONT};color:#6b6f78">${linkify(note, c.ink)}</div>` : ""}
            </td></tr>
          </table>`;
  }

  function detailRows(rows, first) {
    if (!rows.length) return "";
    const cells = rows.map((r) => `
      <tr>
        <td valign="top" style="padding:10px 12px 10px 0;border-top:1px solid #ececea;font:14px/1.4 ${FONT};color:#6b6f78">${escapeHtml(r.label)}</td>
        <td align="right" valign="top" style="padding:10px 0;border-top:1px solid #ececea;font:600 14px/1.4 ${FONT};color:#17191e">${linkify(r.value, "#2446c7").replace(/\n/g, "<br>")}</td>
      </tr>`).join("");
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:${first ? 0 : 20}px">${cells}
      <tr><td colspan="2" style="border-top:1px solid #ececea;font-size:0;line-height:0">&nbsp;</td></tr>
    </table>`;
  }

  // A "bulletproof" button: a colored table cell, which shows up as a button in every mail app.
  function bigButton(color, label, url, note) {
    const c = COLORS[color];
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0">
            <tr><td align="center">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                <td align="center" bgcolor="${c.ink}" style="background:${c.ink};border-radius:999px">
                  <a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 32px;font:600 16px/1.2 ${FONT};color:#ffffff;text-decoration:none;border-radius:999px">${escapeHtml(label)}</a>
                </td>
              </tr></table>
              ${note ? `<div style="padding-top:10px;font:13px/1.5 ${FONT};color:#6b6f78">${linkify(note, c.ink).replace(/\n/g, "<br>")}</div>` : ""}
            </td></tr>
          </table>`;
  }

  const giftLink = (url, label) =>
    `<p style="margin:24px 0 0;font:15px/1.5 ${FONT}">🎁&nbsp; <a href="${escapeHtml(url)}" style="color:#2446c7;font-weight:600;text-decoration:underline">${escapeHtml(label)}</a></p>`;

  // Plain-text version for mail apps that don't show HTML; collapses repeated blank lines.
  const plainText = (lines) => lines.filter((line, i, all) => line !== "" || all[i - 1] !== "").join("\n").trim();

  // ---------- build one email ----------
  // type: "match" | "headsUp" | "party"; when: from describeDate (headsUp/party only);
  // template: what the organizer typed in the editor, or omit to use saved/default wording.
  function build({ type, family, name, match, when, wishlistUrl, template }) {
    if (!TYPES[type]) throw new Error("Unknown email type");
    family = family || {};
    const tpl = resolveTemplate(type, family, template);
    const vars = {
      name, match,
      when: when ? when.phrase : "", day: when ? when.day : "", date: when ? when.date : "",
      time: tpl.time || "", occasion: family.occasion || "", budget: family.budget || ""
    };
    const f = (text) => fill(text, vars).trim();
    const subject = f(tpl.subject);
    const message = f(tpl.message);
    const box = tpl.showBox ? { label: f(tpl.boxLabel), value: f(tpl.boxValue), note: f(tpl.boxNote) } : null;
    // A row whose value comes out empty (say, no budget set) is left out.
    const rows = tpl.details.map((r) => ({ label: f(r.label), value: f(r.value) })).filter((r) => r.value);
    const linkLabel = f(tpl.linkLabel);
    const button = tpl.showButton && tpl.buttonUrl ? { label: f(tpl.buttonLabel), url: tpl.buttonUrl, note: f(tpl.buttonNote) } : null;
    const buttonHtml = (place) => (button && tpl.buttonPlace === place ? bigButton(tpl.boxColor, button.label, button.url, button.note) : "");
    const buttonText = button ? [`${button.label}: ${button.url}`, button.note ? unlink(button.note) : ""] : [];
    const footer = f(tpl.footer);

    const body = plainText([
      unlink(message), "",
      ...buttonText, "",
      box ? [box.label, box.value].filter(Boolean).join(": ") + (box.note ? ` (${unlink(box.note)})` : "") : "",
      ...rows.map((r) => (r.label ? `${r.label}: ` : "") + unlink(r.value)), "",
      tpl.showLink ? `🎁 ${linkLabel}: ${wishlistUrl}` : "", "",
      footer, family.signoff || ""
    ]);
    const html = emailShell({
      preview: unlink(message).replace(/\s+/g, " ").slice(0, 150),
      footer, signoff: family.signoff,
      inner: messageHtml(message) + buttonHtml("afterMessage").replace("margin:24px 0 0", "margin:0 0 24px") +
        (box ? highlightBox(tpl.boxColor, box.label, box.value, box.note) : "") +
        buttonHtml("afterBox") +
        detailRows(rows, !box && !(button && tpl.buttonPlace === "afterBox")) +
        (tpl.showLink ? giftLink(wishlistUrl, linkLabel) : "") +
        buttonHtml("end")
    });
    return { subject, body, html };
  }

  const api = { TYPES, COLORS, SAFE_URL, defaultsFor, resolveTemplate, isDefault, describeDate, build };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SecretMacabiEmails = api;
})(typeof window !== "undefined" ? window : this);
