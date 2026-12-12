-- MILSOFT ADV — Etapa 1 (Base): perfis, papéis e regras de acesso.
-- Rode este arquivo inteiro uma vez no Supabase: SQL Editor → New query → colar → Run.
-- Pode rodar de novo sem problema: ele não apaga dados.

-- 1) Perfis de quem usa o sistema
create table if not exists public.perfis (
  id         uuid primary key references auth.users(id) on delete cascade,
  nome       text not null default '',
  email      text not null default '',
  papel      text not null default 'pendente'
             check (papel in ('admin','advogado','secretario','parceiro','pendente')),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

-- 2) Quem é administrador (usada pelas regras abaixo)
create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel = 'admin' and ativo);
$$;

-- 3) Quem tem acesso liberado (qualquer papel menos 'pendente', e ativo)
create or replace function public.tem_acesso()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel <> 'pendente' and ativo);
$$;

-- 4) Ao criar uma conta, cria o perfil. A PRIMEIRA conta vira administrador; as outras ficam aguardando liberação.
create or replace function public.novo_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome, email, papel)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nome', ''),
    coalesce(new.email, ''),
    case when exists (select 1 from public.perfis) then 'pendente' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.novo_perfil();

-- 5) Só o administrador muda papel e situação; ninguém tira o próprio acesso de administrador.
create or replace function public.proteger_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.papel is distinct from old.papel or new.ativo is distinct from old.ativo or new.email is distinct from old.email) then
    if not public.eh_admin() then
      raise exception 'Somente o administrador pode alterar papel ou situação.';
    end if;
    if old.id = auth.uid() and (new.papel <> 'admin' or not new.ativo) then
      raise exception 'Você não pode remover o seu próprio acesso de administrador.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists antes_de_alterar_perfil on public.perfis;
create trigger antes_de_alterar_perfil before update on public.perfis
  for each row execute function public.proteger_perfil();

-- 6) Regras de acesso (RLS)
alter table public.perfis enable row level security;

drop policy if exists "ver o proprio perfil ou admin ve todos" on public.perfis;
create policy "ver o proprio perfil ou admin ve todos" on public.perfis
  for select to authenticated using (id = auth.uid() or public.tem_acesso());

drop policy if exists "editar o proprio nome ou admin edita todos" on public.perfis;
create policy "editar o proprio nome ou admin edita todos" on public.perfis
  for update to authenticated using (id = auth.uid() or public.eh_admin())
  with check (id = auth.uid() or public.eh_admin());

-- Ninguém apaga nem insere perfis pelo site (inserção é só pelo gatilho acima).
revoke insert, delete on public.perfis from anon, authenticated;
revoke all on public.perfis from anon;

-- 7) Registro de atividades (quem fez o quê) — base para auditoria dos próximos módulos
create table if not exists public.atividades (
  id         bigint generated always as identity primary key,
  usuario    uuid not null default auth.uid() references public.perfis(id) on delete cascade,
  acao       text not null,
  detalhe    text not null default '',
  criado_em  timestamptz not null default now()
);
alter table public.atividades enable row level security;

drop policy if exists "registrar a propria atividade" on public.atividades;
create policy "registrar a propria atividade" on public.atividades
  for insert to authenticated with check (usuario = auth.uid() and public.tem_acesso());

drop policy if exists "admin ve as atividades" on public.atividades;
create policy "admin ve as atividades" on public.atividades
  for select to authenticated using (public.eh_admin() or usuario = auth.uid());

revoke all on public.atividades from anon;
