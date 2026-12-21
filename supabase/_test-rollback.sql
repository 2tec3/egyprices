-- اختبار بدون أي أثر: كل حاجة جوه transaction وبتترجع بـrollback،
-- والـURL وهمي (.invalid) فحتى لو اتنفذ مش بيوصل لحاجة.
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

-- جملة واحدة تعدّل صف واحد: المفروض تطلع نداء واحد بس
update public.prices set sort = sort
 where id = (select id from public.prices order by id limit 1);

select count(*) as queued_requests from net.http_request_queue;
select method, url, headers->>'Authorization' as auth, body::text as body
  from net.http_request_queue order by id desc limit 1;

rollback;

-- تأكيد إن مفيش حاجة فضلت
select count(*) as leftover_triggers from pg_trigger where tgname = '_t_trg';
