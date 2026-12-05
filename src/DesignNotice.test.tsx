import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DesignNotice } from "./DesignNotice.tsx";

describe("DesignNotice", () => {
  it("annonce la plateforme en conception, sans aucun accès", () => {
    render(<DesignNotice />);
    expect(screen.getByRole("heading", { name: "Brand & Print Studio" })).toBeInTheDocument();
    expect(screen.getByText("En conception")).toBeInTheDocument();
    expect(screen.getByText(/Aucun accès n'est ouvert/)).toBeInTheDocument();
    // Ni connexion, ni lien, ni formulaire.
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
