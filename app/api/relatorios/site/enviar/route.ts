import { NextRequest, NextResponse } from "next/server";
import { getUniversalClient } from "@/lib/supabase/universal";
import { sendSiteReportEmail } from "@/lib/reports/siteReport";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PDF = 4 * 1024 * 1024; // limite do corpo da requisição na Vercel (~4,5 MB)

/**
 * Envia o relatório do site para o e-mail cadastrado do cliente, com o PDF anexado e cópia para a Alien.
 * multipart/form-data: companyId, subject, body, pdf (arquivo .pdf, opcional)
 */
export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Envio inválido. Se o PDF tiver mais de 4 MB, reduza o tamanho." }, { status: 400 });
  }
  const companyId = String(form.get("companyId") || "");
  const subject = String(form.get("subject") || "").trim();
  const body = String(form.get("body") || "");
  const file = form.get("pdf");
  if (!companyId) return NextResponse.json({ error: "Escolha o cliente." }, { status: 400 });
  if (!subject || !body.trim()) return NextResponse.json({ error: "Preencha o assunto e o texto do e-mail." }, { status: 400 });

  const supabase = getUniversalClient();
  const { data: company, error } = await supabase.from("companies").select("name, trade_name, email").eq("id", companyId).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!company) return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
  const to = String(company.email || "").trim();
  if (!EMAIL_RE.test(to)) {
    return NextResponse.json({ error: "Este cliente não tem e-mail cadastrado. Cadastre em Clientes → Editar dados." }, { status: 400 });
  }

  let pdf: { filename: string; base64: string } | null = null;
  if (file && typeof file !== "string") {
    if (file.size > MAX_PDF) return NextResponse.json({ error: "O PDF passa de 4 MB. Reduza o tamanho e tente de novo." }, { status: 413 });
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({ error: "O arquivo anexado não é um PDF." }, { status: 400 });
    pdf = { filename: file.name || "relatorio.pdf", base64: bytes.toString("base64") };
  }

  try {
    const out = await sendSiteReportEmail({ clientName: company.trade_name || company.name, subject, body, to, pdf });
    return NextResponse.json(out);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
