-- ═══════════════════════════════════════════════════════════════════════════
-- Nightly 90-day wipe for every module (PO "Go" 2026-12-30) — migration 67
-- Run once in Supabase → SQL Editor. Safe to re-run. No "Sync structure" needed (no tables change).
--
--   • Until now only the Smart Worklist was wiped at night (20261031_worklist_auto_clear.sql, not changed here). The other
--     modules were wiped only when someone opened the page, and Follow-ups only for the person who opened it.
--   • rcm.clear_old_details() applies the pages' own rules, for the home company and every added company (co_<code>__ tables):
--       Client Queries, Escalations, QA audits, Appeals, Medicare ADRs + overpayments: closed more than 90 days ago
--       Handover items: done · Medicare RTP: resolved · Follow-ups: done, or due when still open → claim number blanked
--       Authorizations: closed more than 90 days ago → authorization number, start, end and renew-by dates blanked
--     Rows, statuses, amounts and counts stay. Nothing is deleted. The pages' own check stays as a backup.
--   • One Audit Log line per company and module with the number of items, never the details.
--   • A problem in one table doesn't stop the others; it is written to that company's Audit Log as "auto_clear_failed".
--   • Only the scheduler runs it; app users can't call it. Every day at 02:45 UTC.
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists pg_cron;

create or replace function rcm.clear_old_details()
returns jsonb
language plpgsql security definer
set search_path = rcm, pg_temp
as $$
declare
  v_before  timestamptz := date_trunc('day', now()) - interval '90 days';
  v_claim   text := 'claim_number = null';
  v_prefix  text;
  r         record;
  v_n       int;
  v_total   int := 0;
  v_failed  int := 0;
  v_out     jsonb := '{}'::jsonb;
begin
  for v_prefix in select '' union select prefix from rcm.companies where prefix is not null loop
    if to_regclass(format('rcm.%I', v_prefix || 'audit_log')) is null then continue; end if;   -- not set up yet
    for r in
      select * from (values
        ('client_queries',        'claim_number is not null and closed_at < $1',   v_claim, 'query_clear',         'client_query'),
        ('escalations',           'claim_number is not null and closed_at < $1',   v_claim, 'escalation_clear',    'escalation'),
        ('handover_items',        'claim_number is not null and done_at < $1',     v_claim, 'handover_item_clear', 'handover_item'),
        ('medicare_adrs',         'claim_number is not null and closed_at < $1',   v_claim, 'medicare_clear',      'medicare'),
        ('medicare_overpayments', 'claim_number is not null and closed_at < $1',   v_claim, 'medicare_clear',      'medicare'),
        ('medicare_rtp_items',    'claim_number is not null and resolved_at < $1', v_claim, 'medicare_clear',      'medicare'),
        ('qa_audits',             'claim_number is not null and closed_at < $1',   v_claim, 'qa_audit_clear',      'qa_audit'),
        ('followups',             'claim_number is not null and case when status = ''done'' then done_at < $1 else due_date < ($1)::date end',
                                                                                   v_claim, 'followup_clear',      'followup'),
        ('appeals',               'claim_number is not null and closed_at < $1',   v_claim, 'appeal_clear',        'appeal'),
        ('authorizations',        'closed_at < $1',
           'auth_number = null, starts_on = null, ends_on = null, renew_by = null', 'authorization_clear', 'authorization')
      ) as t(tbl, old_rows, blank, action, entity)
    loop
      if to_regclass(format('rcm.%I', v_prefix || r.tbl)) is null then continue; end if;
      begin
        execute format('update rcm.%I set %s, cleared = true, updated_at = now() where cleared = false and %s', v_prefix || r.tbl, r.blank, r.old_rows)
          using v_before;
        get diagnostics v_n = row_count;
        if v_n > 0 then
          execute format('insert into rcm.%I (actor_emp_id, actor_name, actor_role, action, entity_type, details)
                          values (''SYSTEM'', ''Helix Hub (automatic)'', ''system'', $1, $2, $3)', v_prefix || 'audit_log')
            using r.action, r.entity, jsonb_build_object('count', v_n, 'automatic', true, 'table', r.tbl);
          v_total := v_total + v_n;
          v_out := v_out || jsonb_build_object(v_prefix || r.tbl, v_n);
        end if;
      exception when others then                          -- this table is left as it was; carry on with the next one
        v_failed := v_failed + 1;
        raise warning 'clear_old_details: % failed (%)', v_prefix || r.tbl, sqlstate;
        begin
          execute format('insert into rcm.%I (actor_emp_id, actor_name, actor_role, action, entity_type, details)
                          values (''SYSTEM'', ''Helix Hub (automatic)'', ''system'', ''auto_clear_failed'', $1, $2)', v_prefix || 'audit_log')
            using r.entity, jsonb_build_object('automatic', true, 'table', r.tbl, 'code', sqlstate);
        exception when others then null;                  -- the warning above is in the database log
        end;
      end;
    end loop;
  end loop;
  return jsonb_build_object('cleared', v_total, 'failed', v_failed, 'by_table', v_out);
end;
$$;
revoke all on function rcm.clear_old_details() from public, anon, authenticated;

-- Nightly job (re-running this file replaces it rather than adding a second one)
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'helix-details-auto-clear';
  perform cron.schedule('helix-details-auto-clear', '45 2 * * *', 'select rcm.clear_old_details()');
end $$;
