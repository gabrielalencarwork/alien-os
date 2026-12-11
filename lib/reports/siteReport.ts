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
  /** "relatorio" (padrão) ou "fatura": muda o título pequeno do e-mail e o aviso do anexo. */
  kind?: SiteEmailKind;
  /** Nome do arquivo anexado, mostrado no aviso do e-mail. */
  attachmentName?: string | null;
  /** Páginas do relatório mostradas como imagem no corpo do e-mail (src = "cid:<cid>"). */
  images?: { cid: string; alt: string }[];
};

export type SiteEmailKind = "relatorio" | "fatura";
export function normalizeSiteEmailKind(v: unknown): SiteEmailKind {
  return v === "fatura" ? "fatura" : "relatorio";
}
const KIND_LABEL: Record<SiteEmailKind, { eyebrow: string; attachment: string }> = {
  relatorio: { eyebrow: "Relatório do site", attachment: "Relatório em anexo" },
  fatura: { eyebrow: "Fatura", attachment: "Fatura em anexo" },
};

/** Linha do texto que marca onde entram as imagens. Sem ela, as imagens entram depois do 2º parágrafo. */
export const IMAGES_MARKER = "[imagens]";

function renderImages(images: { cid: string; alt: string }[]) {
  return images
    .map(
      (img) =>
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 16px"><tr><td style="border:1px solid ${BRAND.line};border-radius:12px;overflow:hidden;line-height:0;font-size:0">
<img src="cid:${esc(img.cid)}" alt="${esc(img.alt)}" width="544" style="display:block;width:100%;max-width:544px;height:auto;border:0"></td></tr></table>`
    )
    .join("");
}

function renderBody(body: string, images: { cid: string; alt: string }[] = []) {
  const blocks = body.trim().split(/\n\s*\n/);
  const markerAt = blocks.findIndex((b) => b.trim().toLowerCase() === IMAGES_MARKER);
  const insertAfter = markerAt >= 0 ? markerAt : Math.min(1, blocks.length - 1);
  return blocks
    .map((block, i) => {
      const imgs = images.length && i === insertAfter ? renderImages(images) : "";
      if (i === markerAt) return imgs;
      return renderBlock(block) + imgs;
    })
    .join("");
}

function renderBlock(block: string) {
  return [block]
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
  const label = KIND_LABEL[normalizeSiteEmailKind(r.kind)];
  const attachment = r.attachmentName
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 16px;width:100%"><tr><td style="padding:12px 14px;background:${BRAND.mintBg};border:1px solid ${BRAND.mintSoft};border-radius:12px;font-family:${FONT_TEXT};font-size:13px;color:${BRAND.body}">
<strong style="color:${BRAND.emerald}">${label.attachment}</strong> · ${esc(r.attachmentName)}</td></tr></table>`
    : "";
  const inner = `<p style="${S.eyebrow}">${label.eyebrow}</p>${renderBody(r.body, r.images)}${attachment}`;
  const text = r.body
    .trim()
    .split(/\n\s*\n/)
    .filter((b) => b.trim().toLowerCase() !== IMAGES_MARKER)
    .join("\n\n");
  return { subject: r.subject, html: layout(r.subject, inner), text };
}

export async function sendSiteReportEmail(
  r: SiteReportEmail & {
    to: string;
    pdf?: { filename: string; base64: string } | null;
    /** Imagens das páginas, embutidas no corpo (Content-ID). */
    inlineImages?: { cid: string; filename: string; base64: string; contentType: string }[];
  }
): Promise<{ id: string | null; to: string; cc: string | null }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("E-mail não configurado: falta RESEND_API_KEY no Vercel.");
  const from = process.env.REPORTS_FROM_EMAIL || "Alien Marketing Inteligente <relatorios@alienmkt.com.br>";
  const replyTo = process.env.REPORTS_REPLY_TO;
  const cc = clientCopyAddress();
  const inline = r.inlineImages || [];
  const mail = renderSiteReportEmail({
    ...r,
    attachmentName: r.pdf?.filename ?? r.attachmentName,
    images: inline.map((i, n) => ({ cid: i.cid, alt: `Página ${n + 1} do relatório` })),
  });
  const attachments = [
    ...(r.pdf ? [{ filename: r.pdf.filename, content: r.pdf.base64 }] : []),
    ...inline.map((i) => ({ filename: i.filename, content: i.base64, content_type: i.contentType, content_id: i.cid })),
  ];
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
      ...(attachments.length ? { attachments } : {}),
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message || body.name || "erro desconhecido"}`);
  return { id: body.id || null, to: r.to, cc: useCc ? cc : null };
}
