-- ============================================================================
-- المسار الفوري: أي تعديل في المحتوى بينادي GitHub repository_dispatch
-- عشان النشر يحصل وقت التعديل بدل ما نستنى الـcron.
--
-- قبل التشغيل (مرة واحدة، من SQL Editor):
--   select vault.create_secret('<GITHUB_TOKEN>', 'github_dispatch_token',
--                              'GitHub token for repository_dispatch');
--   -- التوكن لازم يكون fine-grained على الريبو بس، بصلاحية Contents: read-only
--   -- (أو classic بـ scope repo) + إمكانية تشغيل Actions.
--
-- بعد كده شغّل الملف ده. لو السر مش موجود، الدالة بترجع من غير ما تعمل حاجة.
-- ============================================================================

create extension if not exists pg_net;

create or replace function public.notify_site_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tok   text;
  repo  text := 'REPLACE_OWNER/REPLACE_REPO';   -- ← اسم الريبو
begin
  select decrypted_secret into tok
    from vault.decrypted_secrets
   where name = 'github_dispatch_token';

  if tok is null or tok = '' then
    return null;               -- مفيش توكن = مفيش نداء، والتعديل بيمشي عادي
  end if;

  perform net.http_post(
    url  := 'https://api.github.com/repos/' || repo || '/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept',        'application/vnd.github+json',
      'Content-Type',  'application/json',
      'User-Agent',    'egyprices-supabase-webhook'
    ),
    body := jsonb_build_object(
      'event_type', 'content_changed',
      'client_payload', jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP)
    ),
    timeout_milliseconds := 5000
  );
  return null;
end;
$$;

-- كل جدول بيأثر في اللي الزوار بيشوفوه. for each statement = نداء واحد لكل جملة،
-- مش لكل صف، عشان تعديل 50 سعر في جملة واحدة مايعملش 50 نداء.
drop trigger if exists trg_notify_publish on public.prices;
create trigger trg_notify_publish after insert or update or delete on public.prices
  for each statement execute function public.notify_site_publish();

drop trigger if exists trg_notify_publish on public.categories;
create trigger trg_notify_publish after insert or update or delete on public.categories
  for each statement execute function public.notify_site_publish();

drop trigger if exists trg_notify_publish on public.articles;
create trigger trg_notify_publish after insert or update or delete on public.articles
  for each statement execute function public.notify_site_publish();

drop trigger if exists trg_notify_publish on public.notices;
create trigger trg_notify_publish after insert or update or delete on public.notices
  for each statement execute function public.notify_site_publish();

drop trigger if exists trg_notify_publish on public.market_price_rows;
create trigger trg_notify_publish after insert or update or delete on public.market_price_rows
  for each statement execute function public.notify_site_publish();

drop trigger if exists trg_notify_publish on public.market_fares;
create trigger trg_notify_publish after insert or update or delete on public.market_fares
  for each statement execute function public.notify_site_publish();

-- آخر 20 نداء ونتيجتهم (للتشخيص)
-- select id, status_code, content, created from net._http_response order by created desc limit 20;
