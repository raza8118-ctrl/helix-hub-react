-- ═══════════════════════════════════════════════════════════════════════════
-- Appeal Tracker, roadmap 11.2 Stage 1 (PO "Go" 2026-12-28). Migration 61.
-- Run once in Supabase → SQL Editor. Additive only (one new table per company); safe to re-run.
--
--   appeals   one row per appeal sent to a payer. A next-level appeal is a new row with previous_id = the row before it.
--
--   PHI: minimum fields only. There are NO columns for patient name, date of birth, member ID, dates of service, the
--   letter or notes. claim_number is wiped (cleared = true) 90 days after the appeal is finished; the row is kept.
--   Usual company rules (each company sees only its own rows). Who sees whose appeals is checked by the app.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists rcm.appeals (
  id                bigint generated always as identity primary key,
  client_id         bigint      not null,                 -- rcm.clients.id
  payer_id          bigint,                               -- rcm.payers.id (null = payer not in the directory)
  payer_name        text,                                 -- only when the payer is not in the directory
  claim_number      text,                                 -- wiped when cleared
  denial_code       text,                                 -- "CO-197 N290"
  level             text        not null default 'first' check (level in ('first', 'second', 'recon')),
  previous_id       bigint,                               -- the appeal this one follows
  worklist_item_id  bigint,                               -- rcm.worklist_items.id when it came from a worklist (Stage 2)
  amount            numeric     not null default 0 check (amount >= 0),       -- $ appealed
  denial_date       date,                                 -- denial, or the last decision for a next-level appeal
  send_by           date,                                 -- payer limit, or typed
  sent_on           date,
  sent_method       text        check (sent_method in ('portal', 'fax', 'mail', 'email', 'other')),
  decision_due      date,                                 -- sent + 30 days unless changed
  decided_on        date,
  recovered         numeric     check (recovered >= 0),   -- $ won
  status            text        not null default 'to_send'
                    check (status in ('to_send', 'sent', 'received', 'won', 'partial', 'lost', 'withdrawn')),
  owner_emp_id      text        not null,                 -- users.emp_id
  closed_at         timestamptz,                          -- when it was finished (starts the 90 days)
  cleared           boolean     not null default false,
  active            boolean     not null default true,    -- false = added by mistake (nothing is deleted)
  created_by        text,
  created_at        timestamptz not null default now(),
  updated_by        text,
  updated_at        timestamptz not null default now()
);
create index if not exists appeals_owner_idx on rcm.appeals (owner_emp_id, status);
create index if not exists appeals_decided_idx on rcm.appeals (decided_on, client_id);
-- One next-level appeal per appeal
create unique index if not exists appeals_next_once on rcm.appeals (previous_id) where active and previous_id is not null;

-- Home company: read / add / edit, no delete
grant select, insert, update on rcm.appeals to anon, authenticated;

do $$
declare
  v_prefix text;
begin
  for v_prefix in select prefix from rcm.companies loop
    if to_regclass(format('rcm.%I', v_prefix || 'appeals')) is null then
      perform rcm._clone_table('appeals', v_prefix || 'appeals');
    end if;
  end loop;
end;
$$;
grant usage, select on all sequences in schema rcm to anon, authenticated, service_role;

select rcm.protect_all_tables();

notify pgrst, 'reload schema';
