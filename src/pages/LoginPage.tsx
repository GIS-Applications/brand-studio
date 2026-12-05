import { useState, type FormEvent } from "react";
import { Button, Notice, TextField } from "../components/ui.tsx";
import { useSession } from "../session/SessionProvider.tsx";
import { GisLogo } from "../templates/BrandMarks.tsx";

export function LoginPage() {
  const { signIn, notice } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-2xl border border-slate-200 bg-white p-7 shadow-xl" aria-label="Connexion GIS Connect">
        <div className="mx-auto w-40">
          <GisLogo />
        </div>
        <div className="space-y-1 text-center">
          <h1 className="font-display text-base font-bold text-gisNavy">Brand &amp; Print Studio</h1>
          <p className="text-xs text-slate-500">Connectez-vous avec votre compte GIS Connect.</p>
        </div>
        {notice ? <Notice tone="warn">{notice}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <TextField label="E-mail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          label="Mot de passe"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" busy={busy} className="w-full py-2.5">
          Se connecter
        </Button>
        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          Accès réservé à la Direction générale, aux superviseurs et aux chefs d'équipe. Mot de passe oublié : contactez l'administrateur GIS Connect.
        </p>
        <a href="/verifier" className="block text-center text-[11px] font-semibold text-gisNavy hover:underline">
          Vérifier un badge ou un document →
        </a>
      </form>
    </div>
  );
}
