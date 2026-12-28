-- ═══════════════════════════════════════════════════════════════════════════
-- Remits (ERA / 835), roadmap 11.1 Stage 1 (PO "Go" 2026-12-28). Migration 60.
-- Run once in Supabase → SQL Editor. Additive only (three new tables per company); safe to re-run.
--
--   era_files        one row per PAYMENT in an 835 file (client, payer, date, totals, balance check)
--   era_claims       one row per claim in that payment: amounts and paid / denied outcome
--   era_adjustments  one row per adjustment code on a claim (CARC / group code, remark codes, amount)
--
--   NO PATIENT DETAILS AND NO CLAIM IDENTIFIERS: patient name, member ID, patient account number, claim number and dates
--   of service are never saved here. claim_no is only the claim's position in the payment (1, 2, 3 …).
--   A payment counts only when status = 'saved' (all its rows arrived) and active = true.
--   Usual company rules (each company sees only its own rows). Who may upload is checked by the app ("Upload remits").
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists rcm.era_files (
  id              bigint generated always as identity primary key,
  client_id       bigint      not null,                 -- rcm.clients.id
  payer_id        bigint,                               -- rcm.payers.id (null = payer not in the directory)
  payer_name      text,                                 -- as written in the remit
  paid_on         date,
  method          text,                                 -- ACH / CHK / NON …
  payment_total   numeric     not null default 0,       -- check / EFT amount
  provider_adj    numeric     not null default 0,       -- PLB total (recoupments, interest …)
  provider_codes  jsonb       not null default '[]'::jsonb,   -- [{ code, amount }] — no references
  claim_count     int         not null default 0,
  denied_count    int         not null default 0,
  partial_count   int         not null default 0,
  billed          numeric     not null default 0,
  paid            numeric     not null default 0,
  denied          numeric     not null default 0,
  balanced        boolean     not null default true,
  difference      numeric     not null default 0,       -- payment total minus what the claims add up to
  fingerprint     text        not null,                 -- one-way SHA-256 of the payment, to spot the same remit twice
  status          text        not null default 'saving' check (status in ('saving', 'saved', 'failed')),
  active          boolean     not null default true,    -- false = wrong upload (nothing is deleted)
  uploaded_by     text        not null,
  uploaded_at     timestamptz not null default now(),
  updated_by      text,
  updated_at      timestamptz not null default now()
);
create unique index if not exists era_files_once on rcm.era_files (fingerprint) where active and status = 'saved';
create index if not exists era_files_paid on rcm.era_files (paid_on desc);

create table if not exists rcm.era_claims (
  id            bigint generated always as identity primary key,
  file_id       bigint      not null,                   -- rcm.era_files.id
  claim_no      int         not null,                   -- position in the payment, not an identifier
  client_id     bigint      not null,
  payer_id      bigint,
  paid_on       date,
  outcome       text        not null check (outcome in ('paid', 'partial', 'denied', 'zero', 'reversal', 'info')),
  status_code   text,                                   -- 835 claim status (1 primary, 2 secondary, 4 denied, 22 reversal …)
  billed        numeric     not null default 0,
  allowed       numeric,                                -- only when the remit gives it
  paid          numeric     not null default 0,
  patient_resp  numeric     not null default 0,
  denied        numeric     not null default 0
);
create unique index if not exists era_claims_file on rcm.era_claims (file_id, claim_no);
create index if not exists era_claims_paid on rcm.era_claims (paid_on, client_id);

create table if not exists rcm.era_adjustments (
  id           bigint generated always as identity primary key,
  file_id      bigint      not null,
  claim_no     int         not null,
  client_id    bigint      not null,
  payer_id     bigint,
  paid_on      date,
  group_code   text        not null,                    -- CO / PR / OA / PI / CR
  reason_code  text        not null,                    -- CARC
  remarks      text[]      not null default '{}',       -- RARC
  amount       numeric     not null default 0,
  is_denial    boolean     not null default false,      -- routine codes (CO-45, PR-1/2/3, CO-253) = false
  proc_code    text,                                    -- HCPCS / HIPPS
  rev_code     text
);
create index if not exists era_adjustments_file on rcm.era_adjustments (file_id, claim_no);
create index if not exists era_adjustments_denial on rcm.era_adjustments (paid_on, client_id) where is_denial;

-- Home company: read / add / edit, no delete
grant select, insert, update on rcm.era_files, rcm.era_claims, rcm.era_adjustments to anon, authenticated;

do $$
declare
  v_prefix text;
  v_table  text;
begin
  for v_prefix in select prefix from rcm.companies loop
    foreach v_table in array array['era_files', 'era_claims', 'era_adjustments'] loop
      if to_regclass(format('rcm.%I', v_prefix || v_table)) is null then
        perform rcm._clone_table(v_table, v_prefix || v_table);
      end if;
    end loop;
  end loop;
end;
$$;
grant usage, select on all sequences in schema rcm to anon, authenticated, service_role;

select rcm.protect_all_tables();

notify pgrst, 'reload schema';
