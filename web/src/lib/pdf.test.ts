import { getDocument } from "pdfjs-dist";
import { expect, it, vi } from "vitest";
import { readStatement } from "./pdf";

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: vi.fn(),
}));

const file = { arrayBuffer: async () => new ArrayBuffer(0) } as File;
const text = (str: string, x: number, y: number) => ({
  str,
  transform: [1, 0, 0, 1, x, y],
});

function load(pages: object[][]) {
  vi.mocked(getDocument).mockReturnValue({
    promise: Promise.resolve({
      numPages: pages.length,
      getPage: async (p: number) => ({
        getTextContent: async () => ({ items: pages[p - 1] }),
      }),
    }),
    destroy: vi.fn(),
  } as never);
}

it("parses trimmed text items per page and reports an empty page", async () => {
  load([
    [
      { type: "beginMarkedContent" },
      text("2026-01-05", 10, 740),
      text(" Coffee ", 20, 740),
      text(" ", 50, 740),
      text("4.50", 90, 740),
    ],
    [],
  ]);

  expect(await readStatement(file)).toEqual({
    rows: [{ date: "2026-01-05", name: "Coffee", amountCents: 450n, page: 1 }],
    ignored: [{ page: 2, text: "no text" }],
  });
});

it("rejects password-protected PDFs", async () => {
  vi.mocked(getDocument).mockImplementation(
    () => ({ promise: Promise.reject({ name: "PasswordException" }) }) as never,
  );

  await expect(readStatement(file)).rejects.toThrow(
    "Password-protected PDFs aren't supported. Download an unprotected statement.",
  );
});

it("rethrows other load errors unchanged", async () => {
  const error = new Error("Invalid PDF structure.");
  vi.mocked(getDocument).mockImplementation(
    () => ({ promise: Promise.reject(error) }) as never,
  );

  await expect(readStatement(file)).rejects.toBe(error);
});

it("rejects PDFs without any non-blank text", async () => {
  load([[text(" ", 10, 740)], []]);

  await expect(readStatement(file)).rejects.toThrow(
    "This PDF has no text layer (scanned?). OCR isn't supported.",
  );
});
