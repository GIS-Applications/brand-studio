import { useCallback, useEffect, useState } from "react";
import { useToast } from "../components/ui.tsx";
import { ApiError, studio } from "./api.ts";
import type { Staff } from "./types.ts";

export function describeError(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return "Une erreur inattendue est survenue.";
}

/** Exécute une action en affichant l'état « occupé » et les erreurs en notification. */
export function useBusy() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(key: string, fn: () => Promise<T>, success?: string | ((result: T) => string)): Promise<T | undefined> => {
      setBusy(key);
      try {
        const result = await fn();
        if (success) toast(typeof success === "function" ? success(result) : success, "success");
        return result;
      } catch (err) {
        toast(describeError(err), "error");
        return undefined;
      } finally {
        setBusy(null);
      }
    },
    [toast],
  );
  return { busy, run };
}

/** Liste du personnel (vue avec statut effectif calculé côté serveur). */
export function useStaffList() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchList = useCallback(
    () =>
      studio
        .staffList()
        .then((res) => {
          setStaff(res.staff);
          setError(null);
        })
        .catch((err) => setError(describeError(err)))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const reload = useCallback(async () => {
    setLoading(true);
    await fetchList();
  }, [fetchList]);

  const upsert = useCallback((row: Staff) => {
    setStaff((list) => {
      const others = list.filter((s) => s.id !== row.id);
      return [...others, row].sort((a, b) => a.nom_complet.localeCompare(b.nom_complet, "fr"));
    });
  }, []);

  return { staff, loading, error, reload, upsert };
}
