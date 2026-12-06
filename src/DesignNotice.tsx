// Page affichée tant que la plateforme « brand » est en conception dans GIS Connect :
// aucun accès n'est ouvert (décision P9). Aucune dépendance à la configuration
// Supabase : cette page ne contacte aucun serveur.

export function DesignNotice() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl">
        <img src="/brand/logo-gis.svg" alt="GIS — General Investment Services" className="mx-auto w-40" />
        <div className="space-y-2">
          <h1 className="font-display text-lg font-bold text-gisNavy">Brand &amp; Print Studio</h1>
          <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">En conception</p>
        </div>
        <p className="text-sm leading-relaxed text-slate-600">
          Cette plateforme de General Investment Services est en cours de préparation. Aucun accès n'est ouvert pour le moment.
        </p>
        <p className="text-xs text-slate-500">Elle sera disponible ici dès sa mise en service.</p>
      </div>
    </main>
  );
}
