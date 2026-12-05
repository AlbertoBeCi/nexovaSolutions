-- Seguridad y concurrencia en PostgreSQL / Supabase (idempotente):
-- 1. Habilitar RLS y revocar permisos a PUBLIC, anon y authenticated en tablas existentes.
-- 2. Restringir esquema reporting frente a roles de cliente Supabase si existe.
-- 3. Indices unicos parciales en public.job_runs si existe para eliminar TOCTOU.

DO $$
DECLARE
    tbl text;
    role_name text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'public.assets',
        'public.asset_entries',
        'public.asset_exits',
        'public.job_runs'
    ] LOOP
        IF to_regclass(tbl) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', tbl);
            EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %s FROM PUBLIC', tbl);
            FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
                    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %s FROM %I', tbl, role_name);
                END IF;
            END LOOP;
        END IF;
    END LOOP;

    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'reporting') THEN
        REVOKE ALL ON SCHEMA reporting FROM PUBLIC;
        REVOKE ALL ON ALL TABLES IN SCHEMA reporting FROM PUBLIC;
        FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
                EXECUTE format('REVOKE ALL ON SCHEMA reporting FROM %I', role_name);
                EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA reporting FROM %I', role_name);
            END IF;
        END LOOP;
    END IF;

    IF to_regclass('public.job_runs') IS NOT NULL THEN
        EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_job_runs_single_processing ON public.job_runs (job_name) WHERE status = ''processing''';
        EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_job_runs_completed_per_day ON public.job_runs (job_name, target_date) WHERE status = ''completed''';
    END IF;
END $$;
