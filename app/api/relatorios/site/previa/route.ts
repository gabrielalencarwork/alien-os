import { NextRequest, NextResponse } from "next/server";
import { normalizeSiteEmailKind, renderSiteReportEmail } from "@/lib/reports/siteReport";

export const dynamic = "force-dynamic";

/**
 * Prévia do e-mail do relatório do site (nada é enviado).
 * body: { clientName, subject, body, attachmentName?, images?: [{ cid, alt }] }
 * As imagens vêm como "cid:..." no HTML; a tela troca pelas imagens geradas no navegador.
 */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { clientName?: string; subject?: string; body?: string; attachmentName?: string; kind?: string; images?: { cid?: string; alt?: string }[] };
  if (!b.subject?.trim() || !b.body?.trim()) return NextResponse.json({ error: "Preencha o assunto e o texto do e-mail." }, { status: 400 });
  const mail = renderSiteReportEmail({
    clientName: b.clientName || "",
    subject: b.subject.trim(),
    body: b.body,
    attachmentName: b.attachmentName || null,
    kind: normalizeSiteEmailKind(b.kind),
    images: (b.images || [])
      .filter((i) => typeof i.cid === "string" && /^[a-z0-9-]{1,40}$/i.test(i.cid))
      .slice(0, 4)
      .map((i) => ({ cid: String(i.cid), alt: String(i.alt || "Página do relatório") })),
  });
  return NextResponse.json({ subject: mail.subject, html: mail.html });
}
