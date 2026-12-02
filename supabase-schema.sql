create table if not exists public.erp_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Textile workspace',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.erp_workspace_members (
  workspace_id uuid not null references public.erp_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create unique index if not exists erp_workspace_one_membership_per_user
  on public.erp_workspace_members(user_id);

create table if not exists public.erp_workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.erp_workspaces(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, email)
);

create table if not exists public.erp_user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.erp_workspaces enable row level security;
alter table public.erp_workspace_members enable row level security;
alter table public.erp_workspace_invites enable row level security;
alter table public.erp_user_profiles enable row level security;

create or replace function public.erp_is_workspace_member(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.erp_workspace_members
    where workspace_id = target_workspace_id
      and user_id = (select auth.uid())
  );
$$;

create or replace function public.erp_is_workspace_owner(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.erp_workspace_members
    where workspace_id = target_workspace_id
      and user_id = (select auth.uid())
      and role = 'owner'
  );
$$;

create or replace function public.erp_get_or_create_workspace()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_email text;
  target_workspace_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  select workspace_id into target_workspace_id
  from public.erp_workspace_members
  where user_id = current_user_id;

  if target_workspace_id is not null then
    return target_workspace_id;
  end if;

  select lower(email) into current_email
  from auth.users
  where id = current_user_id;

  select workspace_id into target_workspace_id
  from public.erp_workspace_invites
  where email = current_email
  order by created_at
  limit 1;

  if target_workspace_id is not null then
    insert into public.erp_workspace_members (workspace_id, user_id, role)
    values (target_workspace_id, current_user_id, 'member');

    delete from public.erp_workspace_invites
    where workspace_id = target_workspace_id
      and email = current_email;

    return target_workspace_id;
  end if;

  insert into public.erp_workspaces (name)
  values ('Textile workspace')
  returning id into target_workspace_id;

  insert into public.erp_workspace_members (workspace_id, user_id, role)
  values (target_workspace_id, current_user_id, 'owner');

  return target_workspace_id;
end;
$$;

create or replace function public.erp_invite_workspace_member(target_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_workspace_id uuid;
  invited_user_id uuid;
  normalized_email text := lower(trim(target_email));
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  select workspace_id into target_workspace_id
  from public.erp_workspace_members
  where user_id = current_user_id
    and role = 'owner';

  if target_workspace_id is null then
    raise exception 'Only the workspace owner can invite team members.';
  end if;

  if normalized_email is null or normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Enter a valid email address.';
  end if;

  select id into invited_user_id
  from auth.users
  where lower(email) = normalized_email
  limit 1;

  if invited_user_id is not null then
    if exists (
      select 1 from public.erp_workspace_members
      where user_id = invited_user_id
        and workspace_id <> target_workspace_id
    ) then
      raise exception 'That account already belongs to another workspace.';
    end if;

    insert into public.erp_workspace_members (workspace_id, user_id, role)
    values (target_workspace_id, invited_user_id, 'member')
    on conflict (workspace_id, user_id) do nothing;

    return 'member_added';
  end if;

  insert into public.erp_workspace_invites (workspace_id, email)
  values (target_workspace_id, normalized_email)
  on conflict (workspace_id, email) do nothing;

  return 'invite_pending';
end;
$$;

create or replace function public.erp_list_workspace_members()
returns table (user_id uuid, email text, role text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_workspace_id uuid;
begin
  select member.workspace_id into target_workspace_id
  from public.erp_workspace_members as member
  where member.user_id = auth.uid();

  if target_workspace_id is null then
    raise exception 'Workspace membership was not found.';
  end if;

  return query
  select member.user_id, auth_user.email::text, member.role, member.created_at
  from public.erp_workspace_members as member
  join auth.users as auth_user on auth_user.id = member.user_id
  where member.workspace_id = target_workspace_id
  order by member.created_at;
end;
$$;

create or replace function public.erp_list_workspace_invites()
returns table (email text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_workspace_id uuid;
begin
  select member.workspace_id into target_workspace_id
  from public.erp_workspace_members as member
  where member.user_id = auth.uid()
    and member.role = 'owner';

  if target_workspace_id is null then
    raise exception 'Only the workspace owner can view pending invitations.';
  end if;

  return query
  select invite.email, invite.created_at
  from public.erp_workspace_invites as invite
  where invite.workspace_id = target_workspace_id
  order by invite.created_at;
end;
$$;

create or replace function public.erp_remove_workspace_member(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_workspace_id uuid;
begin
  select workspace_id into target_workspace_id
  from public.erp_workspace_members
  where user_id = auth.uid()
    and role = 'owner';

  if target_workspace_id is null then
    raise exception 'Only the workspace owner can remove team members.';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'The workspace owner cannot remove themselves.';
  end if;

  delete from public.erp_workspace_members
  where workspace_id = target_workspace_id
    and user_id = target_user_id
    and role = 'member';
end;
$$;

drop policy if exists "Workspace members can read workspace data" on public.erp_workspaces;
create policy "Workspace members can read workspace data"
  on public.erp_workspaces for select to authenticated
  using (public.erp_is_workspace_member(id));

drop policy if exists "Workspace members can update workspace data" on public.erp_workspaces;
create policy "Workspace members can update workspace data"
  on public.erp_workspaces for update to authenticated
  using (public.erp_is_workspace_member(id))
  with check (public.erp_is_workspace_member(id));

drop policy if exists "Workspace members can read membership" on public.erp_workspace_members;
create policy "Workspace members can read membership"
  on public.erp_workspace_members for select to authenticated
  using (user_id = (select auth.uid()) or public.erp_is_workspace_member(workspace_id));

drop policy if exists "Users can read their own profile" on public.erp_user_profiles;
create policy "Users can read their own profile"
  on public.erp_user_profiles for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can insert their own profile" on public.erp_user_profiles;
create policy "Users can insert their own profile"
  on public.erp_user_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can update their own profile" on public.erp_user_profiles;
create policy "Users can update their own profile"
  on public.erp_user_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.erp_workspaces from anon, authenticated;
grant select, update on public.erp_workspaces to authenticated;
revoke all on public.erp_workspace_members from anon, authenticated;
grant select on public.erp_workspace_members to authenticated;
revoke all on public.erp_workspace_invites from anon, authenticated;
revoke all on public.erp_user_profiles from anon, authenticated;
grant select, insert, update on public.erp_user_profiles to authenticated;

revoke execute on function public.erp_is_workspace_member(uuid) from public, anon;
revoke execute on function public.erp_is_workspace_owner(uuid) from public, anon;
revoke execute on function public.erp_get_or_create_workspace() from public, anon;
revoke execute on function public.erp_invite_workspace_member(text) from public, anon;
revoke execute on function public.erp_list_workspace_members() from public, anon;
revoke execute on function public.erp_list_workspace_invites() from public, anon;
revoke execute on function public.erp_remove_workspace_member(uuid) from public, anon;
grant execute on function public.erp_is_workspace_member(uuid) to authenticated;
grant execute on function public.erp_is_workspace_owner(uuid) to authenticated;
grant execute on function public.erp_get_or_create_workspace() to authenticated;
grant execute on function public.erp_invite_workspace_member(text) to authenticated;
grant execute on function public.erp_list_workspace_members() to authenticated;
grant execute on function public.erp_list_workspace_invites() to authenticated;
grant execute on function public.erp_remove_workspace_member(uuid) to authenticated;
