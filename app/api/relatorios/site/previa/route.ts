import { NextRequest, NextResponse } from "next/server";
import { renderSiteReportEmail } from "@/lib/reports/siteReport";

export const dynamic = "force-dynamic";

/** Prévia do e-mail do relatório do site (nada é enviado). body: { clientName, subject, body, attachmentName? } */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { clientName?: string; subject?: string; body?: string; attachmentName?: string };
  if (!b.subject?.trim() || !b.body?.trim()) return NextResponse.json({ error: "Preencha o assunto e o texto do e-mail." }, { status: 400 });
  const mail = renderSiteReportEmail({
    clientName: b.clientName || "",
    subject: b.subject.trim(),
    body: b.body,
    attachmentName: b.attachmentName || null,
  });
  return NextResponse.json({ subject: mail.subject, html: mail.html });
}
