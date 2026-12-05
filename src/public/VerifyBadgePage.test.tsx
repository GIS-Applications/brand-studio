import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import VerifyBadgePage from "./VerifyBadgePage.tsx";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/verifier/badge/:matricule" element={<VerifyBadgePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const valid = {
  status: "VALIDE",
  checked_at: "2026-12-05T10:00:00Z",
  agent: { matricule: "GIS-2026-001", nom_complet: "Jean Mukendi", poste: "Technicien", departement: "Opérations", date_expiration: "2027-12-05", photo_url: null },
};

afterEach(() => vi.unstubAllGlobals());

describe("portail public de vérification de badge", () => {
  it("interroge le serveur et affiche le résultat", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(valid), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/verifier/badge/gis-2026-001");
    expect(await screen.findByText(/badge authentique/i)).toBeInTheDocument();
    expect(screen.getByText("Jean Mukendi")).toBeInTheDocument();
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe("/functions/v1/verify-badge");
    expect(url.searchParams.get("matricule")).toBe("GIS-2026-001");
  });

  it("n'affiche jamais « valide » si le serveur est injoignable, et permet de réessayer", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(new Response(JSON.stringify(valid), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/verifier/badge/GIS-2026-001");
    expect(await screen.findByText("Vérification impossible")).toBeInTheDocument();
    expect(screen.queryByText(/badge authentique/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByText(/badge authentique/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refuse un matricule mal formé sans appel réseau", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/verifier/badge/%3Cimg%3E");
    expect(screen.getByText("Matricule invalide")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
