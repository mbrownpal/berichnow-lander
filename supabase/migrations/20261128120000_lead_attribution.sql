-- Lead attribution for berichnow.com signups.
-- Apply in the Supabase SQL editor (or `supabase db push`) before expecting
-- src / utm_* / referrer / landing_path to be stored. Signup delivery does not
-- wait on this migration.

do $$
begin
  if to_regclass('public.free_chapter_subscribers') is not null then
    alter table public.free_chapter_subscribers
      add column if not exists src text,
      add column if not exists utm_source text,
      add column if not exists utm_medium text,
      add column if not exists utm_campaign text,
      add column if not exists utm_content text,
      add column if not exists referrer text,
      add column if not exists landing_path text;

    comment on column public.free_chapter_subscribers.src is 'First-touch src query param, e.g. ig-chapter.';
    comment on column public.free_chapter_subscribers.utm_source is 'First-touch utm_source.';
    comment on column public.free_chapter_subscribers.utm_medium is 'First-touch utm_medium.';
    comment on column public.free_chapter_subscribers.utm_campaign is 'First-touch utm_campaign.';
    comment on column public.free_chapter_subscribers.utm_content is 'First-touch utm_content.';
    comment on column public.free_chapter_subscribers.referrer is 'First-touch document.referrer.';
    comment on column public.free_chapter_subscribers.landing_path is 'First-touch landing path.';
  end if;
end $$;

create table if not exists public.lead_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  form text not null,
  src text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  referrer text,
  landing_path text,
  subscribed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index if not exists lead_signups_email_form_idx
  on public.lead_signups (email, form);

comment on table public.lead_signups is 'One row per email and lead form. Attribution columns are first-touch and nullable.';

alter table public.lead_signups enable row level security;
-- No policies: the service role writes these rows and bypasses RLS.
-- The anon key cannot read leads.
