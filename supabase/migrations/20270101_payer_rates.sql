-- ═══════════════════════════════════════════════════════════════════════════
-- Contract Rates, roadmap 11.4 Stage 1 (PO "Go" 2026-12-30). Migration 64.
-- Run once in Supabase → SQL Editor. Additive only (one new table per company); safe to re-run.
--
--   payer_rates   what a client's contract with a payer pays for a service code, and from when to when. A new rate ends the
--                 old one, so earlier rates stay for older claims. Nothing is deleted (active = false = entered by mistake).
--
--   PHI: none. Clients, payers, codes, amounts and dates of the contract only.
--   Changing rates: admin, manager, the owner, or someone given "Contract rates" (same as src/lib/access.js).
--   Reading: everyone signed in to the company, like most tables; the page itself is shown only to people who may change rates.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists rcm.payer_rates (
  id            bigint generated always as identity primary key,
  client_id     bigint      not null,                     -- rcm.clients.id
  payer_id      bigint      not null,                     -- rcm.payers.id
  plan_id       bigint,                                   -- rcm.payer_plans.id (null = every plan of the payer)
  code          text        not null,                     -- HCPCS / CPT / HIPPS or 4-digit revenue code; ALL = every other service
  modifier      text        not null default '',          -- '' = any; several are kept sorted, "GP KX"
  rate_type     text        not null check (rate_type in ('visit', 'unit', 'day', 'percent')),
  amount        numeric     not null check (amount > 0),  -- dollars, or percent of billed charges
  lesser_of     boolean     not null default false,       -- the payer pays the lower of billed charges or this rate
  starts_on     date        not null,
  ends_on       date,                                     -- null = still running
  notes         text,
  active        boolean     not null default true,
  import_file   text,
  imported_at   timestamptz,
  created_by    text,
  created_at    timestamptz not null default now(),
  updated_by    text,
  updated_at    timestamptz not null default now(),
  constraint payer_rates_dates check (ends_on is null or ends_on >= starts_on)
);
-- One rate per client, payer, plan, code and modifier can start on a day
create unique index if not exists payer_rates_once on rcm.payer_rates (client_id, payer_id, coalesce(plan_id, 0), code, modifier, starts_on) where active;

-- Home company: read / add / edit, no delete
grant select, insert, update on rcm.payer_rates to anon, authenticated;

do $$
declare
  v_prefix text;
begin
  for v_prefix in select prefix from rcm.companies loop
    if to_regclass(format('rcm.%I', v_prefix || 'payer_rates')) is null then
      perform rcm._clone_table('payer_rates', v_prefix || 'payer_rates');
    end if;
  end loop;
end;
$$;
grant usage, select on all sequences in schema rcm to anon, authenticated, service_role;

-- ── Which rule a table gets: as in migration 63, plus payer_rates ─────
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
    when p_base = 'payer_rates' then 'rates_manage'
  end;
$$;

select rcm.protect_all_tables();

notify pgrst, 'reload schema';
