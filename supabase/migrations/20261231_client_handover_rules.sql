-- ═══════════════════════════════════════════════════════════════════════════
-- Client Handover permission fix (PO "Go" 2026-12-30). Migration 63.
-- Run once in Supabase → SQL Editor. Rules only: no tables, columns or data are changed; safe to re-run.
-- Run it BEFORE the matching app code goes live (closing a client uses set_client_active).
--
--   • client_handovers: only an admin, the owner or someone given "Client Handover" may change a row. Before, anyone signed in
--     to the company could, outside the screens. Reading is unchanged.
--   • _may: "client_handover" joins the admin-only permissions, so managers need the grant (same as src/lib/access.js).
--   • set_client_active: closes a client or brings it back, and changes nothing else on the client. For people with
--     "Client Handover" or "Edit Clients & Payers". Every other client change still needs "Edit Clients & Payers".
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Who may change data: as in migration 50, plus client_handover as admin-only ─────
create or replace function rcm._may(p_prefix text, p_keys text)
returns boolean
language plpgsql stable security definer
set search_path = rcm, pg_temp
as $$
declare
  m   jsonb;
  k   text;
begin
  if not coalesce((select role_rules from rcm.helix_rls_settings where prefix = p_prefix), true) then return true; end if;
  m := rcm._me(p_prefix);
  if m is null then return false; end if;
  if (m->>'owner')::boolean then return true; end if;
  if m->>'role' = 'admin' then return true; end if;
  foreach k in array string_to_array(p_keys, '|') loop
    -- managers: everything except the admin-only permissions (PO 2026-11-09)
    if m->>'role' = 'manager' and k not in ('page_settings', 'page_team', 'masters_edit', 'audit_view', 'client_handover') then return true; end if;
    if k = 'MONITORS' and m->>'role' = 'supervisor' then return true; end if;
    if coalesce((m->'grants'->>k)::boolean, false) then return true; end if;
  end loop;
  return false;
end;
$$;
revoke all on function rcm._may(text, text) from public;
grant execute on function rcm._may(text, text) to anon, authenticated;

-- ── Which rule a table gets: as in migration 43, plus client_handovers ─────
create or replace function rcm._role_rule_for(p_base text)
returns text
language sql immutable
as $$
  select case
    when p_base in ('daily_logs', 'hourly_logs') then 'OWN'
    when p_base = 'rcm_store' then 'STORE'
    when p_base in ('processes', 'task_configs') then 'page_settings|page_team'
    when p_base = 'holidays' then 'MONITORS'
    when p_base = 'clients' then 'masters_edit'
    when p_base = 'payers' then 'payers_edit|masters_edit'
    when p_base in ('payer_contacts', 'payer_ids', 'payer_forms', 'payer_plans', 'payer_notes', 'payer_limits', 'payer_auth_rules') then 'payers_edit'
    when p_base in ('denial_codes', 'denial_steps') then 'denials_edit'
    when p_base in ('sops', 'sop_categories', 'sop_software', 'sop_tasks', 'sop_versions', 'sop_media', 'sop_quizzes') then 'sops_edit'
    when p_base = 'appeal_templates' then 'appeal_templates'
    when p_base = 'note_formats' then 'note_formats'
    when p_base = 'ref_codes' then 'ref_codes_edit'
    when p_base = 'client_portals' then 'portals_edit'
    when p_base in ('qa_scorecards', 'qa_checkpoints', 'qa_categories') then 'qa_manage'
    when p_base = 'qa_mistakes' then 'mistakes_edit'
    when p_base in ('learning_paths', 'learning_path_items') then 'training_manage'
    when p_base = 'client_handovers' then 'client_handover'
  end;
$$;

-- ── Close a client / bring it back ─────
create or replace function rcm.set_client_active(p_prefix text, p_client_id bigint, p_active boolean)
returns boolean   -- false = no such client
language plpgsql security definer
set search_path = rcm, pg_temp
as $$
declare
  v_n int;
begin
  if p_active is null or (p_prefix is distinct from '' and not exists (select 1 from rcm.companies where prefix = p_prefix)) then
    raise exception 'Unknown company';
  end if;
  if not (rcm._allowed(p_prefix) and (rcm._may(p_prefix, 'client_handover') or rcm._may(p_prefix, 'masters_edit'))) then
    raise exception 'You do not have access to close clients';
  end if;
  execute format('update rcm.%I set active = $1, updated_by = $2, updated_at = now() where id = $3', p_prefix || 'clients')
    using p_active, coalesce(rcm._my_emp(p_prefix), 'HELIX_OWNER'), p_client_id;
  get diagnostics v_n = row_count;
  return v_n = 1;
end;
$$;
revoke all on function rcm.set_client_active(text, bigint, boolean) from public;
grant execute on function rcm.set_client_active(text, bigint, boolean) to anon, authenticated;

-- Swaps the "anyone signed in" rule on every client_handovers copy for the new one
select rcm.protect_all_tables();

notify pgrst, 'reload schema';
