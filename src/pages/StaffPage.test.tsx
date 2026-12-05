import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, studio } from "../lib/api.ts";
import type { DirectoryPerson, Staff } from "../lib/types.ts";
import { ToastProvider } from "../components/ui.tsx";
import { DEFAULT_BRAND } from "../templates/brand.ts";
import StaffPage from "./StaffPage.tsx";

vi.mock("../lib/api.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api.ts")>();
  return { ...actual, studio: { staffList: vi.fn(), staffSave: vi.fn(), staffSetStatus: vi.fn(), directoryList: vi.fn() } };
});
vi.mock("../session/SessionProvider.tsx", () => ({
  useSession: () => ({ isDirection: true, brand: DEFAULT_BRAND }),
}));

const api = vi.mocked(studio);

const agent = (over: Partial<Staff> = {}): Staff => ({
  id: "s1",
  matricule: "GIS-2026-001",
  nom_complet: "Jean Mukendi",
  poste: "Technicien",
  departement: "Opérations",
  telephone: null,
  email: null,
  photo_url: null,
  statut: "ACTIF",
  statut_effectif: "ACTIF",
  date_expiration: "2027-12-05",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  connect_user_id: null,
  ...over,
});

const ALICE: DirectoryPerson = { id: "11111111-1111-4111-8111-111111111111", full_name: "Alice Mbuyi", job_title: "Superviseure", email: "alice@gis.cd", already_badged: false, matricule: null };
const BOB: DirectoryPerson = { id: "22222222-2222-4222-8222-222222222222", full_name: "Bob Kasongo", job_title: "Chef d'équipe", email: "bob@gis.cd", already_badged: true, matricule: "GIS-2026-007" };

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <StaffPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

async function openConnectPicker() {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText("Jean Mukendi");
  await user.click(screen.getByRole("button", { name: "+ Nouvel agent" }));
  await user.click(screen.getByRole("button", { name: /Choisir dans GIS Connect/ }));
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.staffList.mockResolvedValue({ staff: [agent({ connect_user_id: "33333333-3333-4333-8333-333333333333" })] });
});

describe("Nouvel agent depuis GIS Connect", () => {
  it("affiche la mention GIS Connect pour un agent lié", async () => {
    renderPage();
    const row = (await screen.findByText("Jean Mukendi")).closest("tr")!;
    expect(within(row).getByText("GIS Connect")).toBeInTheDocument();
  });

  it("liste l'annuaire ; une personne déjà badgée est grisée avec son matricule", async () => {
    api.directoryList.mockResolvedValue({ people: [ALICE, BOB] });
    await openConnectPicker();
    const alice = await screen.findByRole("button", { name: /Alice Mbuyi/ });
    expect(alice).toBeEnabled();
    expect(within(alice).getByText(/Superviseure · alice@gis.cd/)).toBeInTheDocument();
    const bob = screen.getByRole("button", { name: /Bob Kasongo/ });
    expect(bob).toBeDisabled();
    expect(within(bob).getByText("GIS-2026-007")).toBeInTheDocument();
  });

  it("recherche avec anti-rebond", async () => {
    api.directoryList.mockResolvedValue({ people: [ALICE] });
    const user = await openConnectPicker();
    await screen.findByRole("button", { name: /Alice Mbuyi/ });
    await user.type(screen.getByLabelText("Rechercher dans GIS Connect"), "ali");
    await waitFor(() => expect(api.directoryList).toHaveBeenLastCalledWith("ali"));
    // Une seule requête pour la saisie complète, pas une par caractère.
    expect(api.directoryList.mock.calls.map((c) => c[0])).toEqual([undefined, "ali"]);
  });

  it("préremplit la fiche puis envoie le lien à la création", async () => {
    api.directoryList.mockResolvedValue({ people: [ALICE] });
    api.staffSave.mockResolvedValue({ staff: agent({ id: "s2", matricule: "GIS-2026-010", nom_complet: "Alice Mbuyi", connect_user_id: ALICE.id }), created: true });
    const user = await openConnectPicker();
    await user.click(await screen.findByRole("button", { name: /Alice Mbuyi/ }));

    expect(screen.getByLabelText("Nom, post-nom & prénom *")).toHaveValue("Alice Mbuyi");
    expect(screen.getByLabelText("Fonction *")).toHaveValue("Superviseure");
    expect(screen.getByLabelText("E-mail")).toHaveValue("alice@gis.cd");
    expect(screen.getByText("Lié à GIS Connect")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Fonction *"));
    await user.type(screen.getByLabelText("Fonction *"), "Superviseure terrain");
    await user.type(screen.getByLabelText("Matricule *"), "gis-2026-010");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(api.staffSave).toHaveBeenCalledTimes(1));
    expect(api.staffSave.mock.calls[0][0]).toMatchObject({
      matricule: "GIS-2026-010",
      nom_complet: "Alice Mbuyi",
      poste: "Superviseure terrain",
      email: "alice@gis.cd",
      connect_user_id: ALICE.id,
    });
  });

  it("si Connect ne répond pas, propose la saisie manuelle", async () => {
    api.directoryList.mockRejectedValue(new ApiError("L'annuaire GIS Connect est indisponible. Utilisez la saisie manuelle.", 502, "CONNECT_UNAVAILABLE"));
    const user = await openConnectPicker();
    expect(await screen.findByText(/annuaire GIS Connect est indisponible/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Passer en saisie manuelle" }));
    expect(screen.getByLabelText("Nom, post-nom & prénom *")).toHaveValue("");
    expect(screen.queryByText("Lié à GIS Connect")).not.toBeInTheDocument();
  });

  it("annonce un annuaire vide", async () => {
    api.directoryList.mockResolvedValue({ people: [] });
    await openConnectPicker();
    expect(await screen.findByText(/Aucune personne active dans GIS Connect/)).toBeInTheDocument();
  });
});

describe("Nouvel agent en saisie manuelle", () => {
  it("n'envoie aucun lien et refuse un matricule déjà attribué", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Jean Mukendi");
    await user.click(screen.getByRole("button", { name: "+ Nouvel agent" }));
    await user.click(screen.getByRole("button", { name: /Saisie manuelle/ }));
    await user.type(screen.getByLabelText("Matricule *"), "GIS-2026-001");
    await user.type(screen.getByLabelText("Nom, post-nom & prénom *"), "Paul Ilunga");
    await user.type(screen.getByLabelText("Fonction *"), "Agent");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText(/déjà attribué à Jean Mukendi/)).toBeInTheDocument();
    expect(api.staffSave).not.toHaveBeenCalled();

    api.staffSave.mockResolvedValue({ staff: agent({ id: "s3", matricule: "GIS-2026-002" }), created: true });
    await user.clear(screen.getByLabelText("Matricule *"));
    await user.type(screen.getByLabelText("Matricule *"), "GIS-2026-002");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(api.staffSave).toHaveBeenCalledTimes(1));
    expect(api.staffSave.mock.calls[0][0].connect_user_id).toBeUndefined();
    expect(api.directoryList).not.toHaveBeenCalled();
  });
});
