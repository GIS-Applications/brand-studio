import { describe, expect, it } from "vitest";
import { NAV, visibleNav } from "./nav.tsx";

describe("menu selon le rôle", () => {
  it("masque Paramètres et Journal d'audit pour un opérateur", () => {
    const routes = visibleNav(false).map((n) => n.to);
    expect(routes).not.toContain("/parametres");
    expect(routes).not.toContain("/audit");
    expect(routes).toContain("/badge");
    expect(routes).toContain("/agents");
  });
  it("affiche tout le menu à la Direction", () => {
    expect(visibleNav(true)).toHaveLength(NAV.length);
  });
});
