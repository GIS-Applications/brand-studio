// Exports d'impression : rendu hors écran à taille fixe (indépendant de l'écran
// et du zoom de l'aperçu), rastérisation à la résolution demandée (300 DPI par
// défaut), PNG avec métadonnées pHYs, PDF aux dimensions exactes en millimètres.

import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { setPngDpi } from "./png.ts";

export const PRINT_DPI = 300;

export interface PrintFormat {
  /** Dimensions physiques du document. */
  widthMm: number;
  heightMm: number;
  /** Dimensions CSS (px) du gabarit React rendu. */
  cssWidth: number;
  cssHeight: number;
}

export function mmToPx(mm: number, dpi = PRINT_DPI): number {
  return Math.round((mm / 25.4) * dpi);
}

/** Taille exacte en pixels d'un format à une résolution donnée. */
export function targetPixels(format: Pick<PrintFormat, "widthMm" | "heightMm">, dpi = PRINT_DPI) {
  return { width: mmToPx(format.widthMm, dpi), height: mmToPx(format.heightMm, dpi) };
}

const FONT_FACES = [
  "400 16px Inter",
  "500 16px Inter",
  "600 16px Inter",
  "700 16px Inter",
  "600 16px Montserrat",
  "700 16px Montserrat",
  "800 16px Montserrat",
  "900 16px Montserrat",
];

async function ensureFonts(): Promise<void> {
  if (!("fonts" in document)) return;
  await Promise.all(FONT_FACES.map((f) => document.fonts.load(f).catch(() => undefined)));
  await document.fonts.ready;
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** Monte un gabarit hors écran, attend polices et images, et renvoie son élément. */
export async function renderOffscreen(node: ReactNode, cssWidth: number, cssHeight: number) {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {
    position: "fixed",
    left: "-20000px",
    top: "0px",
    width: `${cssWidth}px`,
    height: `${cssHeight}px`,
    overflow: "hidden",
    pointerEvents: "none",
  });
  document.body.appendChild(host);
  const root = createRoot(host);
  flushSync(() => root.render(node));
  await ensureFonts();
  await Promise.all([...host.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined)));
  await nextFrame();
  await nextFrame();
  const el = host.firstElementChild as HTMLElement | null;
  if (!el) {
    root.unmount();
    host.remove();
    throw new Error("Gabarit vide.");
  }
  return {
    el,
    dispose: () => {
      root.unmount();
      host.remove();
    },
  };
}

/** Rastérise un gabarit à la taille physique exacte du format. */
export async function rasterize(node: ReactNode, format: PrintFormat, dpi = PRINT_DPI): Promise<HTMLCanvasElement> {
  const target = targetPixels(format, dpi);
  const { el, dispose } = await renderOffscreen(node, format.cssWidth, format.cssHeight);
  try {
    const { default: html2canvas } = await import("html2canvas");
    const raw = await html2canvas(el, {
      scale: target.width / format.cssWidth,
      width: format.cssWidth,
      height: format.cssHeight,
      windowWidth: format.cssWidth,
      windowHeight: format.cssHeight,
      backgroundColor: "#FFFFFF",
      logging: false,
      useCORS: false,
      allowTaint: false,
    });
    if (raw.width === target.width && raw.height === target.height) return raw;
    // Arrondi d'html2canvas : on ramène au pixel près sur la taille cible.
    const exact = document.createElement("canvas");
    exact.width = target.width;
    exact.height = target.height;
    const ctx = exact.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(raw, 0, 0, target.width, target.height);
    return exact;
  } finally {
    dispose();
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function canvasToPng(canvas: HTMLCanvasElement, dpi = PRINT_DPI): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Encodage PNG impossible.");
  const bytes = setPngDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
  return new Blob([bytes as BlobPart], { type: "image/png" });
}

export async function downloadPng(canvas: HTMLCanvasElement, filename: string, dpi = PRINT_DPI) {
  downloadBlob(await canvasToPng(canvas, dpi), filename);
}

export interface PdfPage {
  canvas: HTMLCanvasElement;
  widthMm: number;
  heightMm: number;
}

async function newPdf(widthMm: number, heightMm: number, title: string) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({
    unit: "mm",
    format: [widthMm, heightMm],
    orientation: widthMm > heightMm ? "landscape" : "portrait",
    compress: true,
  });
  pdf.setProperties({ title, creator: "GIS Brand & Print Studio", author: "General Investment Services" });
  return pdf;
}

/** PDF d'une ou plusieurs pages, chaque page aux dimensions exactes de son image. */
export async function downloadPdf(pages: PdfPage[], filename: string, title = filename): Promise<void> {
  if (pages.length === 0) throw new Error("Aucune page à exporter.");
  const [first] = pages;
  const pdf = await newPdf(first.widthMm, first.heightMm, title);
  pages.forEach((p, i) => {
    if (i > 0) pdf.addPage([p.widthMm, p.heightMm], p.widthMm > p.heightMm ? "landscape" : "portrait");
    pdf.addImage(p.canvas, "PNG", 0, 0, p.widthMm, p.heightMm, undefined, "FAST");
  });
  pdf.save(filename);
}

// ---------------------------------------------------------------------------
// Planche A4 de badges CR80 (8 cartes, traits de coupe, verso miroir)
// ---------------------------------------------------------------------------

export const A4 = { widthMm: 210, heightMm: 297 } as const;
export const CR80 = { widthMm: 85.6, heightMm: 54 } as const;
export const SHEET_GAP_MM = 8;
export const SHEET_COLUMNS = 2;
export const SHEET_ROWS = 4;
export const SHEET_CAPACITY = SHEET_COLUMNS * SHEET_ROWS;

export interface CardSlot {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Positions (mm) des cartes sur la planche, centrées sur l'A4.
 * mirror = true pour le verso : colonnes inversées (recto-verso bord long).
 */
export function sheetLayout(count: number, mirror = false): CardSlot[] {
  const n = Math.min(Math.max(count, 0), SHEET_CAPACITY);
  const gridW = SHEET_COLUMNS * CR80.widthMm + (SHEET_COLUMNS - 1) * SHEET_GAP_MM;
  const gridH = SHEET_ROWS * CR80.heightMm + (SHEET_ROWS - 1) * SHEET_GAP_MM;
  const left = (A4.widthMm - gridW) / 2;
  const top = (A4.heightMm - gridH) / 2;
  const slots: CardSlot[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / SHEET_COLUMNS);
    let col = i % SHEET_COLUMNS;
    if (mirror) col = SHEET_COLUMNS - 1 - col;
    slots.push({
      x: round2(left + col * (CR80.widthMm + SHEET_GAP_MM)),
      y: round2(top + row * (CR80.heightMm + SHEET_GAP_MM)),
      width: CR80.widthMm,
      height: CR80.heightMm,
    });
  }
  return slots;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Traits de coupe (segments en mm) autour d'une carte, hors de la zone imprimée. */
export function cropMarks(slot: CardSlot, length = 3, offset = 1): [number, number, number, number][] {
  const { x, y, width: w, height: h } = slot;
  const r = x + w;
  const b = y + h;
  return [
    [x - offset - length, y, x - offset, y],
    [x, y - offset - length, x, y - offset],
    [r + offset, y, r + offset + length, y],
    [r, y - offset - length, r, y - offset],
    [x - offset - length, b, x - offset, b],
    [x, b + offset, x, b + offset + length],
    [r + offset, b, r + offset + length, b],
    [r, b + offset, r, b + offset + length],
  ];
}

/** PDF A4 : page 1 rectos, page 2 versos en miroir, cartes au format réel. */
export async function downloadBadgeSheet(
  cards: { front: HTMLCanvasElement; back: HTMLCanvasElement }[],
  filename: string,
): Promise<void> {
  const pdf = await newPdf(A4.widthMm, A4.heightMm, "Planche de badges GIS");
  const draw = (side: "front" | "back", mirror: boolean) => {
    const slots = sheetLayout(cards.length, mirror);
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(0.1);
    slots.forEach((slot, i) => {
      pdf.addImage(cards[i][side], "PNG", slot.x, slot.y, slot.width, slot.height, undefined, "FAST");
      for (const [x1, y1, x2, y2] of cropMarks(slot)) pdf.line(x1, y1, x2, y2);
    });
    pdf.setFontSize(7);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      `GIS — Planche CR80 ${side === "front" ? "RECTO" : "VERSO (miroir, recto-verso bord long)"} — imprimer à 100 %, sans mise à l'échelle`,
      A4.widthMm / 2,
      A4.heightMm - 6,
      { align: "center" },
    );
  };
  draw("front", false);
  pdf.addPage([A4.widthMm, A4.heightMm], "portrait");
  draw("back", true);
  pdf.save(filename);
}
