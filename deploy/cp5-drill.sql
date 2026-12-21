-- Only on the isolated drill cluster. Never connect this script to production.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog, public;
DO $$
BEGIN
    IF current_database() <> 'myway_cp5_drill'
       OR current_setting('server_version_num')::int / 10000 <> 17
       OR current_setting('cp5.isolated', true) IS DISTINCT FROM 'yes' THEN
        RAISE EXCEPTION 'isolated PG17 drill target required';
    END IF;
    IF (SELECT count(*) FROM public.alembic_version) <> 1
       OR NOT EXISTS (SELECT FROM public.alembic_version WHERE version_num = 'a24b01e4b901')
       OR EXISTS (SELECT FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated)
       OR EXISTS (SELECT FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid
                  WHERE c.relnamespace='public'::regnamespace AND NOT (i.indisvalid AND i.indisready))
       OR NOT has_table_privilege('myway_runtime', 'public.nodes', 'SELECT')
       OR has_schema_privilege('myway_runtime', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'schema or role check failed';
    END IF;
    IF EXISTS (SELECT FROM public.edges e
        LEFT JOIN public.nodes s ON (s.user_id,s.id)=(e.user_id,e.source_node_id)
        LEFT JOIN public.nodes t ON (t.user_id,t.id)=(e.user_id,e.target_node_id)
        WHERE s.id IS NULL OR t.id IS NULL)
    OR EXISTS (SELECT FROM public.layout_node_positions p
        LEFT JOIN public.layouts l ON (l.user_id,l.id)=(p.user_id,p.layout_id)
        LEFT JOIN public.nodes n ON (n.user_id,n.id)=(p.user_id,p.node_id)
        WHERE l.id IS NULL OR n.id IS NULL)
    OR EXISTS (SELECT FROM public.layout_annotations a
        LEFT JOIN public.layouts l ON (l.user_id,l.id)=(a.user_id,a.layout_id)
        WHERE l.id IS NULL) THEN
        RAISE EXCEPTION 'tenant consistency check failed';
    END IF;
    -- Hold all restored identities indefinitely. Keep deletion deadlines for reconciliation.
    DELETE FROM public.auth_sessions;
    DELETE FROM public.auth_action_tokens;
    UPDATE public.users SET status='blocked', blocked_until=NULL,
        password_hash=NULL, email_verified_at=NULL, activation_allowed=false;
    IF EXISTS (SELECT FROM public.auth_sessions) OR EXISTS (SELECT FROM public.auth_action_tokens)
       OR EXISTS (SELECT FROM public.users WHERE status <> 'blocked' OR blocked_until IS NOT NULL
          OR password_hash IS NOT NULL OR email_verified_at IS NOT NULL OR activation_allowed) THEN
        RAISE EXCEPTION 'account quarantine failed';
    END IF;
END $$;
COMMIT;
