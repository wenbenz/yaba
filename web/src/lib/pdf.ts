/// <reference types="vite/client" />
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { parseStatement, type Statement, type TextItem } from "./statement";

export async function readStatement(file: File): Promise<Statement> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const doc = await task.promise.catch((e: Error) => {
    if (e.name === "PasswordException") {
      throw new Error(
        "Password-protected PDFs aren't supported. Download an unprotected statement.",
      );
    }
    throw e;
  });
  const items: TextItem[] = [];
  for (let page = 1; page <= doc.numPages; page++) {
    const content = await (await doc.getPage(page)).getTextContent();
    for (const it of content.items) {
      if ("str" in it && it.str.trim()) {
        items.push({
          str: it.str.trim(),
          x: it.transform[4],
          y: it.transform[5],
          page,
        });
      }
    }
  }
  void task.destroy();
  if (!items.length) {
    throw new Error(
      "This PDF has no text layer (scanned?). OCR isn't supported.",
    );
  }
  return parseStatement(items, doc.numPages);
}
