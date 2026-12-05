# Migrations historiques (non appliquées)

Ces deux fichiers sont les migrations 001/002 de la V1. Ils sont conservés pour
mémoire uniquement et **ne doivent pas être rejoués** : le schéma actuel de GIS
Projects provient de `supabase/migrations/20261205120429_brand_studio_v2.sql`,
déjà appliquée à distance sous cette version.

Ils ont été sortis de `supabase/migrations/` pour que `supabase db push` ne
tente jamais de les appliquer.
