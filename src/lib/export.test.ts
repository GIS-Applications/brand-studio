import { describe, expect, it } from "vitest";
import { A4, CR80, cropMarks, mmToPx, SHEET_CAPACITY, sheetLayout, targetPixels } from "./export.ts";
import { FORMATS, WHATSAPP_DPI } from "../templates/brand.ts";

describe("dimensions d'export 300 DPI", () => {
  it("convertit les millimètres en pixels à 300 DPI", () => {
    expect(mmToPx(25.4)).toBe(300);
    expect(targetPixels(CR80)).toEqual({ width: 1011, height: 638 });
    expect(targetPixels(A4)).toEqual({ width: 2480, height: 3508 });
  });

  it("produit le visuel WhatsApp en 1080 × 1080 px", () => {
    expect(targetPixels(FORMATS.whatsapp, WHATSAPP_DPI)).toEqual({ width: 1080, height: 1080 });
  });

  it("garde des gabarits aux proportions du format physique", () => {
    for (const f of Object.values(FORMATS)) {
      expect(f.cssWidth / f.cssHeight).toBeCloseTo(f.widthMm / f.heightMm, 1);
    }
  });
});

describe("planche A4 de badges CR80", () => {
  it("place 8 cartes au plus, centrées et sans chevauchement", () => {
    const slots = sheetLayout(12);
    expect(slots).toHaveLength(SHEET_CAPACITY);
    for (const s of slots) {
      expect(s.x).toBeGreaterThanOrEqual(5);
      expect(s.y).toBeGreaterThanOrEqual(5);
      expect(s.x + s.width).toBeLessThanOrEqual(A4.widthMm - 5);
      expect(s.y + s.height).toBeLessThanOrEqual(A4.heightMm - 5);
    }
    const left = slots[0].x;
    const right = A4.widthMm - (slots[1].x + slots[1].width);
    expect(left).toBeCloseTo(right, 1);
    expect(slots[1].x - (slots[0].x + slots[0].width)).toBeCloseTo(8, 5);
  });

  it("met le verso en miroir (colonnes inversées, mêmes lignes)", () => {
    const front = sheetLayout(3);
    const back = sheetLayout(3, true);
    expect(back[0].x).toBe(front[1].x);
    expect(back[1].x).toBe(front[0].x);
    expect(back.map((s) => s.y)).toEqual(front.map((s) => s.y));
  });

  it("dessine les traits de coupe hors de la carte", () => {
    const [slot] = sheetLayout(1);
    for (const [x1, y1, x2, y2] of cropMarks(slot)) {
      const insideX = (x: number) => x > slot.x && x < slot.x + slot.width;
      const insideY = (y: number) => y > slot.y && y < slot.y + slot.height;
      expect(insideX(x1) && insideY(y1)).toBe(false);
      expect(insideX(x2) && insideY(y2)).toBe(false);
    }
  });
});
