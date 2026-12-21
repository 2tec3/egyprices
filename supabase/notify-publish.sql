-- ============================================================================
-- المسار الفوري: أي تعديل في المحتوى بينادي GitHub repository_dispatch
-- عشان النشر يحصل وقت التعديل بدل ما نستنى الـcron (اللي فاضل كشبكة أمان).
--
-- خطوة واحدة قبل التشغيل (من SQL Editor، مرة واحدة):
--   select vault.create_secret('<GITHUB_TOKEN>', 'github_dispatch_token',
--          'GitHub token for repository_dispatch');
--   التوكن: fine-grained على الريبو بس، بصلاحية تشغيل Actions (Actions: write).
--   مكانه Vault — مش في الكود، مش في المتصفح، ومش في أي جدول مقروء.
--
-- من غير السر: الدالة بترجع فورًا من غير أي نداء، فالتعديلات بتمشي عادي.
-- ============================================================================

-- ملاحظة: pg_net مش مفعّل على المشروع حاليًا (اتأكدت). السطر ده بيفعّله.
create extension if not exists pg_net;

create or replace function public.notify_site_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tok  text;
  v_fn text;
  repo text := 'REPLACE_OWNER/REPLACE_REPO';   -- ← اسم الريبو بعد ما يتعمل
begin
  /* pg_net ممكن يتحط في net أو extensions حسب المشروع — بنلاقيه بدل ما نفترض */
  select format('%I.%I', n.nspname, p.proname) into v_fn
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where p.proname = 'http_post' and n.nspname in ('net', 'extensions')
   order by array_position(array['net', 'extensions'], n.nspname)
   limit 1;
  if v_fn is null then
    return null;              -- pg_net مش مفعّل
  end if;

  select decrypted_secret into tok
    from vault.decrypted_secrets
   where name = 'github_dispatch_token';

  if tok is null or tok = '' then
    return null;
  end if;

  /* أي فشل في النداء مايقفش الحفظ: بنبلعه ونسجّله */
  begin
    execute format(
      'select %s(url := $1, headers := $2, body := $3, timeout_milliseconds := $4)',
      v_fn)
      using
        'https://api.github.com/repos/' || repo || '/dispatches',
        jsonb_build_object(
          'Authorization', 'Bearer ' || tok,
          'Accept',        'application/vnd.github+json',
          'Content-Type',  'application/json',
          'User-Agent',    'egyprices-supabase-webhook'),
        jsonb_build_object(
          'event_type', 'content_changed',
          'client_payload', jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP)),
        5000;
  exception when others then
    raise warning 'notify_site_publish: %', sqlerrm;
  end;
  return null;
end;
$$;

-- كل جدول بيأثر في اللي الزوار بيشوفوه. بنتحقق من وجود الجدول الأول عشان الملف
-- يشتغل حتى لو اسم جدول مختلف. for each statement = نداء واحد لكل جملة مش لكل صف.
do $$
declare
  t text;
  tables text[] := array[
    'prices', 'categories', 'articles', 'notices',
    'market_price_rows', 'market_fares',
    'site_settings', 'transport_overrides'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists trg_notify_publish on public.%I', t);
      execute format(
        'create trigger trg_notify_publish after insert or update or delete on public.%I ' ||
        'for each statement execute function public.notify_site_publish()', t);
      raise notice 'trigger on public.%', t;
    else
      raise notice 'skipped (no table): public.%', t;
    end if;
  end loop;
end $$;

-- للتشخيص: آخر 20 نداء ونتيجتهم
-- select id, status_code, left(content, 120) as content, created
--   from net._http_response order by created desc limit 20;
