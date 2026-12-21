-- اختبار الدالة الحقيقية (نفس كود notify-publish.sql) على جدول مؤقت،
-- مع pg_net جوّه transaction، والـURL متحوّل لـexample.invalid، وكله بيترجع rollback.
begin;

create extension if not exists pg_net;

create temp table _t_prices (id int, sort int);
insert into _t_prices values (1, 5);

create or replace function pg_temp.notify_site_publish()
returns trigger
language plpgsql
as $$
declare
  tok  text := 'TESTTOKEN';
  v_fn text;
begin
  select format('%I.%I', n.nspname, p.proname) into v_fn
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where p.proname = 'http_post' and n.nspname in ('net', 'extensions')
   order by array_position(array['net', 'extensions'], n.nspname)
   limit 1;
  if v_fn is null then
    raise warning 'pg_net missing';
    return null;
  end if;
  begin
    execute format(
      'select %s(url := $1, headers := $2, body := $3, timeout_milliseconds := $4)',
      v_fn)
      using
        'https://example.invalid/dispatch',
        jsonb_build_object('Authorization', 'Bearer ' || tok,
                           'Accept', 'application/vnd.github+json',
                           'Content-Type', 'application/json'),
        jsonb_build_object('event_type', 'content_changed',
                           'client_payload', jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP)),
        5000;
  exception when others then
    raise warning 'notify_site_publish: %', sqlerrm;
  end;
  return null;
end;
$$;

create trigger _t_trg after update on _t_prices
  for each statement execute function pg_temp.notify_site_publish();

update _t_prices set sort = sort where id = 1;

select count(*) as queued_requests,
       max(url) as url,
       max(headers->>'Authorization') as auth_header,
       max(body::text) as body
  from net.http_request_queue;

rollback;
