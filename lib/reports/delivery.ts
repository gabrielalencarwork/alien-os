/**
 * Envio dos relatórios semanais aos clientes.
 *
 * - Cliente que teve investimento na semana  → "relatorio": resumo + números + link do relatório completo.
 * - Cliente sem investimento na semana       → "lembrete": mensagem curta e educada avisando que os anúncios
 *   ficaram parados (e o motivo, quando a Meta informa: sem saldo / limite de gastos).
 * - Cliente que pausou o serviço (Pausado)   → "followup": e-mail de relacionamento escrito pela Alien Max,
 *   um por endereço de e-mail por semana (clientes com o mesmo e-mail recebem um só).
 *
 * E-mail sai pelo Resend (https://resend.com) — variáveis no Vercel:
 *   RESEND_API_KEY ....... chave da API
 *   REPORTS_FROM_EMAIL ... remetente, ex.: "Alien Marketing Inteligente <relatorios@alienmkt.com.br>"
 *   REPORTS_REPLY_TO ..... e-mail que recebe as respostas dos clientes e o resumo de cada envio
 *
 * WhatsApp: por enquanto é "1 clique" (link wa.me com o texto pronto), montado na tela Relatórios.
 * Uso de e-mail apenas no servidor.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { APP_URL, rangeLabel, normalizeReportKind, type ReportKind } from "./messages";

export type { ReportKind } from "./messages";

function brl(n: number) {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// ---------------------------------------------------------------------------
// E-mail
// ---------------------------------------------------------------------------

export function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Identidade Alien (nov/2026): fundo claro, verde esmeralda, menta de apoio, Outfit nos títulos e Inter no texto.
export const BRAND = {
  emerald: "#17855C",
  mint: "#9FF0C8",
  mintSoft: "#BFF8DC",
  mintBg: "#F1FBF5",
  cream: "#F7F6F1",
  ink: "#141A17",
  body: "#3A4540",
  muted: "#66736C",
  line: "#E3E9E5",
};
export const FONT_TITLE = "'Outfit',Arial,Helvetica,sans-serif";
export const FONT_TEXT = "'Inter',Arial,Helvetica,sans-serif";

/** Estilos reaproveitados no corpo dos e-mails. */
export const S = {
  p: `font-family:${FONT_TEXT};font-size:15px;line-height:1.65;margin:0 0 14px;color:${BRAND.body}`,
  h1: `font-family:${FONT_TITLE};font-size:24px;line-height:1.25;font-weight:700;margin:0 0 14px;color:${BRAND.ink}`,
  eyebrow: `font-family:${FONT_TEXT};font-size:12px;letter-spacing:.06em;text-transform:uppercase;font-weight:600;margin:0 0 6px;color:${BRAND.emerald}`,
  button: `display:inline-block;background:${BRAND.emerald};color:#ffffff;text-decoration:none;font-family:${FONT_TEXT};font-weight:600;font-size:14px;padding:13px 22px;border-radius:10px`,
};

export function layout(title: string, inner: string) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@600;700&family=Inter:wght@400;600&display=swap" rel="stylesheet"></head>
<body style="margin:0;background:${BRAND.cream};font-family:${FONT_TEXT};color:${BRAND.ink}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.cream};padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${BRAND.line};border-radius:16px;overflow:hidden">
<tr><td style="height:5px;line-height:5px;font-size:0;background:${BRAND.mint}">&nbsp;</td></tr>
<tr><td style="padding:20px 28px;border-bottom:1px solid ${BRAND.line}">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:10px;vertical-align:middle"><img src="${APP_URL}/email/alien.png" width="18" height="38" alt="" style="display:block;border:0"></td>
<td style="vertical-align:middle;font-family:${FONT_TITLE};font-size:19px;font-weight:700;color:${BRAND.ink}">Alien <span style="color:${BRAND.emerald}">Marketing Inteligente</span></td>
</tr></table></td></tr>
<tr><td style="padding:28px 28px 12px">${inner}</td></tr>
<tr><td style="padding:18px 28px 24px;background:${BRAND.mintBg};border-top:1px solid ${BRAND.line};font-family:${FONT_TEXT};font-size:12px;line-height:1.6;color:${BRAND.muted}">
<strong style="color:${BRAND.ink}">Alien Marketing Inteligente</strong> · Belo Horizonte, MG<br>
<a href="https://alienmkt.com.br" style="color:${BRAND.emerald};text-decoration:none">alienmkt.com.br</a> · <a href="https://instagram.com/alienmkt_" style="color:${BRAND.emerald};text-decoration:none">@alienmkt_</a><br>
Responda este e-mail para falar com a nossa equipe.</td></tr>
</table></td></tr></table></body></html>`;
}

type EmailReport = {
  kind: ReportKind;
  clientName: string;
  weekStart: string;
  weekEnd: string;
  summary: string;
  highlights: string[];
  nextSteps: string[];
  shareToken: string;
  metrics: { current?: { spend: number; results: number; costPerResult: number }; goals?: { resultLabel?: string | null }; followupSubject?: string };
};

export function renderEmail(r: EmailReport) {
  const period = rangeLabel(r.weekStart, r.weekEnd);
  if (r.kind === "followup") {
    const paragraphs = r.summary
      .split(/\n\s*\n/)
      .map((p) =>
        /^se preferir n[aã]o receber/i.test(p.trim())
          ? `<p style="font-family:${FONT_TEXT};font-size:12px;line-height:1.5;margin:18px 0 4px;color:${BRAND.muted}">${esc(p.trim())}</p>`
          : `<p style="${S.p}">${esc(p.trim()).replace(/\n/g, "<br>")}</p>`
      )
      .join("");
    return {
      subject: r.metrics.followupSubject || `Uma ideia para a ${r.clientName}`,
      text: r.summary,
      html: layout("Alien Marketing Inteligente", paragraphs),
    };
  }
  if (r.kind === "lembrete") {
    return {
      subject: `${r.clientName}: seus anúncios ficaram parados na semana de ${period}`,
      text: r.summary,
      html: layout("Lembrete", `<p style="${S.eyebrow}">Lembrete · ${esc(period)}</p><p style="${S.p}">${esc(r.summary)}</p>`),
    };
  }
  const link = `${APP_URL}/r/${r.shareToken}`;
  const c = r.metrics.current || { spend: 0, results: 0, costPerResult: 0 };
  const label = r.metrics.goals?.resultLabel || "Resultados";
  const kpi = (name: string, value: string) =>
    `<td style="padding:14px 12px;background:${BRAND.mintBg};border:1px solid ${BRAND.mintSoft};border-radius:12px;width:33%"><div style="font-family:${FONT_TEXT};font-size:11px;color:${BRAND.emerald};font-weight:600;text-transform:uppercase;letter-spacing:.05em">${esc(name)}</div><div style="font-family:${FONT_TITLE};font-size:22px;font-weight:700;margin-top:4px;color:${BRAND.ink}">${esc(value)}</div></td>`;
  const list = (title: string, items: string[]) =>
    items.length
      ? `<p style="font-family:${FONT_TITLE};font-size:15px;font-weight:700;margin:22px 0 6px;color:${BRAND.ink}">${esc(title)}</p><ul style="margin:0;padding-left:18px;font-family:${FONT_TEXT};font-size:14px;line-height:1.65;color:${BRAND.body}">${items.map((i) => `<li style="margin:0 0 4px">${esc(i)}</li>`).join("")}</ul>`
      : "";
  const inner = `<p style="${S.eyebrow}">Relatório semanal · ${period}</p>
<h1 style="${S.h1}">${esc(r.clientName)}</h1>
<p style="${S.p}">${esc(r.summary)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="6" style="border-collapse:separate"><tr>
${kpi("Investido", brl(c.spend))}${kpi(label, String(c.results))}${kpi("Custo por resultado", c.results ? brl(c.costPerResult) : "—")}
</tr></table>
${list("Destaques da semana", r.highlights)}
${list("Próximos passos", r.nextSteps)}
<p style="margin:26px 0 10px"><a href="${link}" style="${S.button}">Ver relatório completo</a></p>`;
  const text = `Relatório semanal · ${period}\n${r.clientName}\n\n${r.summary}\n\nInvestido: ${brl(c.spend)} · ${label}: ${c.results} · Custo por resultado: ${c.results ? brl(c.costPerResult) : "—"}\n${r.highlights.length ? `\nDestaques:\n- ${r.highlights.join("\n- ")}\n` : ""}${r.nextSteps.length ? `\nPróximos passos:\n- ${r.nextSteps.join("\n- ")}\n` : ""}\nRelatório completo: ${link}`;
  return { subject: `Relatório semanal ${r.clientName} · ${period}`, text, html: layout("Relatório semanal", inner) };
}

export function emailConfigured() {
  return !!process.env.RESEND_API_KEY;
}

/** Cópia de todo e-mail enviado a cliente (pedido do Gabriel). Pode ser trocada por REPORTS_CC no Vercel. */
export function clientCopyAddress() {
  return (process.env.REPORTS_CC || "alientrafego@gmail.com").trim();
}

export async function sendEmail(msg: { to: string; subject: string; html: string; text: string; cc?: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("E-mail não configurado: falta RESEND_API_KEY no Vercel.");
  const from = process.env.REPORTS_FROM_EMAIL || "Alien Marketing Inteligente <relatorios@alienmkt.com.br>";
  const replyTo = process.env.REPORTS_REPLY_TO;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [msg.to],
      ...(msg.cc && msg.cc.toLowerCase() !== msg.to.toLowerCase() ? { cc: [msg.cc] } : {}),
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message || body.name || "erro desconhecido"}`);
  return body.id || null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type DeliveryRow = {
  id: string;
  week_start: string;
  week_end: string;
  metrics: EmailReport["metrics"] & { kind?: ReportKind };
  summary: string;
  highlights: string[];
  next_steps: string[];
  share_token: string;
  email_sent_at?: string | null;
  companies?: { name?: string; trade_name?: string; email?: string | null } | null;
};

export type DeliveryResult = {
  client: string;
  kind: ReportKind;
  status: "enviado" | "sem_email" | "erro" | "ja_enviado" | "mesmo_email";
  to?: string;
  error?: string;
};

const MIGRATION_HINT =
  "Faltam as colunas de envio. Rode supabase/migrations/20261106000037_envio_relatorios.sql no SQL Editor do Supabase.";

/**
 * Envia por e-mail os relatórios/lembretes de uma semana (ou só os ids informados).
 * onlyUnsent = true pula quem já recebeu (agendamento). Grava email_sent_at / email_error em cada relatório.
 */
export async function sendReportEmails(
  supabase: SupabaseClient,
  { weekStart, reportIds, onlyUnsent = true, notifyOwner = true }: { weekStart?: string; reportIds?: string[]; onlyUnsent?: boolean; notifyOwner?: boolean }
): Promise<{ configured: boolean; results: DeliveryResult[]; error?: string }> {
  if (!emailConfigured()) return { configured: false, results: [], error: "E-mail não configurado: falta RESEND_API_KEY no Vercel." };

  let q = supabase.from("weekly_reports").select("id, week_start, week_end, metrics, summary, highlights, next_steps, share_token, email_sent_at, companies(name, trade_name, email)");
  if (reportIds?.length) q = q.in("id", reportIds);
  else if (weekStart) q = q.eq("week_start", weekStart);
  else return { configured: true, results: [], error: "Informe a semana ou os relatórios." };
  const { data, error } = await q;
  if (error) return { configured: true, results: [], error: /email_sent_at|column/i.test(error.message) ? MIGRATION_HINT : error.message };

  const results: DeliveryResult[] = [];
  // Follow-up: um por endereço de e-mail por semana. Começa com os que já foram enviados nesta semana.
  const followupSentTo = new Map<string, string>();
  for (const row of (data || []) as unknown as (DeliveryRow & { email_to?: string | null })[]) {
    if (normalizeReportKind(row.metrics?.kind) === "followup" && row.email_sent_at) {
      const addr = (row.companies?.email || "").trim().toLowerCase();
      if (addr) followupSentTo.set(addr, row.companies?.trade_name || row.companies?.name || "Cliente");
    }
  }
  for (const row of (data || []) as unknown as DeliveryRow[]) {
    const client = row.companies?.trade_name || row.companies?.name || "Cliente";
    const kind: ReportKind = normalizeReportKind(row.metrics?.kind);
    if (onlyUnsent && row.email_sent_at) {
      results.push({ client, kind, status: "ja_enviado" });
      continue;
    }
    const to = (row.companies?.email || "").trim();
    if (!EMAIL_RE.test(to)) {
      results.push({ client, kind, status: "sem_email" });
      continue;
    }
    if (kind === "followup") {
      const first = followupSentTo.get(to.toLowerCase());
      if (first && first !== client) {
        const note = `Mesmo e-mail de ${first}: o follow-up vai uma vez só.`;
        await supabase.from("weekly_reports").update({ email_to: to, email_error: note, updated_at: new Date().toISOString() }).eq("id", row.id);
        results.push({ client, kind, status: "mesmo_email", to, error: note });
        continue;
      }
    }
    const mail = renderEmail({
      kind,
      clientName: client,
      weekStart: row.week_start,
      weekEnd: row.week_end,
      summary: row.summary,
      highlights: Array.isArray(row.highlights) ? row.highlights : [],
      nextSteps: Array.isArray(row.next_steps) ? row.next_steps : [],
      shareToken: row.share_token,
      metrics: row.metrics || {},
    });
    try {
      await sendEmail({ to, ...mail, cc: EMAIL_RE.test(clientCopyAddress()) ? clientCopyAddress() : undefined });
      await supabase
        .from("weekly_reports")
        .update({ email_to: to, email_sent_at: new Date().toISOString(), email_error: null, updated_at: new Date().toISOString() })
        .eq("id", row.id);
      results.push({ client, kind, status: "enviado", to });
      if (kind === "followup") followupSentTo.set(to.toLowerCase(), client);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await supabase.from("weekly_reports").update({ email_to: to, email_error: message, updated_at: new Date().toISOString() }).eq("id", row.id);
      results.push({ client, kind, status: "erro", to, error: message });
    }
  }

  const owner = process.env.REPORTS_REPLY_TO;
  const acted = results.filter((r) => r.status !== "ja_enviado");
  if (notifyOwner && owner && EMAIL_RE.test(owner) && acted.length) {
    const line = (r: DeliveryResult) =>
      `${r.client} (${r.kind === "lembrete" ? "lembrete: sem anúncios na semana" : r.kind === "followup" ? "follow-up: cliente pausado" : "relatório"}): ${
        r.status === "enviado"
          ? `enviado para ${r.to}`
          : r.status === "sem_email"
            ? "sem e-mail cadastrado — envie pelo WhatsApp na tela Relatórios"
            : r.status === "mesmo_email"
              ? (r.error ?? "mesmo e-mail de outro cliente")
              : `ERRO — ${r.error}`
      }`;
    const lines = acted.map(line);
    try {
      await sendEmail({
        to: owner,
        subject: `Relatórios da semana: ${acted.filter((r) => r.status === "enviado").length} de ${acted.length} enviados por e-mail`,
        text: `${lines.join("\n")}\n\nVer e enviar pelo WhatsApp: ${APP_URL}/relatorios`,
        html: layout(
          "Resumo do envio",
          `<p style="${S.p}">Resumo do envio dos relatórios da semana:</p><ul style="font-family:${FONT_TEXT};font-size:14px;line-height:1.7;padding-left:18px;margin:0 0 18px;color:${BRAND.body}">${lines
            .map((l) => `<li>${esc(l)}</li>`)
            .join("")}</ul><p style="margin:6px 0 10px"><a href="${APP_URL}/relatorios" style="${S.button}">Abrir Relatórios no Alien OS</a></p>`
        ),
      });
    } catch {
      // O resumo é só um aviso; falha aqui não muda o status dos envios aos clientes.
    }
  }
  return { configured: true, results };
}

/**
 * E-mail de teste: envia um relatório (o mais recente, ou o informado) só para REPORTS_REPLY_TO,
 * com "[TESTE]" no assunto. Não grava nada no relatório e não envia ao cliente.
 */
export async function sendTestEmail(supabase: SupabaseClient, reportId?: string): Promise<{ to: string; client: string }> {
  const owner = (process.env.REPORTS_REPLY_TO || "").trim();
  if (!EMAIL_RE.test(owner)) throw new Error("Falta REPORTS_REPLY_TO no Vercel (o e-mail que recebe o teste).");
  let q = supabase
    .from("weekly_reports")
    .select("id, week_start, week_end, metrics, summary, highlights, next_steps, share_token, companies(name, trade_name, email)")
    .order("week_start", { ascending: false })
    .limit(1);
  if (reportId) q = q.eq("id", reportId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const row = (data || [])[0] as unknown as DeliveryRow | undefined;
  if (!row) throw new Error("Nenhum relatório gerado ainda.");
  const client = row.companies?.trade_name || row.companies?.name || "Cliente";
  const mail = renderEmail({
    kind: normalizeReportKind(row.metrics?.kind),
    clientName: client,
    weekStart: row.week_start,
    weekEnd: row.week_end,
    summary: row.summary,
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    nextSteps: Array.isArray(row.next_steps) ? row.next_steps : [],
    shareToken: row.share_token,
    metrics: row.metrics || {},
  });
  await sendEmail({ to: owner, ...mail, subject: `[TESTE] ${mail.subject}` });
  return { to: owner, client };
}

/** Follow-up de teste: a Alien Max escreve agora, para um cliente pausado, e envia só para a Alien. Nada é gravado. */
export async function sendTestFollowUp(supabase: SupabaseClient): Promise<{ to: string; client: string }> {
  const owner = (process.env.REPORTS_REPLY_TO || "").trim();
  if (!EMAIL_RE.test(owner)) throw new Error("Falta REPORTS_REPLY_TO no Vercel (o e-mail que recebe o teste).");
  const { data, error } = await supabase
    .from("companies")
    .select("name, trade_name, segment")
    .eq("service_status", "Pausado")
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  const c = (data || [])[0] as { name: string; trade_name: string | null; segment: string | null } | undefined;
  if (!c) throw new Error("Nenhum cliente marcado como Pausado. Marque em Clientes → Editar dados → Situação do serviço.");
  const client = c.trade_name || c.name;
  const { writeFollowUp } = await import("./weeklyReport");
  const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const f = await writeFollowUp({ name: client, segment: c.segment }, today, []);
  const mail = renderEmail({
    kind: "followup",
    clientName: client,
    weekStart: today,
    weekEnd: today,
    summary: f.message,
    highlights: [],
    nextSteps: [],
    shareToken: "",
    metrics: { followupSubject: f.subject },
  });
  await sendEmail({ to: owner, ...mail, subject: `[TESTE] ${mail.subject}` });
  return { to: owner, client };
}

/** Aviso interno para a equipe (REPORTS_REPLY_TO). Não lança erro: avisos não podem travar o fluxo. */
export async function notifyTeam(subject: string, text: string, link?: string): Promise<boolean> {
  const owner = (process.env.REPORTS_REPLY_TO || "").trim();
  if (!emailConfigured() || !EMAIL_RE.test(owner)) return false;
  try {
    await sendEmail({
      to: owner,
      subject,
      text: link ? `${text}\n\n${link}` : text,
      html: layout(
        subject,
        `<p style="${S.p};white-space:pre-line">${esc(text)}</p>${
          link ? `<p style="margin:6px 0 10px"><a href="${link}" style="${S.button}">Abrir no Alien OS</a></p>` : ""
        }`
      ),
    });
    return true;
  } catch {
    return false;
  }
}
