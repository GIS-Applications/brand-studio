-- ============================================================================
-- MIGRATION 001 : SCHEMA DE BASE GIS BRAND & PRINT STUDIO
-- Entreprise : General Investment Services (GIS) - Kinshasa, RDC
-- Convention : Prefixe "gis_" pour isolation dans un projet Supabase partage
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profils operateurs (liaison Supabase Auth -> Roles Direction / Admin)
CREATE TABLE IF NOT EXISTS public.gis_profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    nom_complet TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('direction', 'admin', 'viewer')),
    actif BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Personnel GIS (Badges PVC CR80 & Cartes de visite)
CREATE TABLE IF NOT EXISTS public.gis_staff (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    matricule TEXT NOT NULL UNIQUE,
    nom_complet TEXT NOT NULL,
    poste TEXT NOT NULL,
    departement TEXT NOT NULL DEFAULT 'Operations 3D',
    telephone TEXT,
    email TEXT,
    photo_url TEXT,
    statut TEXT NOT NULL DEFAULT 'ACTIF' CHECK (statut IN ('ACTIF', 'SUSPENDU', 'EXPIRE')),
    date_expiration DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '1 year')::date,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Compteurs atomiques pour la numerotation sequentielle annuelle
CREATE TABLE IF NOT EXISTS public.gis_doc_counters (
    doc_prefix TEXT NOT NULL,
    doc_year INT NOT NULL,
    last_seq INT NOT NULL DEFAULT 0,
    PRIMARY KEY (doc_prefix, doc_year)
);

-- Fonction atomique generant une reference unique (ex: GIS-3D-2026-001)
CREATE OR REPLACE FUNCTION public.gis_next_reference(p_type TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_prefix TEXT;
    v_year INT := EXTRACT(YEAR FROM CURRENT_DATE)::INT;
    v_seq INT;
BEGIN
    v_prefix := CASE UPPER(p_type)
        WHEN 'CERTIFICAT_3D' THEN 'GIS-3D'
        WHEN 'MACARON' THEN 'GIS-MAC'
        WHEN 'ORDRE_MISSION' THEN 'GIS-OM'
        WHEN 'INTERVENTION' THEN 'GIS-INT'
        ELSE 'GIS-DOC'
    END;

    INSERT INTO public.gis_doc_counters (doc_prefix, doc_year, last_seq)
    VALUES (v_prefix, v_year, 1)
    ON CONFLICT (doc_prefix, doc_year)
    DO UPDATE SET last_seq = public.gis_doc_counters.last_seq + 1
    RETURNING last_seq INTO v_seq;

    RETURN format('%s-%s-%s', v_prefix, v_year, lpad(v_seq::TEXT, 3, '0'));
END;
$$;

-- 4. Registre des documents officiels certifies (Certificats 3D, Macarons, Ordres de Mission)
CREATE TABLE IF NOT EXISTS public.gis_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference TEXT NOT NULL UNIQUE,
    type_doc TEXT NOT NULL CHECK (type_doc IN ('CERTIFICAT_3D', 'MACARON', 'ORDRE_MISSION')),
    client_nom TEXT NOT NULL,
    site_adresse TEXT,
    service_concerne TEXT,
    agents_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    date_intervention DATE NOT NULL DEFAULT CURRENT_DATE,
    prochain_controle DATE,
    observations TEXT,
    verification_hash TEXT,
    statut TEXT NOT NULL DEFAULT 'VALIDE' CHECK (statut IN ('VALIDE', 'ANNULE', 'EXPIRE')),
    issued_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Fiches d'intervention terrain avec double signature tactile
CREATE TABLE IF NOT EXISTS public.gis_interventions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference TEXT NOT NULL UNIQUE,
    client_nom TEXT NOT NULL,
    site_adresse TEXT,
    superviseur_nom TEXT,
    date_intervention DATE NOT NULL DEFAULT CURRENT_DATE,
    produits_appliques JSONB NOT NULL DEFAULT '[]'::jsonb,
    observations TEXT,
    recommandations TEXT,
    signature_client_data TEXT,
    signature_superviseur_data TEXT,
    verification_hash TEXT,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Parametres globaux de l'entreprise GIS
CREATE TABLE IF NOT EXISTS public.gis_settings (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    adresse_siege TEXT NOT NULL DEFAULT 'Kinshasa, Republique Democratique du Congo',
    telephones TEXT NOT NULL DEFAULT '+243 991 599 600 / +243 830 240 073',
    email_officiel TEXT NOT NULL DEFAULT 'contact@gis-rdc.com',
    site_web TEXT NOT NULL DEFAULT 'www.gis-rdc.com',
    rccm TEXT NOT NULL DEFAULT 'CD/KIN/RCCM/14-A-05630',
    id_nat TEXT NOT NULL DEFAULT '01-G4701-N54518E',
    nif TEXT NOT NULL DEFAULT 'A0902274H',
    cachet_png TEXT,
    signature_dg_png TEXT,
    logo_custom_png TEXT,
    pin_direction TEXT NOT NULL DEFAULT '2026',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.gis_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 7. Journal d'audit des controles QR terrain (rempli par Edge Function verify-badge)
CREATE TABLE IF NOT EXISTS public.gis_verification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    matricule TEXT NOT NULL,
    staff_id UUID REFERENCES public.gis_staff(id) ON DELETE SET NULL,
    resultat TEXT NOT NULL CHECK (resultat IN ('VALIDE', 'SUSPENDU', 'EXPIRE', 'INTROUVABLE')),
    client_ip TEXT,
    user_agent TEXT,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Index de performance
CREATE INDEX IF NOT EXISTS idx_gis_staff_matricule ON public.gis_staff (matricule);
CREATE INDEX IF NOT EXISTS idx_gis_staff_statut ON public.gis_staff (statut);
CREATE INDEX IF NOT EXISTS idx_gis_documents_ref ON public.gis_documents (reference);
CREATE INDEX IF NOT EXISTS idx_gis_documents_type ON public.gis_documents (type_doc, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gis_interventions_ref ON public.gis_interventions (reference);
CREATE INDEX IF NOT EXISTS idx_gis_verif_logs_mat ON public.gis_verification_logs (matricule, checked_at DESC);

-- 9. Triggers automatiques updated_at
CREATE OR REPLACE FUNCTION public.gis_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gis_profiles_updated ON public.gis_profiles;
CREATE TRIGGER trg_gis_profiles_updated
    BEFORE UPDATE ON public.gis_profiles
    FOR EACH ROW EXECUTE FUNCTION public.gis_touch_updated_at();

DROP TRIGGER IF EXISTS trg_gis_staff_updated ON public.gis_staff;
CREATE TRIGGER trg_gis_staff_updated
    BEFORE UPDATE ON public.gis_staff
    FOR EACH ROW EXECUTE FUNCTION public.gis_touch_updated_at();

DROP TRIGGER IF EXISTS trg_gis_settings_updated ON public.gis_settings;
CREATE TRIGGER trg_gis_settings_updated
    BEFORE UPDATE ON public.gis_settings
    FOR EACH ROW EXECUTE FUNCTION public.gis_touch_updated_at();
