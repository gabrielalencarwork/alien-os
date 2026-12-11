/**
 * Relatório do site (mensal ou avulso), enviado por e-mail com o PDF em anexo.
 * Usa a mesma identidade dos demais e-mails da Alien e sempre vai com cópia para a Alien.
 * Servidor apenas (usa RESEND_API_KEY).
 */
import { BRAND, FONT_TEXT, S, esc, layout, clientCopyAddress } from "./delivery";

export type SiteReportEmail = {
  /** Nome do cliente (empresa), para o título. */
  clientName: string;
  /** Assunto do e-mail. */
  subject: string;
  /** Texto do e-mail. Parágrafos separados por linha em branco; linhas que começam com "•" ou "-" viram lista. */
  body: string;
  /** Nome do arquivo anexado, mostrado no aviso do e-mail. */
  attachmentName?: string | null;
};

function renderBody(body: string) {
  return body
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const isList = lines.length > 0 && lines.every((l) => /^[•\-–]\s*/.test(l));
      if (isList) {
        return `<ul style="margin:0 0 14px;padding-left:18px;font-family:${FONT_TEXT};font-size:15px;line-height:1.6;color:${BRAND.body}">${lines
          .map((l) => `<li style="margin:0 0 6px">${esc(l.replace(/^[•\-–]\s*/, ""))}</li>`)
          .join("")}</ul>`;
      }
      return `<p style="${S.p}">${lines.map(esc).join("<br>")}</p>`;
    })
    .join("");
}

export function renderSiteReportEmail(r: SiteReportEmail) {
  const attachment = r.attachmentName
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 16px;width:100%"><tr><td style="padding:12px 14px;background:${BRAND.mintBg};border:1px solid ${BRAND.mintSoft};border-radius:12px;font-family:${FONT_TEXT};font-size:13px;color:${BRAND.body}">
<strong style="color:${BRAND.emerald}">Relatório em anexo</strong> · ${esc(r.attachmentName)}</td></tr></table>`
    : "";
  const inner = `<p style="${S.eyebrow}">Relatório do site</p>${renderBody(r.body)}${attachment}`;
  return { subject: r.subject, html: layout(r.subject, inner), text: r.body.trim() };
}

export async function sendSiteReportEmail(
  r: SiteReportEmail & { to: string; pdf?: { filename: string; base64: string } | null }
): Promise<{ id: string | null; to: string; cc: string | null }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("E-mail não configurado: falta RESEND_API_KEY no Vercel.");
  const from = process.env.REPORTS_FROM_EMAIL || "Alien Marketing Inteligente <relatorios@alienmkt.com.br>";
  const replyTo = process.env.REPORTS_REPLY_TO;
  const cc = clientCopyAddress();
  const mail = renderSiteReportEmail({ ...r, attachmentName: r.pdf?.filename ?? r.attachmentName });
  const useCc = !!cc && cc.toLowerCase() !== r.to.toLowerCase();
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [r.to],
      ...(useCc ? { cc: [cc] } : {}),
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(r.pdf ? { attachments: [{ filename: r.pdf.filename, content: r.pdf.base64 }] } : {}),
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message || body.name || "erro desconhecido"}`);
  return { id: body.id || null, to: r.to, cc: useCc ? cc : null };
}
