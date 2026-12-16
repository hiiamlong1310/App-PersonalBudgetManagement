-- Chạy MỘT LẦN trong Supabase → SQL Editor. Chạy lại được (idempotent).
-- Mỗi tài khoản có tập file riêng (path = 'transactions/2026-11.csv', 'budgets.csv', 'settings.json'…),
-- trình duyệt chỉ ĐỌC trực tiếp; mọi lần ghi đi qua 2 hàm dưới đây (kiểm quyền + khoá lạc quan bằng version).

create table if not exists public.files (
  user_id    uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  path       text   not null check (length(path) between 1 and 200),
  content    text   not null,
  version    bigint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, path)
);
alter table public.files enable row level security;
drop policy if exists files_select_own on public.files;
create policy files_select_own on public.files for select to authenticated using (user_id = auth.uid());
-- Không có policy insert/update/delete: trình duyệt không ghi thẳng được.
revoke all on public.files from anon;
revoke insert, update, delete on public.files from authenticated;
grant select on public.files to authenticated;

-- Ghi 1 file. p_expected = null: file chưa tồn tại; ngược lại phải đúng version hiện tại, sai → HTTP 409.
create or replace function public.put_file(p_path text, p_content text, p_expected bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cur bigint;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = 'PT401'; end if;
  if length(p_content) > 4000000 then raise exception 'too_large' using errcode = 'PT413'; end if;
  select version into cur from public.files where user_id = uid and path = p_path for update;
  if cur is null then
    if p_expected is not null then raise exception 'conflict' using errcode = 'PT409'; end if;
    begin
      insert into public.files(user_id, path, content) values (uid, p_path, p_content);
    exception when unique_violation then raise exception 'conflict' using errcode = 'PT409';
    end;
    return 1;
  end if;
  if p_expected is distinct from cur then raise exception 'conflict' using errcode = 'PT409'; end if;
  update public.files set content = p_content, version = cur + 1, updated_at = now() where user_id = uid and path = p_path;
  return cur + 1;
end $$;

-- Ghi/xoá nhiều file trong một giao dịch. p_changes = [{path, content} | {path, delete:true}]. Trả {path: version}.
create or replace function public.put_files(p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c jsonb; res jsonb := '{}'::jsonb; v bigint;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = 'PT401'; end if;
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) > 200 then raise exception 'bad_request' using errcode = 'PT400'; end if;
  for c in select * from jsonb_array_elements(p_changes) loop
    if coalesce((c->>'delete')::boolean, false) then
      delete from public.files where user_id = uid and path = c->>'path';
    else
      if length(c->>'content') > 4000000 then raise exception 'too_large' using errcode = 'PT413'; end if;
      insert into public.files(user_id, path, content) values (uid, c->>'path', c->>'content')
        on conflict (user_id, path) do update set content = excluded.content, version = public.files.version + 1, updated_at = now()
        returning version into v;
      res := res || jsonb_build_object(c->>'path', v);
    end if;
  end loop;
  return res;
end $$;
revoke all on function public.put_file(text, text, bigint) from public, anon;
revoke all on function public.put_files(jsonb) from public, anon;
grant execute on function public.put_file(text, text, bigint) to authenticated;
grant execute on function public.put_files(jsonb) to authenticated;

-- Mã mời: chỉ người biết mã mới tạo được tài khoản. Bảng không có policy → trình duyệt không đọc được.
create table if not exists public.app_config (
  id int primary key default 1 check (id = 1),
  invite_code text not null
);
alter table public.app_config enable row level security;
revoke all on public.app_config from anon, authenticated;
insert into public.app_config(invite_code) values ('DOI-MA-MOI-NAY') on conflict (id) do nothing;
-- Đổi mã mời:  update public.app_config set invite_code = 'MA-CUA-BAN' where id = 1;

create or replace function public.check_invite() returns trigger
language plpgsql security definer set search_path = public as $$
declare code text;
begin
  select invite_code into code from public.app_config where id = 1;
  if code is null or code = '' or coalesce(new.raw_user_meta_data->>'invite', '') <> code then
    raise exception 'invite_invalid';
  end if;
  return new;
end $$;
drop trigger if exists check_invite on auth.users;
create trigger check_invite before insert on auth.users for each row execute function public.check_invite();
