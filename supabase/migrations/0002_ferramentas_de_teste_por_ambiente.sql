-- 0002 — Ferramentas de teste travadas pelo próprio banco.
--
-- Uma chave por banco diz se as ferramentas de teste (funções que apagam ou reescrevem dados
-- para testar) podem rodar: LIGADA na homologação, DESLIGADA na produção. Quem liga e desliga
-- é o scripts/migrar.mjs, com a service_role, logo depois de aplicar as migrations.
--   privado.ambiente                      uma linha; ferramentas_de_teste = false por padrão
--   privado.exigir_ferramentas_de_teste() primeira linha de toda função "só para testes"
--   public.definir_ferramentas_de_teste() só a service_role chama
--   public.ferramentas_de_teste_ligadas() a tela pergunta antes de mostrar um botão de teste
--
-- Este arquivo não é executado por nenhum agente, build ou automação. Quem aplica é o Mario:
-- `npm run migrar:homologacao` e, depois de testada, `npm run migrar:producao`.

create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table if not exists privado.ambiente (
  id                   boolean primary key default true check (id),
  ferramentas_de_teste boolean not null default false,
  alterado_em          timestamptz not null default now()
);
alter table privado.ambiente enable row level security;
revoke all on privado.ambiente from public, anon, authenticated;
insert into privado.ambiente (id) values (true) on conflict (id) do nothing;

create or replace function privado.exigir_ferramentas_de_teste()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce((select a.ferramentas_de_teste from privado.ambiente a where a.id), false) then
    raise exception 'Ferramentas de teste desligadas neste banco.';
  end if;
end;
$$;
revoke execute on function privado.exigir_ferramentas_de_teste() from public, anon, authenticated;

create or replace function public.definir_ferramentas_de_teste(p_ligar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update privado.ambiente set ferramentas_de_teste = coalesce(p_ligar, false), alterado_em = now()
   where id;
end;
$$;
revoke execute on function public.definir_ferramentas_de_teste(boolean) from public, anon, authenticated;
grant execute on function public.definir_ferramentas_de_teste(boolean) to service_role;

create or replace function public.ferramentas_de_teste_ligadas()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select a.ferramentas_de_teste from privado.ambiente a where a.id), false);
$$;
revoke execute on function public.ferramentas_de_teste_ligadas() from public, anon, authenticated;
grant execute on function public.ferramentas_de_teste_ligadas() to authenticated;
