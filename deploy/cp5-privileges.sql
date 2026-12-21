-- Compare only catalog metadata in two databases on the same isolated cluster.
WITH objects(kind, object_name, owner_id, grants) AS (
    SELECT 'database', 'current', datdba, coalesce(datacl, acldefault('d',datdba))
      FROM pg_database WHERE datname=current_database()
    UNION ALL
    SELECT 'schema', nspname::text, nspowner, coalesce(nspacl,acldefault('n',nspowner))
      FROM pg_namespace WHERE nspname='public'
    UNION ALL
    SELECT c.relkind::text, c.relname::text, c.relowner,
           coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 's'::"char" ELSE 'r'::"char" END,c.relowner))
      FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','S')
    UNION ALL
    SELECT 'column',c.relname||'.'||a.attname,c.relowner,a.attacl
      FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
     WHERE c.relnamespace='public'::regnamespace AND c.relkind='r'
       AND a.attnum>0 AND NOT a.attisdropped AND a.attacl IS NOT NULL
    UNION ALL
    SELECT 'default',concat(defaclnamespace::regnamespace,':',defaclobjtype),defaclrole,defaclacl
      FROM pg_default_acl
)
SELECT json_build_array(kind,object_name,owner_id,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
FROM objects LEFT JOIN LATERAL aclexplode(grants) g ON true
ORDER BY kind COLLATE "C",object_name COLLATE "C",owner_id,g.grantor,g.grantee,g.privilege_type COLLATE "C",g.is_grantable;
