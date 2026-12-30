-- ════════════════════════════════════════════════════════════════════════
-- Authorization Tracker, roadmap 11.6 Stage 1 (PO "Go" 2026-12-30). Migration 66.
-- Run once in Supabase → SQL Editor. Additive only (one new table per company); safe to re-run.
--
--   authorizations   one row per authorization asked from a payer. A renewal is a new row with previous_id = the row before it.
--
--   PHI: minimum fields only. There are NO columns for patient name, date of birth, member ID, chart number or notes.
--   auth_number, starts_on, ends_on and renew_by are wiped (cleared = true) 90 days after it is finished; the row is kept.
--   Usual company rules (each company sees only its own rows). Who sees whose authorizations is checked by the app.
-- ════════════════════════════════════════════════════════════════════════

create table if not exists rcm.authorizations (
  id                bigint generated always as identity primary key,
  client_id         bigint      not null,                 -- rcm.clients.id
  payer_id          bigint      not null,                 -- rcm.payers.id
  service           text        not null,                 -- same list as payer_auth_rules.service
  kind              text        not null default 'new' check (kind in ('new', 'renewal')),
  previous_id       bigint,                               -- the authorization this one renews
  auth_number       text,                                 -- authorization or payer reference number; wiped when cleared
  visits_requested  int         check (visits_requested > 0),
  visits_approved   int         check (visits_approved > 0),                  -- null = no visit limit
  visits_used       int         not null default 0 check (visits_used >= 0),
  used_on           date,                                 -- when "visits used" was last updated
  starts_on         date,                                 -- asked for, then approved; wiped when cleared
  ends_on           date,                                 -- wiped when cleared
  renew_by          date,                                 -- wiped when cleared
  no_renewal        boolean     not null default false,   -- care is ending, so no renewal is needed
  sent_on           date,
  sent_method       text        check (sent_method in ('portal', 'fax', 'phone', 'edi_278')),
  decision_due      date,
  decided_on        date,
  decision          text        check (decision in ('approved', 'partial', 'denied')),       -- kept after it has ended
  end_reason        text        check (end_reason in ('renewed', 'care_finished', 'missed')),
  status            text        not null default 'to_send'
                    check (status in ('to_send', 'sent', 'more_info', 'approved', 'partial', 'denied', 'withdrawn', 'ended')),
  owner_emp_id      text        not null,                 -- users.emp_id
  closed_at         timestamptz,                          -- when it was finished (starts the 90 days)
  cleared           boolean     not null default false,
  active            boolean     not null default true,    -- false = added by mistake (nothing is deleted)
  created_by        text,
  created_at        timestamptz not null default now(),
  updated_by        text,
  updated_at        timestamptz not null default now()
);
create index if not exists authorizations_owner_idx on rcm.authorizations (owner_emp_id, status);
create index if not exists authorizations_client_idx on rcm.authorizations (client_id, status);
-- One live renewal per authorization (a denied or withdrawn one can be tried again)
create unique index if not exists authorizations_renewed_once on rcm.authorizations (previous_id)
  where active and previous_id is not null and status not in ('denied', 'withdrawn');

-- Home company: read / add / edit, no delete
grant select, insert, update on rcm.authorizations to anon, authenticated;

do $$
declare
  v_prefix text;
begin
  for v_prefix in select prefix from rcm.companies loop
    if to_regclass(format('rcm.%I', v_prefix || 'authorizations')) is null then
      perform rcm._clone_table('authorizations', v_prefix || 'authorizations');
    end if;
  end loop;
end;
$$;
grant usage, select on all sequences in schema rcm to anon, authenticated, service_role;

select rcm.protect_all_tables();

notify pgrst, 'reload schema';
