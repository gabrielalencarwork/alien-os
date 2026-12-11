"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Field, fieldClass, SmallButton } from "@/components/central/ui";
import { clientProfileRepository } from "@/lib/repositories/clientProfileRepository";
import { loadPdf, type LoadedPdf } from "@/lib/pdf/renderPages";

type Client = { id: string; name: string; email: string };

const MAX_TOTAL = 4 * 1024 * 1024; // PDF + imagens (limite de envio da Vercel)
const MAX_IMAGES = 4;
const MAX_THUMBS = 20;
const IMAGE_WIDTH = 1088; // 2x a largura do e-mail (544px), nítido em celular e Retina

function blobToDataUrl(b: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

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

function defaultInvoiceBody(client: string) {
  return `Olá!

Segue em anexo a fatura de ${monthLabel().toLowerCase()} referente aos serviços da Alien para a ${client}.

O pagamento pode ser feito por Pix, pelo QR Code ou pelo código copia e cola que estão na fatura. Depois de pagar, é só enviar o comprovante pelo WhatsApp (31) 98470-6088.

Qualquer dúvida, é só responder este e-mail.

Equipe Alien Marketing Inteligente`;
}

type Kind = "relatorio" | "fatura";
const KIND_TEXT: Record<Kind, { subject: (c: string) => string; body: (c: string) => string }> = {
  relatorio: { subject: (c) => `Relatório do site ${c} · ${monthLabel()}`, body: defaultBody },
  fatura: { subject: (c) => `Fatura Alien · ${c} · ${monthLabel()}`, body: defaultInvoiceBody },
};

/** Envio do relatório do site (PDF anexado) para o e-mail cadastrado do cliente, com prévia antes de enviar. */
export function SiteReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState("");
  const [kind, setKind] = useState<Kind>("relatorio");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<"preview" | "send" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [thumbs, setThumbs] = useState<{ page: number; url: string }[]>([]);
  const [numPages, setNumPages] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [pdfState, setPdfState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [pdfError, setPdfError] = useState<string | null>(null);
  const pdfRef = useRef<LoadedPdf | null>(null);
  const imagesRef = useRef<Map<number, Blob>>(new Map());
  const thumbUrlsRef = useRef<string[]>([]);

  const resetPdf = () => {
    pdfRef.current?.destroy();
    pdfRef.current = null;
    imagesRef.current = new Map();
    thumbUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    thumbUrlsRef.current = [];
    setThumbs([]);
    setNumPages(0);
    setSelected([]);
    setPdfError(null);
  };

  const loadSeq = useRef(0);
  useEffect(() => () => resetPdf(), []);

  const pickFile = async (f: File | null) => {
    setFile(f);
    setPreview(null);
    setConfirming(false);
    resetPdf();
    if (!f || !/\.pdf$/i.test(f.name)) {
      loadSeq.current++;
      return setPdfState("idle");
    }
    setPdfState("loading");
    const seq = ++loadSeq.current;
    try {
      const doc = await loadPdf(f);
      if (seq !== loadSeq.current) return doc.destroy(); // outro arquivo foi escolhido no meio
      pdfRef.current = doc;
      setNumPages(doc.numPages);
      // Nenhuma página vai no corpo por padrão: quem envia escolhe clicando nas miniaturas.
      const list: { page: number; url: string }[] = [];
      for (let n = 1; n <= Math.min(doc.numPages, MAX_THUMBS); n++) {
        const blob = await doc.renderPage(n, 240, 0.7);
        if (seq !== loadSeq.current) return;
        const url = URL.createObjectURL(blob);
        thumbUrlsRef.current.push(url);
        list.push({ page: n, url });
        setThumbs([...list]);
      }
      setPdfState("ready");
    } catch (err) {
      if (seq !== loadSeq.current) return;
      setPdfState("error");
      setPdfError(err instanceof Error ? err.message : String(err));
    }
  };

  const togglePage = (n: number) => {
    setPreview(null);
    setConfirming(false);
    setSelected((cur) =>
      cur.includes(n) ? cur.filter((x) => x !== n) : cur.length >= MAX_IMAGES ? cur : [...cur, n].sort((a, b) => a - b)
    );
  };

  /** Gera (uma vez) a imagem de cada página escolhida, na ordem do PDF. */
  const pageImages = async () => {
    const doc = pdfRef.current;
    if (!doc) return [];
    const out: { page: number; blob: Blob }[] = [];
    for (const n of selected) {
      let blob = imagesRef.current.get(n);
      if (!blob) {
        blob = await doc.renderPage(n, IMAGE_WIDTH, 0.82);
        imagesRef.current.set(n, blob);
      }
      out.push({ page: n, blob });
    }
    return out;
  };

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
      if (!subject) setSubject(KIND_TEXT[kind].subject(c.name));
      if (!body) setBody(KIND_TEXT[kind].body(c.name));
    }
    setPreview(null);
    setConfirming(false);
  };

  /** Troca o tipo de e-mail; o assunto e o texto padrão do tipo anterior são trocados pelos do novo. */
  const pickKind = (k: Kind) => {
    if (client) {
      if (!subject || subject === KIND_TEXT[kind].subject(client.name)) setSubject(KIND_TEXT[k].subject(client.name));
      if (!body || body === KIND_TEXT[kind].body(client.name)) setBody(KIND_TEXT[k].body(client.name));
    }
    setKind(k);
    setPreview(null);
    setConfirming(false);
  };

  const fileError = file && (file.size > MAX_TOTAL ? "O PDF passa de 4 MB." : !/\.pdf$/i.test(file.name) ? "Escolha um arquivo .pdf." : null);

  const doPreview = async () => {
    setBusy("preview");
    setNotice(null);
    setConfirming(false);
    try {
      const imgs = await pageImages();
      const res = await fetch("/api/relatorios/site/previa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: client?.name,
          subject,
          body,
          attachmentName: file?.name,
          kind,
          images: imgs.map((im, i) => ({ cid: `pagina-${i + 1}`, alt: `Página ${im.page} do relatório` })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
      let html = String(data.html);
      for (const [i, im] of imgs.entries()) html = html.split(`cid:pagina-${i + 1}"`).join(`${await blobToDataUrl(im.blob)}"`);
      const total = (file?.size || 0) + imgs.reduce((n, im) => n + im.blob.size, 0);
      if (total > MAX_TOTAL) throw new Error("PDF e imagens passam de 4 MB juntos. Escolha menos páginas.");
      setPreview(html);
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
      fd.set("kind", kind);
      if (file) fd.set("pdf", file);
      for (const [i, im] of (await pageImages()).entries()) fd.append("imagens", im.blob, `pagina-${i + 1}.jpg`);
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
    <Modal open={open} title="Enviar relatório ou fatura" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Tipo de e-mail">
          <select value={kind} onChange={(e) => pickKind(e.target.value === "fatura" ? "fatura" : "relatorio")} className={fieldClass}>
            <option value="relatorio">Relatório do site</option>
            <option value="fatura">Fatura</option>
          </select>
        </Field>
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
        <Field label="Texto do e-mail (linha em branco separa parágrafos; linhas com • viram lista; [imagens] marca onde entram as páginas)">
          <textarea value={body} onChange={(e) => { setBody(e.target.value); setPreview(null); }} rows={10} className={fieldClass} />
        </Field>
        <Field label={kind === "fatura" ? "Fatura em PDF (até 4 MB)" : "Relatório em PDF (até 4 MB)"}>
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => void pickFile(e.target.files?.[0] ?? null)}
            className="text-[13px]"
          />
        </Field>
        {fileError && <p className="text-[12px] text-danger">{fileError}</p>}
        {pdfState === "error" && <p className="text-[12px] text-danger">Não foi possível ler o PDF: {pdfError}</p>}
        {(pdfState === "loading" || thumbs.length > 0) && (
          <div className="space-y-1.5">
            <p className="text-[12px] text-muted">
              Opcional: clique nas páginas que devem aparecer como imagem no corpo do e-mail (até {MAX_IMAGES}). Elas entram onde estiver a linha{" "}
              <code>[imagens]</code> no texto; sem essa linha, depois do 2º parágrafo.
              {pdfState === "loading" && " Lendo o PDF…"}
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {thumbs.map((t) => {
                const on = selected.includes(t.page);
                return (
                  <button
                    key={t.page}
                    type="button"
                    onClick={() => togglePage(t.page)}
                    className={`shrink-0 rounded-md border-2 overflow-hidden text-left ${on ? "border-accent" : "border-line-soft opacity-70"}`}
                    title={on ? "Tirar do e-mail" : "Mostrar no e-mail"}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.url} alt={`Página ${t.page}`} width={120} className="block w-[120px] h-auto" />
                    <span className={`block px-1.5 py-0.5 text-[11px] ${on ? "text-accent font-semibold" : "text-muted"}`}>
                      {on ? "✓ " : ""}Pág. {t.page}
                    </span>
                  </button>
                );
              })}
            </div>
            {numPages > MAX_THUMBS && <p className="text-[11px] text-muted">Mostrando as {MAX_THUMBS} primeiras de {numPages} páginas.</p>}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <SmallButton onClick={doPreview} disabled={!canPreview || !!busy || pdfState === "loading"}>
            {busy === "preview" ? "Gerando prévia…" : "Ver prévia"}
          </SmallButton>
          <SmallButton variant="primary" onClick={doSend} disabled={!preview || !client?.email || !!busy || pdfState === "loading"}>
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
              <div><b>Imagens no texto:</b> {selected.length ? selected.map((n) => `pág. ${n}`).join(", ") : "nenhuma"}</div>
            </div>
            <iframe title="Prévia do e-mail" srcDoc={preview} className="w-full h-[520px] bg-white" sandbox="" />
          </div>
        )}
      </div>
    </Modal>
  );
}
