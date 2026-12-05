import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { errorMessage, onAuthFailure, studio } from "../lib/api.ts";
import { connect, signInErrorMessage } from "../lib/auth.ts";
import { fetchImageAsDataUrl } from "../lib/image.ts";
import type { SessionUser, Settings } from "../lib/types.ts";
import { DEFAULT_BRAND, type Brand } from "../templates/brand.ts";

type Status = "loading" | "signed-out" | "ready";

interface SessionState {
  status: Status;
  user: SessionUser | null;
  settings: Settings | null;
  brand: Brand;
  /** Message affiché sur l'écran de connexion (session expirée, rôle refusé…). */
  notice: string | null;
}

interface SessionApi extends SessionState {
  isDirection: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  applySettings: (settings: Settings) => Promise<void>;
}

const SessionContext = createContext<SessionApi | null>(null);

const SIGNED_OUT: SessionState = { status: "signed-out", user: null, settings: null, brand: DEFAULT_BRAND, notice: null };

/** Visuels officiels convertis en data URL (exports non « teintés », pas d'URL tierce dans les gabarits). */
async function brandFromSettings(settings: Settings): Promise<Brand> {
  const [logo, cachet, signatureDg] = await Promise.all([
    fetchImageAsDataUrl(settings.logo_url),
    fetchImageAsDataUrl(settings.cachet_url),
    fetchImageAsDataUrl(settings.signature_dg_url),
  ]);
  return {
    logo,
    cachet,
    signatureDg,
    company: {
      telephones: settings.telephones,
      adresse: settings.adresse_siege,
      email: settings.email_officiel,
      site: settings.site_web,
      rccm: settings.rccm,
      id_nat: settings.id_nat,
      nif: settings.nif,
    },
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ ...SIGNED_OUT, status: "loading" });
  const noticeRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await studio.session();
      const brand = await brandFromSettings(res.settings);
      noticeRef.current = null;
      setState({ status: "ready", user: res.user, settings: res.settings, brand, notice: null });
    } catch (err) {
      noticeRef.current = errorMessage(err);
      await connect().auth.signOut();
      setState({ ...SIGNED_OUT, notice: noticeRef.current });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    connect()
      .auth.getSession()
      .then(({ data }) => {
        if (!alive) return;
        if (data.session) void load();
        else setState(SIGNED_OUT);
      })
      .catch(() => alive && setState(SIGNED_OUT));

    const { data: sub } = connect().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setState({ ...SIGNED_OUT, notice: noticeRef.current });
    });
    const off = onAuthFailure((err) => {
      noticeRef.current = err.message;
      void connect().auth.signOut();
      setState({ ...SIGNED_OUT, notice: err.message });
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
      off();
    };
  }, [load]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      noticeRef.current = null;
      const { error } = await connect().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(signInErrorMessage(error));
      setState((s) => ({ ...s, status: "loading", notice: null }));
      await load();
    },
    [load],
  );

  const signOut = useCallback(async () => {
    noticeRef.current = null;
    await connect().auth.signOut();
    setState(SIGNED_OUT);
  }, []);

  const applySettings = useCallback(async (settings: Settings) => {
    const brand = await brandFromSettings(settings);
    setState((s) => ({ ...s, settings, brand }));
  }, []);

  const value = useMemo<SessionApi>(
    () => ({ ...state, isDirection: state.user?.role === "direction", signIn, signOut, applySettings }),
    [state, signIn, signOut, applySettings],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionApi {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession hors de SessionProvider");
  return ctx;
}

/** Identité de l'entreprise pour les gabarits (valeurs par défaut hors session). */
export function useBrand(): Brand {
  return useContext(SessionContext)?.brand ?? DEFAULT_BRAND;
}
