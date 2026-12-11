"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Modal, Field, fieldClass, SmallButton } from "@/components/central/ui";
import { clientProfileRepository } from "@/lib/repositories/clientProfileRepository";

type Client = { id: string; name: string; email: string };

const MAX_PDF = 4 * 1024 * 1024;

function monthLabel() {
  const s = new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function defaultBody(client: string) {
  return `Olá!

Segue em anexo o relatório do site da ${client}, com os números do período.

Qualquer dúvida, é só responder este e-mail.

Equipe Alien Marketing Inteligente`;
}

/** Envio do relatório do site (PDF anexado) para o e-mail cadastrado do cliente, com prévia antes de enviar. */
export function SiteReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<"preview" | "send" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open || clients) return;
    clientProfileRepository
      .listWithEmail()
      .then(setClients)
      .catch((err) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, [open, clients]);

  const client = useMemo(() => clients?.find((c) => c.id === companyId) ?? null, [clients, companyId]);

  const pickClient = (id: string) => {
    setCompanyId(id);
    const c = clients?.find((x) => x.id === id);
    if (c) {
      if (!subject) setSubject(`Relatório do site ${c.name} · ${monthLabel()}`);
      if (!body) setBody(defaultBody(c.name));
    }
    setPreview(null);
    setConfirming(false);
  };

  const fileError = file && (file.size > MAX_PDF ? "O PDF passa de 4 MB." : !/\.pdf$/i.test(file.name) ? "Escolha um arquivo .pdf." : null);

  const doPreview = async () => {
    setBusy("preview");
    setNotice(null);
    setConfirming(false);
    try {
      const res = await fetch("/api/relatorios/site/previa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientName: client?.name, subject, body, attachmentName: file?.name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
      setPreview(data.html);
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  };

  const doSend = async () => {
    if (!confirming) return setConfirming(true);
    setBusy("send");
    setNotice(null);
    try {
      const fd = new FormData();
      fd.set("companyId", companyId);
      fd.set("subject", subject);
      fd.set("body", body);
      if (file) fd.set("pdf", file);
      const res = await fetch("/api/relatorios/site/enviar", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
      setNotice({ ok: true, text: `Enviado para ${data.to}${data.cc ? ` com cópia para ${data.cc}` : ""}.` });
      setConfirming(false);
    } catch (err) {
      setNotice({ ok: false, text: `Não enviado: ${err instanceof Error ? err.message : String(err)}` });
      setConfirming(false);
    } finally {
      setBusy(null);
    }
  };

  const canPreview = !!client && !!subject.trim() && !!body.trim() && !fileError;
  const sizeLabel = file ? `${(file.size / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB` : "";

  return (
    <Modal open={open} title="Enviar relatório do site" onClose={onClose}>
      <div className="space-y-3">
        {loadError && <p className="text-[12px] text-danger">Não foi possível carregar os clientes: {loadError}</p>}
        <Field label="Cliente">
          <select value={companyId} onChange={(e) => pickClient(e.target.value)} className={fieldClass}>
            <option value="">{clients ? "Escolha o cliente" : "Carregando…"}</option>
            {(clients || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.email ? ` · ${c.email}` : " · sem e-mail"}
              </option>
            ))}
          </select>
        </Field>
        {client && !client.email && (
          <p className="text-[12px] text-danger">Este cliente não tem e-mail cadastrado. Cadastre em Clientes → Editar dados.</p>
        )}
        <Field label="Assunto">
          <input value={subject} onChange={(e) => { setSubject(e.target.value); setPreview(null); }} className={fieldClass} />
        </Field>
        <Field label="Texto do e-mail (linha em branco separa parágrafos; linhas com • viram lista)">
          <textarea value={body} onChange={(e) => { setBody(e.target.value); setPreview(null); }} rows={10} className={fieldClass} />
        </Field>
        <Field label="Relatório em PDF (até 4 MB)">
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }}
            className="text-[13px]"
          />
        </Field>
        {fileError && <p className="text-[12px] text-danger">{fileError}</p>}

        <div className="flex flex-wrap gap-2 pt-1">
          <SmallButton onClick={doPreview} disabled={!canPreview || !!busy}>
            {busy === "preview" ? "Gerando prévia…" : "Ver prévia"}
          </SmallButton>
          <SmallButton variant="primary" onClick={doSend} disabled={!preview || !client?.email || !!busy}>
            {busy === "send" ? "Enviando…" : confirming ? "Confirmar envio" : "Enviar para o cliente"}
          </SmallButton>
          {confirming && <SmallButton onClick={() => setConfirming(false)}>Cancelar</SmallButton>}
        </div>
        {notice && <p className={`text-[12.5px] ${notice.ok ? "text-accent" : "text-danger"}`}>{notice.text}</p>}

        {preview && client && (
          <div className="rounded-lg border border-line-soft overflow-hidden">
            <div className="px-3 py-2 text-[12px] text-muted bg-raised space-y-0.5">
              <div><b>Para:</b> {client.email || "—"} · <b>Cópia:</b> alientrafego@gmail.com</div>
              <div><b>Assunto:</b> {subject}</div>
              <div><b>Anexo:</b> {file ? `${file.name} (${sizeLabel})` : "nenhum"}</div>
            </div>
            <iframe title="Prévia do e-mail" srcDoc={preview} className="w-full h-[520px] bg-white" sandbox="" />
          </div>
        )}
      </div>
    </Modal>
  );
}
