-- ═══════════════════════════════════════════════════════════════════════════
-- Client Handover, roadmap 11.3 Stage 2 (PO "Approved, start Stage 2" 2026-12-29). Migration 62.
-- Run once in Supabase → SQL Editor. Additive only (one new table per company); safe to re-run.
--
--   client_handovers   one row per handover of a leaving client: what the file held (counts), when and how it was sent, who
--                      at the client confirmed it, when the client was closed and when claim details were wiped.
--
--   PHI: none. Counts, dates and names of staff only; no claim numbers. Running this file changes and wipes nothing.
--   Usual company rules (each company sees only its own rows). Admins-only is checked by the app.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists rcm.client_handovers (
  id            bigint generated always as identity primary key,
  client_id     bigint      not null,                     -- rcm.clients.id
  client_name   text        not null,                     -- as it was at the handover
  file_on       timestamptz,                              -- when the handover file was last made (before it was sent)
  file_by       text,                                     -- users.emp_id
  file_counts   jsonb       not null default '{}'::jsonb, -- { "Open work": 12, … }
  sent_on       date,
  sent_method   text        check (sent_method in ('sftp', 'portal', 'secure_email', 'drive', 'other')),
  received_by   text,                                     -- person at the client who confirmed it
  confirmed_on  date,
  closed_at     timestamptz,                              -- client made inactive
  closed_by     text,
  wiped_at      timestamptz,                              -- every claim number and service date field emptied
  wiped_by      text,
  wiped_counts  jsonb       not null default '{}'::jsonb, -- { "Worklist claims": 40, … }
  text_refs     text[]      not null default '{}',        -- records whose typed text still mentions a claim number (Q-0012 …)
  reopened_at   timestamptz,                              -- client brought back; the next handover is a new row
  reopened_by   text,
  created_by    text,
  created_at    timestamptz not null default now(),
  updated_by    text,
  updated_at    timestamptz not null default now()
);
-- One current handover per client
create unique index if not exists client_handovers_current on rcm.client_handovers (client_id) where reopened_at is null;

-- Home company: read / add / edit, no delete
grant select, insert, update on rcm.client_handovers to anon, authenticated;

do $$
declare
  v_prefix text;
begin
  for v_prefix in select prefix from rcm.companies loop
    if to_regclass(format('rcm.%I', v_prefix || 'client_handovers')) is null then
      perform rcm._clone_table('client_handovers', v_prefix || 'client_handovers');
    end if;
  end loop;
end;
$$;
grant usage, select on all sequences in schema rcm to anon, authenticated, service_role;

select rcm.protect_all_tables();

notify pgrst, 'reload schema';
