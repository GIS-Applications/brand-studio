import { describe, expect, it } from "vitest";
import { crc32, dpiToPpm, readPngDpi, setPngDpi } from "./png.ts";

// PNG 1×1 minimal (IHDR + IDAT + IEND).
const PNG_1PX = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

describe("métadonnées PNG pHYs", () => {
  it("calcule le CRC-32 standard", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("convertit 300 DPI en 11811 pixels par mètre", () => {
    expect(dpiToPpm(300)).toBe(11811);
  });

  it("insère pHYs juste après IHDR avec un CRC valide", () => {
    expect(readPngDpi(PNG_1PX)).toBeNull();
    const out = setPngDpi(PNG_1PX, 300);
    expect(readPngDpi(out)).toBe(300);
    expect(out.length).toBe(PNG_1PX.length + 21);
    const type = String.fromCharCode(...out.subarray(33 + 4, 33 + 8));
    expect(type).toBe("pHYs");
    const view = new DataView(out.buffer);
    expect(view.getUint32(33 + 17)).toBe(crc32(out.subarray(33 + 4, 33 + 17)));
  });

  it("remplace un pHYs existant au lieu d'en ajouter un second", () => {
    const twice = setPngDpi(setPngDpi(PNG_1PX, 72), 300);
    expect(readPngDpi(twice)).toBe(300);
    expect(twice.length).toBe(PNG_1PX.length + 21);
  });

  it("refuse un fichier qui n'est pas un PNG", () => {
    expect(() => setPngDpi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), 300)).toThrow();
  });
});
