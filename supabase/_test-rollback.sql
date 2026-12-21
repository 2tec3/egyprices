-- اختبار بدون أي أثر: كله جوه transaction وبيترجع بـrollback،
-- والـURL وهمي (.invalid) فحتى لو اتبعت مش بيوصل لحاجة.
-- بنخزّن نتايج الفحص في إعدادات جلسة (set_config) عشان تفضل بعد الـrollback.
begin;

create extension if not exists pg_net;

create or replace function public._t_notify_publish()
returns trigger language plpgsql as $$
begin
  perform net.http_post(
    url := 'https://example.invalid/dispatch',
    headers := jsonb_build_object('Authorization', 'Bearer TESTTOKEN',
                                  'Accept', 'application/vnd.github+json',
                                  'Content-Type', 'application/json'),
    body := jsonb_build_object('event_type', 'content_changed',
                               'client_payload', jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP)),
    timeout_milliseconds := 1000
  );
  return null;
end $$;

drop trigger if exists _t_trg on public.prices;
create trigger _t_trg after insert or update or delete on public.prices
  for each statement execute function public._t_notify_publish();

-- جملة واحدة بتعدّل صف واحد: المفروض تطلع نداء واحد بس
update public.prices set sort = sort
 where id = (select id from public.prices order by id limit 1);

select set_config('t.queued', (select count(*)::text from net.http_request_queue), false);
select set_config('t.url',    (select url from net.http_request_queue order by id desc limit 1), false);
select set_config('t.auth',   (select headers->>'Authorization' from net.http_request_queue order by id desc limit 1), false);
select set_config('t.method', (select method from net.http_request_queue order by id desc limit 1), false);
select set_config('t.body',   (select body::text from net.http_request_queue order by id desc limit 1), false);

rollback;

select current_setting('t.queued', true) as queued_requests,
       current_setting('t.method', true) as method,
       current_setting('t.url', true)    as url,
       current_setting('t.auth', true)   as auth_header,
       current_setting('t.body', true)   as body,
       (select count(*) from pg_trigger where tgname = '_t_trg') as leftover_triggers,
       (select count(*) from pg_proc where proname = '_t_notify_publish') as leftover_functions;
