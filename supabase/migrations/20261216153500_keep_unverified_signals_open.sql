-- Silence conveys no evidence of recovery. Only a complete report or an
-- explicit resolution should clear an issue and complete its linked tasks.
-- Preserve the installed function's other cleanup logic and privileges.
do $migration$
declare
  original text := pg_get_functiondef('hq.housekeep(boolean)'::regprocedure);
  revised text;
  expiry text := $old$update hq.signals$old$ || chr(10) || $old$     set status = 'resolved', resolved_at = now(), resolution = 'Not reported for 48 hours'$old$ || chr(10) || $old$   where status = 'open' and last_seen < now() - interval '48 hours';$old$ || chr(10) || $old$  get diagnostics n_signals = row_count;$old$;
begin
  if position('n_signals := 0; -- no timeout resolution' in original) > 0 then
    return;
  end if;
  if array_length(string_to_array(original, expiry), 1) is distinct from 2 then
    raise exception 'HQ housekeeping has changed. Review before applying.';
  end if;
  revised := replace(original, expiry, 'n_signals := 0; -- no timeout resolution');
  execute revised;
end
$migration$;
