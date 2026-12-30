-- ═══════════════════════════════════════════════════════════════════════════
-- Underpayment check results, roadmap 11.4 Stage 2 (PO "proceed further" 2026-12-30). Migration 65.
-- Run once in Supabase → SQL Editor. Additive only (one new table per company); safe to re-run.
--
--   era_rate_checks   for each claim of a saved remit: what the payer allowed next to the contract rate, per service code
--                     (Short / Matches / Paid more / Can't check + why)
--
--   NO PATIENT DETAILS AND NO CLAIM IDENTIFIERS, as in era_claims: no claim number, no dates of service.
--   claim_no is only the claim's position in the payment. Counts only with an era_files row that is saved and active.
--   Usual company rules, the same as the other remit tables. Who may upload is checked by the app ("Upload remits").
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists rcm.era_rate_checks (
  id          bigint generated always as identity primary key,
  file_id     bigint      not null,                   -- rcm.era_files.id
  claim_no    int         not null,                   -- position in the payment, not an identifier
  client_id   bigint      not null,
  payer_id    bigint,
  paid_on     date,
  proc_code   text,
  rev_code    text,
  modifier    text        not null default '',
  result      text        not null check (result in ('short', 'match', 'over', 'unknown')),
  why         text,                                   -- unknown only: no_rate, units … (src/lib/underpaymentCore.js)
  lines       int         not null default 1,
  units       numeric     not null default 0,
  billed      numeric     not null default 0,
  allowed     numeric,
  expected    numeric,                                -- what the contract pays
  short       numeric     not null default 0
);
create index if not exists era_rate_checks_file on rcm.era_rate_checks (file_id, claim_no);
create index if not exists era_rate_checks_paid on rcm.era_rate_checks (paid_on, client_id);

-- Home company: read / add / edit, no delete
grant select, insert, update on rcm.era_rate_checks to anon, authenticated;

do $$
declare
  v_prefix text;
begin
  for v_prefix in select prefix from rcm.companies loop
    if to_regclass(format('rcm.%I', v_prefix || 'era_rate_checks')) is null then
      perform rcm._clone_table('era_rate_checks', v_prefix || 'era_rate_checks');
    end if;
  end loop;
end;
$$;
grant usage, select on all sequences in schema rcm to anon, authenticated, service_role;

select rcm.protect_all_tables();

notify pgrst, 'reload schema';
