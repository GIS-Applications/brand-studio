-- ============================================================================
-- MIGRATION 002 : POLITIQUES ROW LEVEL SECURITY (RLS) & STORAGE BUCKET
-- Architecture securisee :
--   - Verification publique de badge via vue restreinte ou Edge Function verify-badge
--   - Operations sensibles reservees aux utilisateurs authentifies / role Direction
--   - Stockage dedie "gis-assets" pour photos agents, cachets et signatures
-- ============================================================================

-- Fonctions utilitaires de controle de role (evite la recursion RLS)
CREATE OR REPLACE FUNCTION public.gis_is_staff_operator()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.gis_profiles
        WHERE user_id = auth.uid()
          AND actif = true
          AND role IN ('direction', 'admin')
    );
$$;

CREATE OR REPLACE FUNCTION public.gis_is_direction()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.gis_profiles
        WHERE user_id = auth.uid()
          AND actif = true
          AND role = 'direction'
    );
$$;

-- Vue publique minimale pour controle badge sans exposer email ni donnees internes
CREATE OR REPLACE VIEW public.gis_staff_public_verification AS
SELECT
    matricule,
    nom_complet,
    poste,
    departement,
    photo_url,
    statut,
    date_expiration,
    (statut = 'ACTIF' AND (date_expiration IS NULL OR date_expiration >= CURRENT_DATE)) AS est_valide
FROM public.gis_staff;

GRANT SELECT ON public.gis_staff_public_verification TO anon, authenticated;

-- Activation RLS sur toutes les tables gis_*
ALTER TABLE public.gis_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gis_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gis_doc_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gis_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gis_interventions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gis_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gis_verification_logs ENABLE ROW LEVEL SECURITY;

-- 1. gis_profiles
DROP POLICY IF EXISTS "gis_profiles_self_read" ON public.gis_profiles;
CREATE POLICY "gis_profiles_self_read" ON public.gis_profiles
    FOR SELECT USING (auth.uid() = user_id OR public.gis_is_direction());

DROP POLICY IF EXISTS "gis_profiles_direction_manage" ON public.gis_profiles;
CREATE POLICY "gis_profiles_direction_manage" ON public.gis_profiles
    FOR ALL USING (public.gis_is_direction()) WITH CHECK (public.gis_is_direction());

-- 2. gis_staff
DROP POLICY IF EXISTS "gis_staff_operator_select" ON public.gis_staff;
CREATE POLICY "gis_staff_operator_select" ON public.gis_staff
    FOR SELECT USING (public.gis_is_staff_operator() OR auth.role() = 'anon');

DROP POLICY IF EXISTS "gis_staff_operator_insert" ON public.gis_staff;
CREATE POLICY "gis_staff_operator_insert" ON public.gis_staff
    FOR INSERT WITH CHECK (public.gis_is_staff_operator() OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "gis_staff_direction_update" ON public.gis_staff;
CREATE POLICY "gis_staff_direction_update" ON public.gis_staff
    FOR UPDATE USING (public.gis_is_staff_operator() OR auth.role() = 'service_role')
    WITH CHECK (public.gis_is_staff_operator() OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "gis_staff_direction_delete" ON public.gis_staff;
CREATE POLICY "gis_staff_direction_delete" ON public.gis_staff
    FOR DELETE USING (public.gis_is_direction() OR auth.role() = 'service_role');

-- 3. gis_documents
DROP POLICY IF EXISTS "gis_documents_operator_read" ON public.gis_documents;
CREATE POLICY "gis_documents_operator_read" ON public.gis_documents
    FOR SELECT USING (public.gis_is_staff_operator() OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "gis_documents_operator_insert" ON public.gis_documents;
CREATE POLICY "gis_documents_operator_insert" ON public.gis_documents
    FOR INSERT WITH CHECK (public.gis_is_staff_operator() OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "gis_documents_direction_update" ON public.gis_documents;
CREATE POLICY "gis_documents_direction_update" ON public.gis_documents
    FOR UPDATE USING (public.gis_is_direction() OR auth.role() = 'service_role');

-- 4. gis_interventions
DROP POLICY IF EXISTS "gis_interventions_operator_read" ON public.gis_interventions;
CREATE POLICY "gis_interventions_operator_read" ON public.gis_interventions
    FOR SELECT USING (public.gis_is_staff_operator() OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "gis_interventions_operator_insert" ON public.gis_interventions;
CREATE POLICY "gis_interventions_operator_insert" ON public.gis_interventions
    FOR INSERT WITH CHECK (public.gis_is_staff_operator() OR auth.role() = 'service_role');

-- 5. gis_settings (lecture publique des coordonnees, ecriture Direction uniquement)
DROP POLICY IF EXISTS "gis_settings_read" ON public.gis_settings;
CREATE POLICY "gis_settings_read" ON public.gis_settings
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "gis_settings_direction_write" ON public.gis_settings;
CREATE POLICY "gis_settings_direction_write" ON public.gis_settings
    FOR UPDATE USING (public.gis_is_direction() OR auth.role() = 'service_role')
    WITH CHECK (public.gis_is_direction() OR auth.role() = 'service_role');

-- 6. gis_verification_logs (insertion reservee au service_role via Edge Function)
DROP POLICY IF EXISTS "gis_verif_logs_direction_read" ON public.gis_verification_logs;
CREATE POLICY "gis_verif_logs_direction_read" ON public.gis_verification_logs
    FOR SELECT USING (public.gis_is_direction() OR auth.role() = 'service_role');

-- 7. gis_doc_counters (acces exclusif via fonction SECURITY DEFINER ou service_role)
DROP POLICY IF EXISTS "gis_counters_service_only" ON public.gis_doc_counters;
CREATE POLICY "gis_counters_service_only" ON public.gis_doc_counters
    FOR ALL USING (auth.role() = 'service_role');

-- 8. Creation du bucket Storage "gis-assets" (Photos agents, cachets, signatures)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'gis-assets',
    'gis-assets',
    true,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "gis_assets_public_read" ON storage.objects;
CREATE POLICY "gis_assets_public_read" ON storage.objects
    FOR SELECT USING (bucket_id = 'gis-assets');

DROP POLICY IF EXISTS "gis_assets_operator_upload" ON storage.objects;
CREATE POLICY "gis_assets_operator_upload" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'gis-assets' AND public.gis_is_staff_operator());

DROP POLICY IF EXISTS "gis_assets_direction_delete" ON storage.objects;
CREATE POLICY "gis_assets_direction_delete" ON storage.objects
    FOR DELETE USING (bucket_id = 'gis-assets' AND public.gis_is_direction());
