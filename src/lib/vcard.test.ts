import { describe, expect, it } from "vitest";
import { buildVCard, escapeVCardText } from "./vcard.ts";

describe("vCard", () => {
  it("échappe ; , \\ et retire sauts de ligne et caractères de contrôle", () => {
    expect(escapeVCardText("A;B,C\\D")).toBe("A\\;B\\,C\\\\D");
    expect(escapeVCardText("Nom\r\nEND:VCARD\nBEGIN:VCARD")).toBe("Nom END:VCARD BEGIN:VCARD");
    expect(escapeVCardText("a\u0000b\u0007c")).toBe("abc");
  });

  it("ne permet pas d'injecter une propriété supplémentaire", () => {
    const card = buildVCard({ name: "Jean\nTEL:+999", title: "DG;\r\nURL:https://evil.test", email: "jean@gis.cd" });
    const lines = card.split("\r\n");
    expect(lines[0]).toBe("BEGIN:VCARD");
    expect(lines.at(-1)).toBe("END:VCARD");
    expect(lines.filter((l) => l.startsWith("TEL"))).toHaveLength(0);
    expect(lines.filter((l) => l.startsWith("URL"))).toHaveLength(0);
    expect(lines).toContain("FN:Jean TEL:+999");
    expect(lines).toContain("TITLE:DG\\; URL:https://evil.test");
  });

  it("filtre téléphone, e-mail et site", () => {
    const card = buildVCard({ name: "A", phone: "+243 81<x>", email: "pas-un-mail", web: "javascript:alert(1)" });
    expect(card).toContain("TEL;TYPE=CELL,VOICE:+243 81");
    expect(card).not.toContain("EMAIL");
    expect(card).not.toContain("URL");
    expect(buildVCard({ name: "A", web: "gis-rdc.com" })).toContain("URL:https://gis-rdc.com");
  });
});
