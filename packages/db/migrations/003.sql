-- Member serialization protects the single authorized pointer. All attempts
-- retain only their source fingerprint and operational metadata here.
create table report_heads (
  member_id uuid primary key references members(id),
  report_revision integer not null check (report_revision>0),
  attempt integer not null check (attempt>0),
  active boolean not null
);

create table report_runs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id),
  report_revision integer not null check (report_revision>0),
  attempt integer not null check (attempt>0),
  origin text not null check (origin in ('finish','retry','source_change','member_edit')),
  source_digest text,
  source_changed boolean not null,
  state text not null check (state in ('queued','assembling','drafting','checking','ready','failed','timed_out','superseded')),
  started_at timestamptz not null,
  deadline timestamptz not null,
  assembling_at timestamptz,
  drafting_at timestamptz,
  checking_at timestamptz,
  ready_at timestamptz,
  failed_at timestamptz,
  superseded_at timestamptz,
  unique (member_id,id),
  unique (member_id,report_revision,attempt)
);
create index unfinished_runs on report_runs(deadline) where state in ('queued','assembling','drafting','checking');

create table report_sections (
  run_id uuid primary key,
  member_id uuid not null,
  evidence jsonb,
  observation text not null,
  question text not null,
  edited boolean not null default false,
  foreign key (member_id,run_id) references report_runs(member_id,id)
);
create table report_previews (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  run_id uuid not null,
  proposed text not null,
  expires_at timestamptz not null,
  foreign key (member_id,run_id) references report_runs(member_id,id)
);

-- Events and receipts contain no interview or report material.
create table outbox (
  event_id uuid primary key default gen_random_uuid(),
  event_type text not null,
  schema_version integer not null,
  aggregate_id uuid not null,
  aggregate_version integer not null,
  occurred_at timestamptz not null,
  correlation_id uuid not null default gen_random_uuid(),
  unique (event_type,aggregate_id,aggregate_version)
);
create index outbox_order on outbox(occurred_at,event_id);
create table job_leases (
  event_id uuid primary key references outbox(event_id),
  token uuid not null,
  expires_at timestamptz not null
);
create table job_effects (
  event_id uuid not null references outbox(event_id),
  effect_type text not null,
  completed_at timestamptz not null,
  primary key(event_id,effect_type)
);

revoke all on report_heads,report_runs,report_sections,report_previews,outbox,job_leases,job_effects from public;
