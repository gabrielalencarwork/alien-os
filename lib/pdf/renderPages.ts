"use client";

/**
 * Lê um PDF no navegador (pdf.js) e transforma páginas em imagens JPEG.
 * Usado para mostrar páginas do relatório (números, gráficos) dentro do e-mail.
 * O worker fica em /public/pdfjs com a mesma versão do pacote pdfjs-dist (6.4.299).
 */
const WORKER_SRC = "/pdfjs/pdf.worker.6.4.299.min.mjs";

export type LoadedPdf = {
  numPages: number;
  /** Renderiza a página (1 = primeira) com a largura dada e devolve um JPEG. */
  renderPage: (page: number, width: number, quality?: number) => Promise<Blob>;
  destroy: () => void;
};

export async function loadPdf(file: File): Promise<LoadedPdf> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER_SRC;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  return {
    numPages: doc.numPages,
    async renderPage(n, width, quality = 0.85) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: width / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("O navegador não conseguiu desenhar a página do PDF.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Não foi possível gerar a imagem da página."))), "image/jpeg", quality)
      );
    },
    destroy: () => void task.destroy(),
  };
}
