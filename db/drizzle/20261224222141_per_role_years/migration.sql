CREATE FUNCTION per_role_years_upgrade(criteria jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
  SELECT (criteria - 'yearsExperience') || jsonb_build_object(
    'schemaVersion', 2,
    'roles', (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object('title', role, 'yearsExperience', criteria -> 'yearsExperience')
          ORDER BY position
        ),
        '[]'::jsonb
      )
      FROM jsonb_array_elements_text(criteria -> 'roles') WITH ORDINALITY AS roles(role, position)
    )
  )
$$;
--> statement-breakpoint
CREATE FUNCTION per_role_years_stable_json(value jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  CASE jsonb_typeof(value)
    WHEN 'object' THEN
      RETURN '{' || coalesce((
        SELECT string_agg(to_json(key)::text || ':' || per_role_years_stable_json(member), ',' ORDER BY key COLLATE "C")
        FROM jsonb_each(value) AS members(key, member)
      ), '') || '}';
    WHEN 'array' THEN
      RETURN '[' || coalesce((
        SELECT string_agg(per_role_years_stable_json(element), ',' ORDER BY position)
        FROM jsonb_array_elements(value) WITH ORDINALITY AS elements(element, position)
      ), '') || ']';
    WHEN 'string' THEN
      RETURN to_json(value #>> '{}')::text;
    ELSE
      RETURN value::text;
  END CASE;
END
$$;
--> statement-breakpoint
UPDATE saved_searches
SET
  criteria = upgraded.criteria,
  criteria_hash = encode(sha256(convert_to(per_role_years_stable_json(upgraded.criteria), 'UTF8')), 'hex')
FROM (
  SELECT id, per_role_years_upgrade(criteria) AS criteria
  FROM saved_searches
  WHERE criteria ->> 'schemaVersion' = '1'
) AS upgraded
WHERE saved_searches.id = upgraded.id;
--> statement-breakpoint
UPDATE search_runs
SET criteria_snapshot = per_role_years_upgrade(criteria_snapshot)
WHERE criteria_snapshot ->> 'schemaVersion' = '1';
--> statement-breakpoint
DROP FUNCTION per_role_years_stable_json(jsonb);
--> statement-breakpoint
DROP FUNCTION per_role_years_upgrade(jsonb);
