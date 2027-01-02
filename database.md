# Banco de dados — fila de migrations

Fila de migrations do Gestão Contábil Carrera. **Só o Mario aplica**, rodando ele mesmo
`npm run migrar:homologacao` e, depois de testada, `npm run migrar:producao`. Nenhum agente,
tarefa de build ou automação altera qualquer banco do produto. O produto tem **dois bancos**:
homologação (`mppyduiclweffhmfvmzz`) e produção (`wjccwtpionrorgkozsbr`).

O histórico anterior (scripts §1-A a §1-Q rodados pelo editor SQL até 31/12/2026) está em
`docs/DATABASE.md`, fora do git. A partir da migration `0001_inicial.sql` (foto da estrutura da
produção nessa data), **toda mudança de banco é uma migration**.

## Como funciona

1. Toda mudança de banco nasce como migration versionada em `supabase/migrations/`. Esse
   arquivo é a **fonte canônica**: é o que recria um ambiente do zero e o que a CI confere.
2. O mesmo SQL é publicado aqui, em um bloco por migration, para revisão.
3. Você revisa e aplica com os `migrar:*` (abaixo), que roda as migrations ainda não aplicadas,
   na ordem, e registra no banco o que aplicou. A caixa correspondente é marcada por você ou,
   com sua autorização expressa para aquele bloco, pelo Claude. Aplicar segue sendo só seu.
4. Nenhum bloco é editado depois de aplicado em qualquer ambiente. Correção vira uma
   migration nova, com número próprio.

Ordem de execução é a ordem numérica dos arquivos. Migration nova usa sempre o maior número
existente + 1: o `db push` recusa arquivo com número menor que o último aplicado, então
buraco na numeração nunca é preenchido.

O editor SQL do Supabase não é mais o caminho: o que roda por lá não entra no histórico de
migrations e faz o `db push` seguinte tentar aplicar de novo.

Convenções do SQL (nomes, `bigserial`, FKs, RLS por grupo, GRANT obrigatório) seguem as de
`docs/DATABASE.md`. Toda função nova: `revoke execute ... from public, anon, authenticated` e
`grant execute` explícito só para quem precisa. Tabela nova: RLS habilitada na mesma migration
e incluída em `TABELAS` de `scripts/backup-banco.mjs`.

## Convenção de cada bloco

O bloco abaixo é **gabarito**, não registro: as caixas dele ficam sempre vazias. O que se marca
são os blocos da seção "Fila". O cabeçalho `APLICADO` vale para a produção.

```
### NNNN_nome_do_arquivo.sql   [ PENDENTE | APLICADO ]
Arquivo: supabase/migrations/NNNN_nome_do_arquivo.sql
Banco: homologação [ ]  produção [ ]
O que muda: uma linha em português.
Reversão: como desfazer, ou "irreversível" quando for o caso.

```sql
-- SQL aqui
```
```

## Antes de executar

- [ ] A migration foi aplicada e testada na homologação.
- [ ] Existe backup recente; o `migrar:producao` faz um antes de aplicar.
- [ ] A linha "Reversão" foi lida e é aceitável.

## Como aplicar

No seu computador, na pasta do projeto:

```
npm run migrar:homologacao
npm run migrar:producao
```

O primeiro, ainda na branch do PR, aplica na homologação (lê `BANCO_URL_MIGRACOES` do
`.env.homologacao.local`, recusa se for o endereço da produção) e liga as ferramentas de teste.
Teste com `npm run dev`. O segundo, depois do merge e com a `main` atualizada (`git checkout
main` e `git pull`), faz o backup da produção em `.backups/`, mostra o `--dry-run` (confira se
são exatamente as migrations `PENDENTE`), pede que você digite `producao` e só então aplica.
Não use `npx supabase db push` direto: ele vai para a produção sem backup nem confirmação.

Na primeira vez, para a produção: `npx supabase login` e
`npx supabase link --project-ref wjccwtpionrorgkozsbr` (este pede a senha do banco).

---

## Fila

### 0001_inicial.sql   [ APLICADO ]
Arquivo: supabase/migrations/0001_inicial.sql
Banco: homologação [x]  produção [x]
O que muda: recria a estrutura atual da produção (51 tabelas, funções, views, gatilhos, RLS, políticas e permissões) num banco vazio. Na produção já existe: é só marcada como aplicada, com `npx supabase@2.117.0 migration repair --status applied 0001 --linked`.
Reversão: na homologação, recriar o projeto. Na produção, não se aplica (não muda nada lá).

```sql
-- 0001 — Estrutura inicial: foto do schema public da PRODUÇÃO em 31/12/2026.
--
-- Até aqui o banco foi montado pelo editor SQL (scripts §1-A a §1-Q de docs/DATABASE.md).
-- Este arquivo recria a mesma estrutura num banco vazio (homologação): tabelas, sequências,
-- funções, views, gatilhos (inclusive o de auth.users), RLS, políticas, permissões e
-- comentários. Gerado a partir do catálogo da produção, só com consultas de leitura.
-- Não tem dados.
--
-- Na produção ele já está aplicado: é marcado como aplicado uma vez, pelo Mario, com
--   npx supabase@2.117.0 migration repair --status applied 0001 --linked
--
-- Este arquivo não é executado por nenhum agente, build ou automação. Quem aplica é o Mario:
-- `npm run migrar:homologacao` e, depois de testada, `npm run migrar:producao`.

set check_function_bodies = false;
select pg_catalog.set_config('search_path', 'public, extensions', false);

-- ── Sequências (as das colunas identity nascem com a tabela) ─────────────
create sequence if not exists public.class_bp_dre_subgrupo_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.class_dfc_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.class_dmpl_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.class_imobilizado_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.class_indicador_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.df_campo_calculado_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.df_campo_calculado_operando_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.dfc_ajuste_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.dmpl_movimentacao_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.dmpl_movimentacao_valor_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.grupo_empresarial_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_bpdre_item_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_campo_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_campo_operando_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_detalhe_conta_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_detalhe_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_detalhe_item_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_explicativa_bp_dre_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_explicativa_bp_dre_itens_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_explicativa_bp_dre_variaveis_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_invest_conta_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_invest_investida_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_invest_subnota_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_invest_valor_mensal_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_invest_wrapper_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_invest_wrapper_item_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_pl_linha_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_pl_subnota_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_variavel_operando_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.nota_wrapper_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.razao_importacao_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.razao_lancamento_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.user_grupo_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;
create sequence if not exists public.user_perfil_id_seq as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1;

-- ── Funções ──────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_bloqueia_troca_grupo()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.id_grupo_empresarial is distinct from old.id_grupo_empresarial then
    raise exception 'Não é permitido mudar o grupo empresarial de um registro existente (%).', tg_table_name;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_grupo_invest_investida()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if public.fn_grupo_empresa(new.id_empresa_investida) is distinct from public.fn_grupo_nota(new.id_nota_explicativa_bp_dre) then
    raise exception 'A investida pertence a outro grupo empresarial.';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_grupo_nota_campo_operando()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.id_class_nota_explicativa is not null
     and public.fn_grupo_class_ne(new.id_class_nota_explicativa) is distinct from
         public.fn_grupo_nota((select id_nota_explicativa_bp_dre from public.nota_campo where id = new.id_nota_campo)) then
    raise exception 'A nota explicativa do operando pertence a outro grupo empresarial.';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_grupo_nota_detalhe()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.id_class_nota_explicativa is not null
     and public.fn_grupo_class_ne(new.id_class_nota_explicativa) is distinct from public.fn_grupo_nota(new.id_nota_explicativa_bp_dre) then
    raise exception 'A classificação da linha pertence a outro grupo empresarial.';
  end if;
  if new.id_nota_wrapper is not null
     and public.fn_grupo_nota_wrapper(new.id_nota_wrapper) is distinct from public.fn_grupo_nota(new.id_nota_explicativa_bp_dre) then
    raise exception 'O wrapper da linha pertence a outro grupo empresarial.';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_grupo_nota_itens()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if public.fn_grupo_class_ne(new.id_class_nota_explicativa) is distinct from public.fn_grupo_nota(new.id_nota_explicativa_bp_dre) then
    raise exception 'A nota explicativa escolhida pertence a outro grupo empresarial.';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_grupo_nota_wrappers()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if public.fn_grupo_nota_wrapper(new.id_nota_wrapper) is distinct from public.fn_grupo_nota(new.id_nota_explicativa_bp_dre) then
    raise exception 'O wrapper escolhido pertence a outro grupo empresarial.';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_grupo_plano_itens()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.id_class_nota_explicativa is not null
     and public.fn_grupo_class_ne(new.id_class_nota_explicativa) is distinct from public.fn_grupo_plano(new.id_plano_contas) then
    raise exception 'A nota explicativa escolhida não pertence ao grupo empresarial deste plano de contas.';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_grupo_vigencia()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if public.fn_grupo_empresa(new.empresa_id) is distinct from public.fn_grupo_plano(new.plano_contas_id) then
    raise exception 'A empresa e o plano de contas pertencem a grupos empresariais diferentes.';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_grupo_wrapper_operando()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if public.fn_grupo_class_ne(new.id_class_nota_explicativa) is distinct from public.fn_grupo_nota_wrapper(new.id_nota_wrapper) then
    raise exception 'A nota explicativa do operando pertence a outro grupo empresarial.';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_nivel_indicador()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_nivel smallint;
  v_esperado smallint := case tg_table_name when 'plano_contas_itens' then 2 else 1 end;
begin
  if new.id_class_indicador is null then
    return new;
  end if;
  select nivel into v_nivel from public.class_indicador where id = new.id_class_indicador;
  if v_nivel is distinct from v_esperado then
    raise exception 'Papel de indicador de nível % não pode ser usado aqui (esperado nível %).',
      v_nivel, v_esperado;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_chk_uso_dfc()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_uso      text;
  v_esperado text := 'bp';
begin
  if new.id_class_dfc is null then
    return new;
  end if;
  select uso into v_uso from public.class_dfc where id = new.id_class_dfc;
  -- IF aninhado: o PL/pgSQL não interrompe o "and", e class_bp_dre não tem id_class_subgrupo
  if tg_table_name = 'plano_contas_itens' then
    if exists (select 1 from public.class_subgrupo s
                where s.id = new.id_class_subgrupo and upper(s.sigla_subgrupo) in ('RES', 'RESULTADO')) then
      v_esperado := 'dre';
    end if;
  end if;
  if v_uso is distinct from v_esperado then
    raise exception 'Papel da DFC de uso "%" não pode ser usado aqui (esperado "%").', v_uso, v_esperado;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_dashboard_detalhe(p_ano integer, p_empresas integer[], p_mes integer, p_id_class_bp_dre bigint)
 RETURNS TABLE(conta text, reduzido bigint, descricao text, saldo_anterior double precision, val_debito double precision, val_credito double precision, saldo_atual double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select bi.conta, min(bi.reduzido), min(bi.descricao),
         sum(bi.saldo_anterior)::double precision, sum(bi.val_debito)::double precision,
         sum(bi.val_credito)::double precision,    sum(bi.saldo_atual)::double precision
    from public.plano_contas_vigencia v
    join public.balancete b           on b.vigencia_id = v.id
    join public.balancete_itens bi    on bi.balancete_id = b.id
    join public.plano_contas_itens pi on pi.id_plano_contas = v.plano_contas_id
                                     and pi.conta = bi.conta
   where v.ano_vigencia = p_ano
     and v.empresa_id = any (p_empresas)
     and b.mes = p_mes
     and pi.id_class_bp_dre = p_id_class_bp_dre
   group by bi.conta
$function$;

CREATE OR REPLACE FUNCTION public.fn_dashboard_resumo(p_ano integer, p_empresas integer[])
 RETURNS TABLE(mes integer, id_class_bp_dre bigint, id_class_subgrupo bigint, sigla_subgrupo text, saldo double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select b.mes::integer, pi.id_class_bp_dre, pi.id_class_subgrupo,
         sg.sigla_subgrupo::text, sum(bi.saldo_atual)::double precision
    from public.plano_contas_vigencia v
    join public.balancete b            on b.vigencia_id = v.id
    join public.balancete_itens bi     on bi.balancete_id = b.id
    join public.plano_contas_itens pi  on pi.id_plano_contas = v.plano_contas_id
                                      and pi.conta = bi.conta
    left join public.class_subgrupo sg on sg.id = pi.id_class_subgrupo
   where v.ano_vigencia = p_ano
     and v.empresa_id = any (p_empresas)
     and pi.id_class_bp_dre is not null
   group by b.mes, pi.id_class_bp_dre, pi.id_class_subgrupo, sg.sigla_subgrupo
$function$;

CREATE OR REPLACE FUNCTION public.fn_grupo_class_ne(p_id bigint)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select id_grupo_empresarial from public.class_nota_explicativa where id = p_id $function$;

CREATE OR REPLACE FUNCTION public.fn_grupo_criar(p_nome text, p_nome_logo text DEFAULT NULL::text, p_formatos text[] DEFAULT NULL::text[])
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id bigint;
begin
  if not public.fn_is_interno() then
    raise exception 'Somente usuários internos podem criar grupos empresariais.';
  end if;
  if coalesce(btrim(p_nome), '') = '' then
    raise exception 'Informe o nome do grupo.';
  end if;
  insert into public.grupo_empresarial (nome, nome_logo, formatos_balancete)
  values (btrim(p_nome), nullif(btrim(p_nome_logo), ''), p_formatos)
  returning id into v_id;
  insert into public.user_grupo (id_user, id_grupo_empresarial)
  select u.id, v_id from public.users u where u.tp_perfil in ('super_usuario', 'usuario')
  on conflict (id_user, id_grupo_empresarial) do nothing;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_grupo_empresa(p_id integer)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select id_grupo_empresarial from public.empresa where id = p_id $function$;

CREATE OR REPLACE FUNCTION public.fn_grupo_nota(p_id bigint)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select e.id_grupo_empresarial
    from public.nota_explicativa_bp_dre n
    join public.empresa e on e.id = n.id_empresa
   where n.id = p_id $function$;

CREATE OR REPLACE FUNCTION public.fn_grupo_nota_wrapper(p_id bigint)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select id_grupo_empresarial from public.nota_wrapper where id = p_id $function$;

CREATE OR REPLACE FUNCTION public.fn_grupo_plano(p_id integer)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select id_grupo_empresarial from public.plano_contas where id = p_id $function$;

CREATE OR REPLACE FUNCTION public.fn_grupos_usuario()
 RETURNS SETOF bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select id_grupo_empresarial from public.user_grupo where id_user = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION public.fn_indicadores_conta(p_ano integer, p_empresas integer[])
 RETURNS TABLE(mes integer, sigla_indicador text, saldo double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select b.mes::integer, ci.sigla_indicador::text, sum(bi.saldo_atual)::double precision
    from public.plano_contas_vigencia v
    join public.balancete b           on b.vigencia_id = v.id
    join public.balancete_itens bi    on bi.balancete_id = b.id
    join public.plano_contas_itens pi on pi.id_plano_contas = v.plano_contas_id
                                     and pi.conta = bi.conta
    join public.class_indicador ci    on ci.id = pi.id_class_indicador
   where v.ano_vigencia = p_ano
     and v.empresa_id = any (p_empresas)
     and pi.id_class_indicador is not null
   group by b.mes, ci.sigla_indicador
$function$;

CREATE OR REPLACE FUNCTION public.fn_is_interno()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select u.tp_perfil in ('super_usuario', 'usuario')
                     from public.users u where u.id = auth.uid()), false)
$function$;

CREATE OR REPLACE FUNCTION public.fn_is_super()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select u.tp_perfil = 'super_usuario'
                     from public.users u where u.id = auth.uid()), false)
$function$;

CREATE OR REPLACE FUNCTION public.fn_nota_detalhe_salvar(p_id_nota bigint, p_id_subgrupo bigint, p_id_class_ne bigint, p_id_wrapper bigint, p_id_bp_dre bigint, p_titulo text, p_itens jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_id   bigint;
  v_item bigint;
  r      record;
begin
  if not public.fn_is_interno() then
    raise exception 'Somente usuário interno altera o detalhamento.';
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) > 200 then
    raise exception 'Lista de sub-linhas inválida (máximo de 200).';
  end if;

  delete from public.nota_detalhe d
   where d.id_nota_explicativa_bp_dre = p_id_nota
     and d.id_class_subgrupo = p_id_subgrupo
     and d.id_class_nota_explicativa is not distinct from p_id_class_ne
     and d.id_nota_wrapper is not distinct from p_id_wrapper
     and d.id_class_bp_dre is not distinct from p_id_bp_dre;

  if jsonb_array_length(p_itens) = 0 then
    return null;
  end if;

  insert into public.nota_detalhe
    (id_nota_explicativa_bp_dre, id_class_subgrupo, id_class_nota_explicativa, id_nota_wrapper, id_class_bp_dre, titulo)
  values (p_id_nota, p_id_subgrupo, p_id_class_ne, p_id_wrapper, p_id_bp_dre, p_titulo)
  returning id into v_id;

  for r in
    select e.value as item, e.ordinality as ordem from jsonb_array_elements(p_itens) with ordinality as e
  loop
    if jsonb_typeof(r.item -> 'contas') is distinct from 'array' then
      raise exception 'Sub-linha sem a lista de contas.';
    end if;
    insert into public.nota_detalhe_item (id_nota_detalhe, descricao, ordem)
    values (v_id, r.item ->> 'descricao', r.ordem)
    returning id into v_item;

    insert into public.nota_detalhe_conta (id_nota_detalhe, id_nota_detalhe_item, conta)
    select v_id, v_item, c from jsonb_array_elements_text(r.item -> 'contas') as c;
  end loop;

  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_razao_importar(p_empresa_id integer, p_ano integer, p_mes integer, p_fonte text, p_arquivo text, p_usuario text, p_itens jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_id bigint;
begin
  if not public.fn_is_interno() then
    raise exception 'Somente usuário interno importa razão.';
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) > 20000 then
    raise exception 'Lista de lançamentos inválida (máximo de 20.000 por mês).';
  end if;

  delete from public.razao_importacao
   where empresa_id = p_empresa_id and ano = p_ano and mes = p_mes;

  insert into public.razao_importacao (empresa_id, ano, mes, fonte, nome_arquivo, user_importacao)
  values (p_empresa_id, p_ano, p_mes, p_fonte, p_arquivo, p_usuario)
  returning id into v_id;

  insert into public.razao_lancamento
    (id_razao_importacao, empresa_id, ano, mes, data, conta, historico, debito, credito,
     contrapartida, lote_origem, tipo_imob, fl_tipo_manual, fl_sem_caixa)
  select v_id, p_empresa_id, p_ano, p_mes, r.data, r.conta, coalesce(r.historico, ''),
         coalesce(r.debito, 0), coalesce(r.credito, 0), r.contrapartida, r.lote_origem,
         r.tipo_imob, coalesce(r.fl_tipo_manual, false), coalesce(r.fl_sem_caixa, false)
    from jsonb_to_recordset(p_itens) as r(
           data date, conta text, historico text, debito numeric, credito numeric,
           contrapartida text, lote_origem text, tipo_imob text,
           fl_tipo_manual boolean, fl_sem_caixa boolean);

  update public.razao_importacao i
     set qtd_lancamentos = s.n, total_debito = s.d, total_credito = s.c
    from (select count(*) n, coalesce(sum(debito), 0) d, coalesce(sum(credito), 0) c
            from public.razao_lancamento where id_razao_importacao = v_id) s
   where i.id = v_id;

  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.users (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$function$;

-- ── Tabelas ──────────────────────────────────────────────────────────────
create table public."OLD_conta_natureza" (
  id bigint generated by default as identity (sequence name public.papel_trabalho_subgrupo_id_seq),
  id_conta_grupo bigint not null,
  sigla_natureza text,
  desc_natureza text,
  created_at timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text),
  constraint papel_trabalho_subgrupo_pkey PRIMARY KEY (id)
);

create table public.balancete (
  id bigint generated by default as identity (sequence name public.balancete_id_seq),
  vigencia_id bigint not null,
  mes integer not null,
  ano integer not null,
  dt_importacao timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text),
  user_importacao text,
  constraint balancete_ano_check CHECK ((ano >= 2000)),
  constraint balancete_mes_check CHECK (((mes >= 1) AND (mes <= 12))),
  constraint balancete_pkey PRIMARY KEY (id),
  constraint balancete_empresa_id_mes_ano_key UNIQUE (vigencia_id, mes, ano)
);

create table public.balancete_itens (
  id bigint generated by default as identity (sequence name public.balancete_itens_id_seq),
  balancete_id bigint not null,
  reduzido bigint not null,
  conta text not null,
  descricao text not null,
  saldo_anterior double precision default 0 not null,
  val_debito double precision default 0 not null,
  val_credito double precision default 0 not null,
  saldo_atual double precision default 0 not null,
  constraint balancete_itens_pkey PRIMARY KEY (id)
);

create table public.bkp_class_papel_trabalho_20261218 (
  id bigint,
  sigla_papel text,
  desc_papel text,
  created_at timestamp with time zone
);

create table public.bkp_plano_contas_itens_papel_20261218 (
  id bigint,
  id_class_papel_trabalho bigint
);

create table public.class_bp_dre (
  id bigint generated by default as identity (sequence name public.class_bp_dre_id_seq),
  desc_bp_dre text not null,
  created_at timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text) not null,
  id_class_indicador bigint,
  id_class_dmpl bigint,
  id_class_dfc bigint,
  constraint class_bp_dre_pkey PRIMARY KEY (id)
);

create table public.class_bp_dre_subgrupo (
  id bigint default nextval('class_bp_dre_subgrupo_id_seq'::regclass) not null,
  id_class_bp_dre bigint not null,
  id_class_subgrupo bigint not null,
  indice integer,
  constraint class_bp_dre_subgrupo_pkey PRIMARY KEY (id),
  constraint class_bp_dre_subgrupo_id_class_bp_dre_id_class_subgrupo_key UNIQUE (id_class_bp_dre, id_class_subgrupo)
);

create table public.class_dfc (
  id bigint default nextval('class_dfc_id_seq'::regclass) not null,
  sigla_dfc text not null,
  desc_dfc text not null,
  atividade text not null,
  uso text not null,
  created_at timestamp with time zone default now(),
  constraint class_dfc_atividade_check CHECK ((atividade = ANY (ARRAY['CAIXA'::text, 'OPERACIONAL'::text, 'INVESTIMENTO'::text, 'FINANCIAMENTO'::text, 'MISTA'::text]))),
  constraint class_dfc_uso_check CHECK ((uso = ANY (ARRAY['bp'::text, 'dre'::text]))),
  constraint class_dfc_pkey PRIMARY KEY (id),
  constraint class_dfc_sigla_dfc_key UNIQUE (sigla_dfc)
);

create table public.class_dmpl (
  id bigint default nextval('class_dmpl_id_seq'::regclass) not null,
  desc_dmpl text not null,
  indice integer default 0 not null,
  fl_resultado boolean default false not null,
  created_at timestamp with time zone default now(),
  constraint class_dmpl_pkey PRIMARY KEY (id)
);

create table public.class_grupo (
  id bigint generated by default as identity (sequence name public.papel_trabalho_grupo_id_seq),
  desc_grupo text not null,
  created_at timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text),
  constraint grupo_papel_trabalho_pkey PRIMARY KEY (id)
);

create table public.class_imobilizado (
  id bigint default nextval('class_imobilizado_id_seq'::regclass) not null,
  desc_imobilizado text not null,
  indice integer default 0 not null,
  taxa_depreciacao numeric(5,2),
  created_at timestamp with time zone default now(),
  constraint class_imobilizado_desc_imobilizado_check CHECK (((length(TRIM(BOTH FROM desc_imobilizado)) >= 1) AND (length(TRIM(BOTH FROM desc_imobilizado)) <= 80))),
  constraint class_imobilizado_taxa_depreciacao_check CHECK (((taxa_depreciacao IS NULL) OR ((taxa_depreciacao >= (0)::numeric) AND (taxa_depreciacao <= (100)::numeric)))),
  constraint class_imobilizado_pkey PRIMARY KEY (id)
);

create table public.class_indicador (
  id bigint default nextval('class_indicador_id_seq'::regclass) not null,
  sigla_indicador text not null,
  desc_indicador text not null,
  created_at timestamp with time zone default now(),
  nivel smallint default 1 not null,
  constraint class_indicador_nivel_chk CHECK ((nivel = ANY (ARRAY[1, 2]))),
  constraint class_indicador_pkey PRIMARY KEY (id),
  constraint class_indicador_sigla_indicador_key UNIQUE (sigla_indicador)
);

create table public.class_nota_explicativa (
  id bigint generated by default as identity (sequence name public.class_ne_id_seq),
  desc_ne text not null,
  created_at timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text) not null,
  id_grupo_empresarial bigint not null,
  constraint class_ne_pkey PRIMARY KEY (id)
);

create table public.class_papel_trabalho (
  id bigint generated by default as identity (sequence name public.papel_trabalho_id_seq),
  sigla_papel text not null,
  desc_papel text not null,
  created_at timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text) not null,
  constraint papel_trabalho_pkey PRIMARY KEY (id)
);

create table public.class_subgrupo (
  id bigint generated by default as identity (sequence name public.class_subgrupo_id_seq),
  id_class_grupo bigint not null,
  sigla_subgrupo text not null,
  desc_subgrupo text not null,
  created_at timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text) not null,
  constraint class_subgrupo_pkey PRIMARY KEY (id)
);

create table public.df_campo_calculado (
  id bigint default nextval('df_campo_calculado_id_seq'::regclass) not null,
  nome text not null,
  tipo_df text not null,
  created_at timestamp with time zone default now(),
  fl_indentado boolean default false not null,
  constraint df_campo_calculado_tipo_df_check CHECK ((tipo_df = ANY (ARRAY['DRE'::text, 'BP'::text]))),
  constraint df_campo_calculado_pkey PRIMARY KEY (id)
);

create table public.df_campo_calculado_operando (
  id bigint default nextval('df_campo_calculado_operando_id_seq'::regclass) not null,
  id_campo_calculado bigint not null,
  id_class_bp_dre bigint,
  id_campo_calculado_ref bigint,
  sinal smallint not null,
  constraint df_campo_calculado_operando_sinal_check CHECK ((sinal = ANY (ARRAY[1, '-1'::integer]))),
  constraint df_campo_operando_exactly_one CHECK ((((id_class_bp_dre IS NOT NULL) AND (id_campo_calculado_ref IS NULL)) OR ((id_class_bp_dre IS NULL) AND (id_campo_calculado_ref IS NOT NULL)))),
  constraint df_campo_calculado_operando_pkey PRIMARY KEY (id)
);

create table public.dfc_ajuste (
  id bigint default nextval('dfc_ajuste_id_seq'::regclass) not null,
  empresa_id integer not null,
  ano_inicio integer not null,
  mes_inicio integer not null,
  ano_fim integer not null,
  mes_fim integer not null,
  descricao text not null,
  valor_operacional numeric(18,2) default 0 not null,
  valor_investimento numeric(18,2) default 0 not null,
  valor_financiamento numeric(18,2) default 0 not null,
  ordem integer default 0 not null,
  created_at timestamp with time zone default now(),
  constraint dfc_ajuste_descricao_check CHECK (((length(TRIM(BOTH FROM descricao)) >= 1) AND (length(TRIM(BOTH FROM descricao)) <= 120))),
  constraint dfc_ajuste_mes_fim_check CHECK (((mes_fim >= 1) AND (mes_fim <= 12))),
  constraint dfc_ajuste_mes_inicio_check CHECK (((mes_inicio >= 1) AND (mes_inicio <= 12))),
  constraint dfc_ajuste_soma_zero_chk CHECK ((((valor_operacional + valor_investimento) + valor_financiamento) = (0)::numeric)),
  constraint dfc_ajuste_trecho_chk CHECK ((((ano_inicio * 100) + mes_inicio) < ((ano_fim * 100) + mes_fim))),
  constraint dfc_ajuste_pkey PRIMARY KEY (id)
);

create table public.dmpl_movimentacao (
  id bigint default nextval('dmpl_movimentacao_id_seq'::regclass) not null,
  empresa_id integer not null,
  ano_inicio integer not null,
  mes_inicio integer not null,
  ano_fim integer not null,
  mes_fim integer not null,
  descricao text not null,
  ordem integer default 0 not null,
  created_at timestamp with time zone default now(),
  atividade_dfc text,
  constraint dmpl_movimentacao_atividade_dfc_chk CHECK ((atividade_dfc = ANY (ARRAY['OPERACIONAL'::text, 'INVESTIMENTO'::text, 'FINANCIAMENTO'::text, 'SEM_CAIXA'::text]))),
  constraint dmpl_movimentacao_descricao_check CHECK (((length(TRIM(BOTH FROM descricao)) >= 1) AND (length(TRIM(BOTH FROM descricao)) <= 120))),
  constraint dmpl_movimentacao_mes_fim_check CHECK (((mes_fim >= 1) AND (mes_fim <= 12))),
  constraint dmpl_movimentacao_mes_inicio_check CHECK (((mes_inicio >= 1) AND (mes_inicio <= 12))),
  constraint dmpl_movimentacao_trecho_chk CHECK ((((ano_inicio * 100) + mes_inicio) < ((ano_fim * 100) + mes_fim))),
  constraint dmpl_movimentacao_pkey PRIMARY KEY (id)
);

create table public.dmpl_movimentacao_valor (
  id bigint default nextval('dmpl_movimentacao_valor_id_seq'::regclass) not null,
  id_dmpl_movimentacao bigint not null,
  id_class_dmpl bigint not null,
  valor numeric(18,2) not null,
  created_at timestamp with time zone default now(),
  constraint dmpl_movimentacao_valor_pkey PRIMARY KEY (id),
  constraint dmpl_movimentacao_valor_id_dmpl_movimentacao_id_class_dmpl_key UNIQUE (id_dmpl_movimentacao, id_class_dmpl)
);

create table public.empresa (
  id integer generated by default as identity (sequence name public.empresa_id_seq),
  abreviacao text not null,
  razao_social text not null,
  cnpj text,
  fl_controladora boolean default false,
  fl_controlada boolean default false,
  fl_ativa boolean default true,
  dt_cadastro timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text),
  fl_consolida boolean default false,
  nome_logo text,
  id_grupo_empresarial bigint not null,
  cod_erp integer not null,
  constraint empresa_pkey PRIMARY KEY (id),
  constraint empresa_grupo_cod_erp_key UNIQUE (id_grupo_empresarial, cod_erp)
);

create table public.grupo_empresarial (
  id bigint default nextval('grupo_empresarial_id_seq'::regclass) not null,
  nome text not null,
  nome_logo text,
  fl_ativo boolean default true not null,
  created_at timestamp with time zone default now(),
  formatos_balancete text[],
  constraint grupo_empresarial_pkey PRIMARY KEY (id),
  constraint grupo_empresarial_nome_key UNIQUE (nome)
);

create table public.nota_bpdre_item (
  id bigint default nextval('nota_bpdre_item_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  id_class_bp_dre bigint not null,
  ordem integer,
  created_at timestamp with time zone default now(),
  constraint nota_bpdre_item_pkey PRIMARY KEY (id),
  constraint nota_bpdre_item_id_nota_explicativa_bp_dre_id_class_bp_dre_key UNIQUE (id_nota_explicativa_bp_dre, id_class_bp_dre)
);

create table public.nota_campo (
  id bigint default nextval('nota_campo_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  descricao text not null,
  ordem integer,
  fl_linha_branco_depois boolean default false not null,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint nota_campo_pkey PRIMARY KEY (id)
);

create table public.nota_campo_operando (
  id bigint default nextval('nota_campo_operando_id_seq'::regclass) not null,
  id_nota_campo bigint not null,
  id_class_nota_explicativa bigint,
  id_nota_campo_ref bigint,
  sinal smallint default 1 not null,
  created_at timestamp with time zone default now(),
  fl_resultado_exercicio boolean default false not null,
  id_class_bp_dre bigint,
  constraint nota_campo_operando_check CHECK (((((
CASE
    WHEN (id_class_nota_explicativa IS NOT NULL) THEN 1
    ELSE 0
END +
CASE
    WHEN (id_class_bp_dre IS NOT NULL) THEN 1
    ELSE 0
END) +
CASE
    WHEN (id_nota_campo_ref IS NOT NULL) THEN 1
    ELSE 0
END) +
CASE
    WHEN fl_resultado_exercicio THEN 1
    ELSE 0
END) = 1)),
  constraint nota_campo_operando_sinal_check CHECK ((sinal = ANY (ARRAY[1, '-1'::integer]))),
  constraint nota_campo_operando_pkey PRIMARY KEY (id)
);

create table public.nota_detalhe (
  id bigint default nextval('nota_detalhe_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  id_class_subgrupo bigint not null,
  id_class_nota_explicativa bigint,
  id_nota_wrapper bigint,
  id_class_bp_dre bigint,
  titulo text not null,
  created_at timestamp with time zone default now(),
  constraint nota_detalhe_origem_chk CHECK ((num_nonnulls(id_class_nota_explicativa, id_nota_wrapper, id_class_bp_dre) = 1)),
  constraint nota_detalhe_titulo_check CHECK (((length(TRIM(BOTH FROM titulo)) >= 1) AND (length(TRIM(BOTH FROM titulo)) <= 120))),
  constraint nota_detalhe_pkey PRIMARY KEY (id)
);

create table public.nota_detalhe_conta (
  id bigint default nextval('nota_detalhe_conta_id_seq'::regclass) not null,
  id_nota_detalhe bigint not null,
  id_nota_detalhe_item bigint not null,
  conta text not null,
  constraint nota_detalhe_conta_conta_check CHECK ((conta ~ '^[0-9]{1,30}$'::text)),
  constraint nota_detalhe_conta_pkey PRIMARY KEY (id),
  constraint nota_detalhe_conta_id_nota_detalhe_conta_key UNIQUE (id_nota_detalhe, conta)
);

create table public.nota_detalhe_item (
  id bigint default nextval('nota_detalhe_item_id_seq'::regclass) not null,
  id_nota_detalhe bigint not null,
  descricao text not null,
  ordem integer default 0 not null,
  constraint nota_detalhe_item_descricao_check CHECK (((length(TRIM(BOTH FROM descricao)) >= 1) AND (length(TRIM(BOTH FROM descricao)) <= 120))),
  constraint nota_detalhe_item_pkey PRIMARY KEY (id),
  constraint nota_detalhe_item_id_id_nota_detalhe_key UNIQUE (id, id_nota_detalhe)
);

create table public.nota_explicativa_bp_dre (
  id bigint default nextval('nota_explicativa_bp_dre_id_seq'::regclass) not null,
  id_class_bp_dre bigint,
  id_empresa integer not null,
  ano integer not null,
  texto_antes text,
  texto_depois text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  numero_nota integer,
  mes integer default 12 not null,
  tipo text default 'quadro'::text not null,
  titulo text,
  fl_agrupar boolean default false not null,
  fl_agrupar_ap boolean default false not null,
  fl_mostrar_sinais boolean default false not null,
  constraint nota_explicativa_bp_dre_mes_check CHECK (((mes >= 1) AND (mes <= 12))),
  constraint nota_explicativa_bp_dre_tipo_check CHECK ((tipo = ANY (ARRAY['quadro'::text, 'texto'::text, 'investimento'::text, 'imobilizado'::text, 'emprestimos'::text, 'patrimonio_liquido'::text, 'receita_operacional'::text, 'resultado_financeiro'::text, 'ebitda'::text]))),
  constraint nota_explicativa_bp_dre_tipo_class_bp_dre_check CHECK (((tipo = 'quadro'::text) OR ((tipo <> 'quadro'::text) AND (id_class_bp_dre IS NULL)))),
  constraint nota_explicativa_bp_dre_pkey PRIMARY KEY (id)
);

create table public.nota_explicativa_bp_dre_itens (
  id bigint default nextval('nota_explicativa_bp_dre_itens_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  id_class_nota_explicativa bigint not null,
  created_at timestamp with time zone default now(),
  ordem integer,
  constraint nota_explicativa_bp_dre_itens_pkey PRIMARY KEY (id),
  constraint nota_explicativa_bp_dre_itens_id_nota_explicativa_bp_dre_id_key UNIQUE (id_nota_explicativa_bp_dre, id_class_nota_explicativa)
);

create table public.nota_explicativa_bp_dre_wrappers (
  id bigint default nextval('nota_explicativa_bp_dre_variaveis_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  id_nota_wrapper bigint not null,
  created_at timestamp with time zone default now(),
  constraint nota_explicativa_bp_dre_variaveis_pkey PRIMARY KEY (id),
  constraint nota_explicativa_bp_dre_varia_id_nota_explicativa_bp_dre_id_key UNIQUE (id_nota_explicativa_bp_dre, id_nota_wrapper)
);

create table public.nota_invest_config (
  id_nota_explicativa_bp_dre bigint not null,
  id_campo_receita_liquida bigint,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint nota_invest_config_pkey PRIMARY KEY (id_nota_explicativa_bp_dre)
);

create table public.nota_invest_conta (
  id bigint default nextval('nota_invest_conta_id_seq'::regclass) not null,
  id_nota_invest_investida bigint not null,
  conta text not null,
  lado text not null,
  created_at timestamp with time zone default now(),
  constraint nota_invest_conta_lado_check CHECK ((lado = ANY (ARRAY['ATIVO'::text, 'PASSIVO'::text]))),
  constraint nota_invest_conta_pkey PRIMARY KEY (id),
  constraint nota_invest_conta_id_nota_invest_investida_conta_key UNIQUE (id_nota_invest_investida, conta)
);

create table public.nota_invest_investida (
  id bigint default nextval('nota_invest_investida_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  id_empresa_investida integer not null,
  ordem integer,
  created_at timestamp with time zone default now(),
  constraint nota_invest_investida_pkey PRIMARY KEY (id),
  constraint nota_invest_investida_id_nota_explicativa_bp_dre_id_empresa_key UNIQUE (id_nota_explicativa_bp_dre, id_empresa_investida)
);

create table public.nota_invest_subnota (
  id bigint default nextval('nota_invest_subnota_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  tipo text not null,
  titulo text,
  texto_antes text,
  texto_depois text,
  ordem integer,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint nota_invest_subnota_tipo_check CHECK ((tipo = ANY (ARRAY['informacao_investidas'::text, 'movimentacao'::text, 'texto'::text]))),
  constraint nota_invest_subnota_pkey PRIMARY KEY (id)
);

create table public.nota_invest_valor_mensal (
  id bigint default nextval('nota_invest_valor_mensal_id_seq'::regclass) not null,
  id_nota_invest_investida bigint not null,
  tipo text not null,
  ano integer not null,
  mes integer not null,
  valor numeric(15,2) default 0 not null,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint nota_invest_valor_mensal_mes_check CHECK (((mes >= 1) AND (mes <= 12))),
  constraint nota_invest_valor_mensal_tipo_check CHECK ((tipo = ANY (ARRAY['dividendos'::text, 'ajuste'::text, 'equivalencia'::text]))),
  constraint nota_invest_valor_mensal_pkey PRIMARY KEY (id),
  constraint nota_invest_valor_mensal_id_nota_invest_investida_tipo_ano__key UNIQUE (id_nota_invest_investida, tipo, ano, mes)
);

create table public.nota_invest_wrapper (
  id bigint default nextval('nota_invest_wrapper_id_seq'::regclass) not null,
  id_nota_invest_subnota bigint not null,
  descricao text not null,
  ordem integer,
  created_at timestamp with time zone default now(),
  constraint nota_invest_wrapper_pkey PRIMARY KEY (id)
);

create table public.nota_invest_wrapper_item (
  id bigint default nextval('nota_invest_wrapper_item_id_seq'::regclass) not null,
  id_nota_invest_wrapper bigint not null,
  id_nota_invest_investida bigint not null,
  constraint nota_invest_wrapper_item_pkey PRIMARY KEY (id),
  constraint nota_invest_wrapper_item_id_nota_invest_wrapper_id_nota_inv_key UNIQUE (id_nota_invest_wrapper, id_nota_invest_investida)
);

create table public.nota_pl_config (
  id_nota_explicativa_bp_dre bigint not null,
  id_class_ref_capital bigint,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint nota_pl_config_pkey PRIMARY KEY (id_nota_explicativa_bp_dre)
);

create table public.nota_pl_linha (
  id bigint default nextval('nota_pl_linha_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  conta text not null,
  quotas numeric(15,2) default 0 not null,
  percentual numeric(9,4) default 0 not null,
  ordem integer,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint nota_pl_linha_pkey PRIMARY KEY (id),
  constraint nota_pl_linha_id_nota_explicativa_bp_dre_conta_key UNIQUE (id_nota_explicativa_bp_dre, conta)
);

create table public.nota_pl_subnota (
  id bigint default nextval('nota_pl_subnota_id_seq'::regclass) not null,
  id_nota_explicativa_bp_dre bigint not null,
  tipo text not null,
  titulo text,
  texto_antes text,
  texto_depois text,
  ordem integer,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint nota_pl_subnota_tipo_check CHECK ((tipo = ANY (ARRAY['capital_social'::text, 'texto'::text]))),
  constraint nota_pl_subnota_pkey PRIMARY KEY (id)
);

create table public.nota_wrapper (
  id bigint default nextval('nota_wrapper_id_seq'::regclass) not null,
  descricao text not null,
  created_at timestamp with time zone default now(),
  id_grupo_empresarial bigint not null,
  constraint nota_variavel_pkey PRIMARY KEY (id)
);

create table public.nota_wrapper_operando (
  id bigint default nextval('nota_variavel_operando_id_seq'::regclass) not null,
  id_nota_wrapper bigint not null,
  id_class_nota_explicativa bigint not null,
  sinal smallint not null,
  constraint nota_variavel_operando_sinal_check CHECK ((sinal = ANY (ARRAY[1, '-1'::integer]))),
  constraint nota_variavel_operando_pkey PRIMARY KEY (id),
  constraint nota_variavel_operando_id_nota_variavel_id_class_nota_expli_key UNIQUE (id_nota_wrapper, id_class_nota_explicativa)
);

create table public.plano_contas (
  id integer generated by default as identity (sequence name public.plano_contas_id_seq),
  nome character varying(255) not null,
  descricao text,
  dt_criacao timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text),
  id_grupo_empresarial bigint not null,
  constraint plano_contas_pkey PRIMARY KEY (id)
);

create table public.plano_contas_itens (
  id bigint generated by default as identity (sequence name public.plano_contas_itens_id_seq),
  id_plano_contas integer not null,
  conta text not null,
  reduzido bigint not null,
  desc_conta text not null,
  fl_ativa boolean default true not null,
  id_class_nota_explicativa bigint,
  id_class_papel_trabalho bigint,
  id_class_bp_dre bigint,
  id_class_subgrupo bigint,
  id_class_indicador bigint,
  id_class_dfc bigint,
  id_class_imobilizado bigint,
  natureza_imob text,
  constraint plano_contas_itens_natureza_imob_chk CHECK ((((natureza_imob IS NULL) OR (natureza_imob = ANY (ARRAY['CUSTO'::text, 'DEPRECIACAO'::text]))) AND ((natureza_imob IS NULL) = (id_class_imobilizado IS NULL)))),
  constraint plano_contas_itens_pkey PRIMARY KEY (id),
  constraint plano_contas_itens_plano_contas_id_conta_key UNIQUE (id_plano_contas, conta)
);

create table public.plano_contas_vigencia (
  id bigint generated by default as identity (sequence name public.plano_contas_vigencia_id_seq),
  empresa_id integer not null,
  plano_contas_id integer not null,
  ano_vigencia integer not null,
  created_at timestamp with time zone default (now() AT TIME ZONE 'America/Sao_Paulo'::text),
  constraint plano_contas_vigencia_pkey PRIMARY KEY (id)
);

create table public.razao_importacao (
  id bigint default nextval('razao_importacao_id_seq'::regclass) not null,
  empresa_id integer not null,
  ano integer not null,
  mes integer not null,
  fonte text not null,
  nome_arquivo text not null,
  qtd_lancamentos integer default 0 not null,
  total_debito numeric(18,2) default 0 not null,
  total_credito numeric(18,2) default 0 not null,
  user_importacao text,
  dt_importacao timestamp with time zone default now() not null,
  constraint razao_importacao_ano_check CHECK (((ano >= 2000) AND (ano <= 2100))),
  constraint razao_importacao_fonte_check CHECK ((fonte = ANY (ARRAY['ECD'::text, 'APOLLO'::text, 'NBS'::text, 'SIENGE'::text]))),
  constraint razao_importacao_mes_check CHECK (((mes >= 1) AND (mes <= 12))),
  constraint razao_importacao_nome_arquivo_check CHECK (((length(nome_arquivo) >= 1) AND (length(nome_arquivo) <= 255))),
  constraint razao_importacao_pkey PRIMARY KEY (id),
  constraint razao_importacao_empresa_id_ano_mes_key UNIQUE (empresa_id, ano, mes)
);

create table public.razao_lancamento (
  id bigint default nextval('razao_lancamento_id_seq'::regclass) not null,
  id_razao_importacao bigint not null,
  empresa_id integer not null,
  ano integer not null,
  mes integer not null,
  data date not null,
  conta text not null,
  historico text default ''::text not null,
  debito numeric(18,2) default 0 not null,
  credito numeric(18,2) default 0 not null,
  contrapartida text,
  lote_origem text,
  tipo_imob text,
  fl_tipo_manual boolean default false not null,
  fl_sem_caixa boolean default false not null,
  created_at timestamp with time zone default now(),
  constraint razao_lancamento_conta_check CHECK ((conta ~ '^[0-9]{1,30}$'::text)),
  constraint razao_lancamento_contrapartida_check CHECK (((contrapartida IS NULL) OR (length(contrapartida) <= 60))),
  constraint razao_lancamento_credito_check CHECK ((credito >= (0)::numeric)),
  constraint razao_lancamento_debito_check CHECK ((debito >= (0)::numeric)),
  constraint razao_lancamento_historico_check CHECK ((length(historico) <= 1000)),
  constraint razao_lancamento_lado_chk CHECK (((debito > (0)::numeric) <> (credito > (0)::numeric))),
  constraint razao_lancamento_lote_origem_check CHECK (((lote_origem IS NULL) OR (length(lote_origem) <= 60))),
  constraint razao_lancamento_mes_check CHECK (((mes >= 1) AND (mes <= 12))),
  constraint razao_lancamento_mes_chk CHECK (((EXTRACT(year FROM data) = (ano)::numeric) AND (EXTRACT(month FROM data) = (mes)::numeric))),
  constraint razao_lancamento_tipo_imob_check CHECK ((tipo_imob = ANY (ARRAY['ADICAO'::text, 'BAIXA'::text, 'TRANSFERENCIA'::text, 'DEPRECIACAO'::text, 'ESTORNO'::text, 'OUTROS'::text]))),
  constraint razao_lancamento_pkey PRIMARY KEY (id)
);

create table public.user_grupo (
  id bigint default nextval('user_grupo_id_seq'::regclass) not null,
  id_user uuid not null,
  id_grupo_empresarial bigint not null,
  created_at timestamp with time zone default now(),
  constraint user_grupo_pkey PRIMARY KEY (id),
  constraint user_grupo_id_user_id_grupo_empresarial_key UNIQUE (id_user, id_grupo_empresarial)
);

create table public.user_perfil (
  id bigint default nextval('user_perfil_id_seq'::regclass) not null,
  id_user uuid not null,
  id_empresa integer not null,
  constraint user_perfil_pkey PRIMARY KEY (id),
  constraint user_perfil_id_user_id_empresa_key UNIQUE (id_user, id_empresa)
);

create table public.users (
  id uuid not null,
  email text,
  nome text,
  created_at timestamp with time zone default now(),
  tp_perfil text default 'cliente'::text not null,
  constraint users_tp_perfil_chk CHECK ((tp_perfil = ANY (ARRAY['super_usuario'::text, 'usuario'::text, 'cliente'::text]))),
  constraint users_pkey PRIMARY KEY (id)
);

-- ── Dono das sequências ──────────────────────────────────────────────────
alter sequence public.class_bp_dre_subgrupo_id_seq owned by public.class_bp_dre_subgrupo.id;
alter sequence public.class_dfc_id_seq owned by public.class_dfc.id;
alter sequence public.class_dmpl_id_seq owned by public.class_dmpl.id;
alter sequence public.class_imobilizado_id_seq owned by public.class_imobilizado.id;
alter sequence public.class_indicador_id_seq owned by public.class_indicador.id;
alter sequence public.df_campo_calculado_id_seq owned by public.df_campo_calculado.id;
alter sequence public.df_campo_calculado_operando_id_seq owned by public.df_campo_calculado_operando.id;
alter sequence public.dfc_ajuste_id_seq owned by public.dfc_ajuste.id;
alter sequence public.dmpl_movimentacao_id_seq owned by public.dmpl_movimentacao.id;
alter sequence public.dmpl_movimentacao_valor_id_seq owned by public.dmpl_movimentacao_valor.id;
alter sequence public.grupo_empresarial_id_seq owned by public.grupo_empresarial.id;
alter sequence public.nota_bpdre_item_id_seq owned by public.nota_bpdre_item.id;
alter sequence public.nota_campo_id_seq owned by public.nota_campo.id;
alter sequence public.nota_campo_operando_id_seq owned by public.nota_campo_operando.id;
alter sequence public.nota_detalhe_conta_id_seq owned by public.nota_detalhe_conta.id;
alter sequence public.nota_detalhe_id_seq owned by public.nota_detalhe.id;
alter sequence public.nota_detalhe_item_id_seq owned by public.nota_detalhe_item.id;
alter sequence public.nota_explicativa_bp_dre_id_seq owned by public.nota_explicativa_bp_dre.id;
alter sequence public.nota_explicativa_bp_dre_itens_id_seq owned by public.nota_explicativa_bp_dre_itens.id;
alter sequence public.nota_explicativa_bp_dre_variaveis_id_seq owned by public.nota_explicativa_bp_dre_wrappers.id;
alter sequence public.nota_invest_conta_id_seq owned by public.nota_invest_conta.id;
alter sequence public.nota_invest_investida_id_seq owned by public.nota_invest_investida.id;
alter sequence public.nota_invest_subnota_id_seq owned by public.nota_invest_subnota.id;
alter sequence public.nota_invest_valor_mensal_id_seq owned by public.nota_invest_valor_mensal.id;
alter sequence public.nota_invest_wrapper_id_seq owned by public.nota_invest_wrapper.id;
alter sequence public.nota_invest_wrapper_item_id_seq owned by public.nota_invest_wrapper_item.id;
alter sequence public.nota_pl_linha_id_seq owned by public.nota_pl_linha.id;
alter sequence public.nota_pl_subnota_id_seq owned by public.nota_pl_subnota.id;
alter sequence public.nota_variavel_operando_id_seq owned by public.nota_wrapper_operando.id;
alter sequence public.nota_wrapper_id_seq owned by public.nota_wrapper.id;
alter sequence public.razao_importacao_id_seq owned by public.razao_importacao.id;
alter sequence public.razao_lancamento_id_seq owned by public.razao_lancamento.id;
alter sequence public.user_grupo_id_seq owned by public.user_grupo.id;
alter sequence public.user_perfil_id_seq owned by public.user_perfil.id;

-- ── Chaves estrangeiras ──────────────────────────────────────────────────
alter table public.balancete add constraint balancete_vigencia_id_fkey FOREIGN KEY (vigencia_id) REFERENCES plano_contas_vigencia(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.balancete_itens add constraint balancete_itens_balancete_id_fkey FOREIGN KEY (balancete_id) REFERENCES balancete(id) ON DELETE CASCADE;
alter table public.class_bp_dre add constraint class_bp_dre_id_class_dfc_fkey FOREIGN KEY (id_class_dfc) REFERENCES class_dfc(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.class_bp_dre add constraint class_bp_dre_id_class_dmpl_fkey FOREIGN KEY (id_class_dmpl) REFERENCES class_dmpl(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.class_bp_dre add constraint class_bp_dre_id_class_indicador_fkey FOREIGN KEY (id_class_indicador) REFERENCES class_indicador(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.class_bp_dre_subgrupo add constraint class_bp_dre_subgrupo_id_class_bp_dre_fkey FOREIGN KEY (id_class_bp_dre) REFERENCES class_bp_dre(id) ON DELETE CASCADE;
alter table public.class_bp_dre_subgrupo add constraint class_bp_dre_subgrupo_id_class_subgrupo_fkey FOREIGN KEY (id_class_subgrupo) REFERENCES class_subgrupo(id) ON DELETE RESTRICT;
alter table public.class_nota_explicativa add constraint class_nota_explicativa_id_grupo_empresarial_fkey FOREIGN KEY (id_grupo_empresarial) REFERENCES grupo_empresarial(id) ON DELETE RESTRICT;
alter table public.class_subgrupo add constraint class_subgrupo_id_class_grupo_fkey FOREIGN KEY (id_class_grupo) REFERENCES class_grupo(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.df_campo_calculado_operando add constraint df_campo_calculado_operando_id_campo_calculado_fkey FOREIGN KEY (id_campo_calculado) REFERENCES df_campo_calculado(id) ON DELETE CASCADE;
alter table public.df_campo_calculado_operando add constraint df_campo_calculado_operando_id_campo_calculado_ref_fkey FOREIGN KEY (id_campo_calculado_ref) REFERENCES df_campo_calculado(id);
alter table public.df_campo_calculado_operando add constraint df_campo_calculado_operando_id_class_bp_dre_fkey FOREIGN KEY (id_class_bp_dre) REFERENCES class_bp_dre(id);
alter table public.dfc_ajuste add constraint dfc_ajuste_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresa(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.dmpl_movimentacao add constraint dmpl_movimentacao_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresa(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.dmpl_movimentacao_valor add constraint dmpl_movimentacao_valor_id_class_dmpl_fkey FOREIGN KEY (id_class_dmpl) REFERENCES class_dmpl(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.dmpl_movimentacao_valor add constraint dmpl_movimentacao_valor_id_dmpl_movimentacao_fkey FOREIGN KEY (id_dmpl_movimentacao) REFERENCES dmpl_movimentacao(id) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.empresa add constraint empresa_id_grupo_empresarial_fkey FOREIGN KEY (id_grupo_empresarial) REFERENCES grupo_empresarial(id) ON DELETE RESTRICT;
alter table public.nota_bpdre_item add constraint nota_bpdre_item_id_class_bp_dre_fkey FOREIGN KEY (id_class_bp_dre) REFERENCES class_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_bpdre_item add constraint nota_bpdre_item_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_campo add constraint nota_campo_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_campo_operando add constraint nota_campo_operando_id_class_bp_dre_fkey FOREIGN KEY (id_class_bp_dre) REFERENCES class_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_campo_operando add constraint nota_campo_operando_id_class_nota_explicativa_fkey FOREIGN KEY (id_class_nota_explicativa) REFERENCES class_nota_explicativa(id) ON DELETE CASCADE;
alter table public.nota_campo_operando add constraint nota_campo_operando_id_nota_campo_fkey FOREIGN KEY (id_nota_campo) REFERENCES nota_campo(id) ON DELETE CASCADE;
alter table public.nota_campo_operando add constraint nota_campo_operando_id_nota_campo_ref_fkey FOREIGN KEY (id_nota_campo_ref) REFERENCES nota_campo(id) ON DELETE CASCADE;
alter table public.nota_detalhe add constraint nota_detalhe_id_class_bp_dre_fkey FOREIGN KEY (id_class_bp_dre) REFERENCES class_bp_dre(id) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.nota_detalhe add constraint nota_detalhe_id_class_nota_explicativa_fkey FOREIGN KEY (id_class_nota_explicativa) REFERENCES class_nota_explicativa(id) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.nota_detalhe add constraint nota_detalhe_id_class_subgrupo_fkey FOREIGN KEY (id_class_subgrupo) REFERENCES class_subgrupo(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.nota_detalhe add constraint nota_detalhe_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.nota_detalhe add constraint nota_detalhe_id_nota_wrapper_fkey FOREIGN KEY (id_nota_wrapper) REFERENCES nota_wrapper(id) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.nota_detalhe_conta add constraint nota_detalhe_conta_id_nota_detalhe_fkey FOREIGN KEY (id_nota_detalhe) REFERENCES nota_detalhe(id) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.nota_detalhe_conta add constraint nota_detalhe_conta_item_fkey FOREIGN KEY (id_nota_detalhe_item, id_nota_detalhe) REFERENCES nota_detalhe_item(id, id_nota_detalhe) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.nota_detalhe_item add constraint nota_detalhe_item_id_nota_detalhe_fkey FOREIGN KEY (id_nota_detalhe) REFERENCES nota_detalhe(id) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.nota_explicativa_bp_dre add constraint nota_explicativa_bp_dre_id_class_bp_dre_fkey FOREIGN KEY (id_class_bp_dre) REFERENCES class_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_explicativa_bp_dre add constraint nota_explicativa_bp_dre_id_empresa_fkey FOREIGN KEY (id_empresa) REFERENCES empresa(id) ON DELETE CASCADE;
alter table public.nota_explicativa_bp_dre_itens add constraint nota_explicativa_bp_dre_itens_id_class_nota_explicativa_fkey FOREIGN KEY (id_class_nota_explicativa) REFERENCES class_nota_explicativa(id) ON DELETE CASCADE;
alter table public.nota_explicativa_bp_dre_itens add constraint nota_explicativa_bp_dre_itens_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_explicativa_bp_dre_wrappers add constraint nota_explicativa_bp_dre_variave_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_explicativa_bp_dre_wrappers add constraint nota_explicativa_bp_dre_wrappers_id_nota_wrapper_fkey FOREIGN KEY (id_nota_wrapper) REFERENCES nota_wrapper(id);
alter table public.nota_invest_config add constraint nota_invest_config_id_campo_receita_liquida_fkey FOREIGN KEY (id_campo_receita_liquida) REFERENCES df_campo_calculado(id) ON DELETE SET NULL;
alter table public.nota_invest_config add constraint nota_invest_config_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_invest_conta add constraint nota_invest_conta_id_nota_invest_investida_fkey FOREIGN KEY (id_nota_invest_investida) REFERENCES nota_invest_investida(id) ON DELETE CASCADE;
alter table public.nota_invest_investida add constraint nota_invest_investida_id_empresa_investida_fkey FOREIGN KEY (id_empresa_investida) REFERENCES empresa(id) ON DELETE CASCADE;
alter table public.nota_invest_investida add constraint nota_invest_investida_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_invest_subnota add constraint nota_invest_subnota_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_invest_valor_mensal add constraint nota_invest_valor_mensal_id_nota_invest_investida_fkey FOREIGN KEY (id_nota_invest_investida) REFERENCES nota_invest_investida(id) ON DELETE CASCADE;
alter table public.nota_invest_wrapper add constraint nota_invest_wrapper_id_nota_invest_subnota_fkey FOREIGN KEY (id_nota_invest_subnota) REFERENCES nota_invest_subnota(id) ON DELETE CASCADE;
alter table public.nota_invest_wrapper_item add constraint nota_invest_wrapper_item_id_nota_invest_investida_fkey FOREIGN KEY (id_nota_invest_investida) REFERENCES nota_invest_investida(id) ON DELETE CASCADE;
alter table public.nota_invest_wrapper_item add constraint nota_invest_wrapper_item_id_nota_invest_wrapper_fkey FOREIGN KEY (id_nota_invest_wrapper) REFERENCES nota_invest_wrapper(id) ON DELETE CASCADE;
alter table public.nota_pl_config add constraint nota_pl_config_id_class_ref_capital_fkey FOREIGN KEY (id_class_ref_capital) REFERENCES class_bp_dre(id) ON DELETE SET NULL;
alter table public.nota_pl_config add constraint nota_pl_config_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_pl_linha add constraint nota_pl_linha_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_pl_subnota add constraint nota_pl_subnota_id_nota_explicativa_bp_dre_fkey FOREIGN KEY (id_nota_explicativa_bp_dre) REFERENCES nota_explicativa_bp_dre(id) ON DELETE CASCADE;
alter table public.nota_wrapper add constraint nota_wrapper_id_grupo_empresarial_fkey FOREIGN KEY (id_grupo_empresarial) REFERENCES grupo_empresarial(id) ON DELETE RESTRICT;
alter table public.nota_wrapper_operando add constraint nota_variavel_operando_id_class_nota_explicativa_fkey FOREIGN KEY (id_class_nota_explicativa) REFERENCES class_nota_explicativa(id);
alter table public.nota_wrapper_operando add constraint nota_wrapper_operando_id_nota_wrapper_fkey FOREIGN KEY (id_nota_wrapper) REFERENCES nota_wrapper(id) ON DELETE CASCADE;
alter table public.plano_contas add constraint plano_contas_id_grupo_empresarial_fkey FOREIGN KEY (id_grupo_empresarial) REFERENCES grupo_empresarial(id) ON DELETE RESTRICT;
alter table public.plano_contas_itens add constraint plano_contas_itens_id_class_bp_dre_fkey FOREIGN KEY (id_class_bp_dre) REFERENCES class_bp_dre(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_itens add constraint plano_contas_itens_id_class_dfc_fkey FOREIGN KEY (id_class_dfc) REFERENCES class_dfc(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_itens add constraint plano_contas_itens_id_class_imobilizado_fkey FOREIGN KEY (id_class_imobilizado) REFERENCES class_imobilizado(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_itens add constraint plano_contas_itens_id_class_indicador_fkey FOREIGN KEY (id_class_indicador) REFERENCES class_indicador(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_itens add constraint plano_contas_itens_id_class_ne_fkey FOREIGN KEY (id_class_nota_explicativa) REFERENCES class_nota_explicativa(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_itens add constraint plano_contas_itens_id_class_papel_trabalho_fkey FOREIGN KEY (id_class_papel_trabalho) REFERENCES class_papel_trabalho(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_itens add constraint plano_contas_itens_id_class_subgrupo_fkey FOREIGN KEY (id_class_subgrupo) REFERENCES class_subgrupo(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_itens add constraint plano_contas_itens_plano_contas_id_fkey FOREIGN KEY (id_plano_contas) REFERENCES plano_contas(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_vigencia add constraint plano_contas_vigencia_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresa(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.plano_contas_vigencia add constraint plano_contas_vigencia_plano_contas_id_fkey FOREIGN KEY (plano_contas_id) REFERENCES plano_contas(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.razao_importacao add constraint razao_importacao_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresa(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.razao_lancamento add constraint razao_lancamento_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES empresa(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
alter table public.razao_lancamento add constraint razao_lancamento_id_razao_importacao_fkey FOREIGN KEY (id_razao_importacao) REFERENCES razao_importacao(id) ON UPDATE RESTRICT ON DELETE CASCADE;
alter table public.user_grupo add constraint user_grupo_id_grupo_empresarial_fkey FOREIGN KEY (id_grupo_empresarial) REFERENCES grupo_empresarial(id) ON DELETE CASCADE;
alter table public.user_grupo add constraint user_grupo_id_user_fkey FOREIGN KEY (id_user) REFERENCES users(id) ON DELETE CASCADE;
alter table public.user_perfil add constraint user_perfil_id_empresa_fkey FOREIGN KEY (id_empresa) REFERENCES empresa(id) ON DELETE CASCADE;
alter table public.user_perfil add constraint user_perfil_id_user_fkey FOREIGN KEY (id_user) REFERENCES users(id) ON DELETE CASCADE;
alter table public.users add constraint users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ── Índices ──────────────────────────────────────────────────────────────
CREATE INDEX balancete_itens_balancete_id_idx ON public.balancete_itens USING btree (balancete_id) INCLUDE (conta, saldo_atual);
CREATE INDEX class_bp_dre_id_class_dfc_idx ON public.class_bp_dre USING btree (id_class_dfc);
CREATE INDEX class_bp_dre_id_class_dmpl_idx ON public.class_bp_dre USING btree (id_class_dmpl);
CREATE INDEX class_bp_dre_id_class_indicador_idx ON public.class_bp_dre USING btree (id_class_indicador);
CREATE UNIQUE INDEX class_dmpl_fl_resultado_uk ON public.class_dmpl USING btree (fl_resultado) WHERE fl_resultado;
CREATE INDEX class_nota_explicativa_id_grupo_empresarial_idx ON public.class_nota_explicativa USING btree (id_grupo_empresarial);
CREATE UNIQUE INDEX df_campo_calculado_operando_id_campo_calculado_id_campo_cal_idx ON public.df_campo_calculado_operando USING btree (id_campo_calculado, id_campo_calculado_ref) WHERE (id_campo_calculado_ref IS NOT NULL);
CREATE UNIQUE INDEX df_campo_calculado_operando_id_campo_calculado_id_class_bp__idx ON public.df_campo_calculado_operando USING btree (id_campo_calculado, id_class_bp_dre) WHERE (id_class_bp_dre IS NOT NULL);
CREATE INDEX dfc_ajuste_trecho_idx ON public.dfc_ajuste USING btree (empresa_id, ano_fim, mes_fim, ano_inicio, mes_inicio);
CREATE INDEX dmpl_movimentacao_trecho_idx ON public.dmpl_movimentacao USING btree (empresa_id, ano_fim, mes_fim, ano_inicio, mes_inicio);
CREATE INDEX empresa_id_grupo_empresarial_idx ON public.empresa USING btree (id_grupo_empresarial);
CREATE UNIQUE INDEX nota_detalhe_linha_uidx ON public.nota_detalhe USING btree (id_nota_explicativa_bp_dre, id_class_subgrupo, COALESCE(id_class_nota_explicativa, (0)::bigint), COALESCE(id_nota_wrapper, (0)::bigint), COALESCE(id_class_bp_dre, (0)::bigint));
CREATE INDEX nota_detalhe_conta_item_idx ON public.nota_detalhe_conta USING btree (id_nota_detalhe_item);
CREATE INDEX nota_detalhe_item_detalhe_idx ON public.nota_detalhe_item USING btree (id_nota_detalhe);
CREATE UNIQUE INDEX nota_explicativa_bp_dre_quadro_periodo_key ON public.nota_explicativa_bp_dre USING btree (id_class_bp_dre, id_empresa, ano, mes) WHERE (tipo = 'quadro'::text);
CREATE INDEX nota_wrapper_id_grupo_empresarial_idx ON public.nota_wrapper USING btree (id_grupo_empresarial);
CREATE INDEX plano_contas_id_grupo_empresarial_idx ON public.plano_contas USING btree (id_grupo_empresarial);
CREATE INDEX plano_contas_itens_id_class_dfc_idx ON public.plano_contas_itens USING btree (id_class_dfc) WHERE (id_class_dfc IS NOT NULL);
CREATE INDEX plano_contas_itens_id_class_imobilizado_idx ON public.plano_contas_itens USING btree (id_class_imobilizado) WHERE (id_class_imobilizado IS NOT NULL);
CREATE INDEX plano_contas_itens_id_class_indicador_idx ON public.plano_contas_itens USING btree (id_class_indicador) WHERE (id_class_indicador IS NOT NULL);
CREATE INDEX razao_lancamento_empresa_mes_idx ON public.razao_lancamento USING btree (empresa_id, ano, mes, conta);
CREATE INDEX razao_lancamento_importacao_idx ON public.razao_lancamento USING btree (id_razao_importacao);

-- ── Views ────────────────────────────────────────────────────────────────
create view public.vw_empresas_planocontas_vigencia with (security_invoker=true) as
 SELECT e.id AS empresa_id,
    e.abreviacao AS empresa_nome,
    e.razao_social AS empresa_razao,
    vpc.id AS vigencia_id,
    vpc.ano_vigencia,
    vpc.plano_contas_id,
    pc.nome,
    pc.descricao
   FROM empresa e
     JOIN plano_contas_vigencia vpc ON vpc.empresa_id = e.id
     JOIN plano_contas pc ON pc.id = vpc.plano_contas_id
  ORDER BY e.id, vpc.ano_vigencia, pc.nome;

create view public.vw_balancete_periodo with (security_invoker=true) as
 SELECT pcv.empresa_id,
    pcv.ano_vigencia,
    b.id AS balancete_id,
    b.mes,
    b.ano,
    b.dt_importacao,
    b.user_importacao,
    bi.conta,
    bi.reduzido,
    bi.descricao,
    bi.saldo_anterior,
    bi.val_debito,
    bi.val_credito,
    bi.saldo_atual
   FROM balancete_itens bi
     JOIN balancete b ON b.id = bi.balancete_id
     JOIN plano_contas_vigencia pcv ON pcv.id = b.vigencia_id;

create view public.vw_empresas_balancetes_vigencia with (security_invoker=true) as
 SELECT e.id AS empresa_id,
    e.abreviacao AS empresa_nome,
    e.razao_social AS empresa_razao,
    vpc.id AS vigencia_id,
    vpc.plano_contas_id,
    vpc.ano_vigencia,
    b.id AS balancete_id,
    b.mes,
    b.ano,
    b.dt_importacao,
    b.user_importacao
   FROM empresa e
     JOIN plano_contas_vigencia vpc ON vpc.empresa_id = e.id
     JOIN balancete b ON b.vigencia_id = vpc.id
  ORDER BY e.id, b.ano, b.mes;

create view public.vw_planocontas_vigencia with (security_invoker=true) as
 SELECT e.id AS empresa_id,
    e.abreviacao AS empresa_abreviacao,
    e.razao_social AS empresa_razao_social,
    e.cnpj AS empresa_cnpj,
    e.fl_controladora,
    e.fl_controlada,
    e.fl_consolida AS fl_consolida_ebisa,
    e.fl_ativa AS empresa_ativa,
    pcv.id AS vigencia_id,
    pcv.ano_vigencia,
    pc.id AS plano_contas_id,
    pc.nome AS plano_contas_nome,
    pc.descricao AS plano_contas_descricao,
    pci.id AS item_id,
    pci.conta,
    pci.reduzido,
    pci.desc_conta,
    pci.fl_ativa AS conta_ativa,
    csg.id AS subgrupo_id,
    csg.sigla_subgrupo,
    csg.desc_subgrupo,
    cg.id AS grupo_id,
    cg.desc_grupo,
    cbd.id AS bp_dre_id,
    cbd.desc_bp_dre,
    cne.id AS nota_explicativa_id,
    cne.desc_ne AS nota_explicativa_desc,
    cpt.id AS papel_trabalho_id,
    cpt.sigla_papel AS papel_trabalho_sigla,
    cpt.desc_papel AS papel_trabalho_desc
   FROM plano_contas_vigencia pcv
     JOIN empresa e ON e.id = pcv.empresa_id
     JOIN plano_contas pc ON pc.id = pcv.plano_contas_id
     JOIN plano_contas_itens pci ON pci.id_plano_contas = pc.id
     LEFT JOIN class_subgrupo csg ON csg.id = pci.id_class_subgrupo
     LEFT JOIN class_grupo cg ON cg.id = csg.id_class_grupo
     LEFT JOIN class_bp_dre cbd ON cbd.id = pci.id_class_bp_dre
     LEFT JOIN class_nota_explicativa cne ON cne.id = pci.id_class_nota_explicativa
     LEFT JOIN class_papel_trabalho cpt ON cpt.id = pci.id_class_papel_trabalho;

-- ── Gatilhos ─────────────────────────────────────────────────────────────
CREATE TRIGGER trg_class_bp_dre_chk_nivel_indicador BEFORE INSERT OR UPDATE OF id_class_indicador ON public.class_bp_dre FOR EACH ROW EXECUTE FUNCTION fn_chk_nivel_indicador();
CREATE TRIGGER trg_class_bp_dre_chk_uso_dfc BEFORE INSERT OR UPDATE OF id_class_dfc ON public.class_bp_dre FOR EACH ROW EXECUTE FUNCTION fn_chk_uso_dfc();
CREATE TRIGGER trg_class_nota_explicativa_grupo_imutavel BEFORE UPDATE OF id_grupo_empresarial ON public.class_nota_explicativa FOR EACH ROW EXECUTE FUNCTION fn_bloqueia_troca_grupo();
CREATE TRIGGER trg_empresa_grupo_imutavel BEFORE UPDATE OF id_grupo_empresarial ON public.empresa FOR EACH ROW EXECUTE FUNCTION fn_bloqueia_troca_grupo();
CREATE TRIGGER trg_nota_campo_operando_chk_grupo BEFORE INSERT OR UPDATE OF id_class_nota_explicativa, id_nota_campo ON public.nota_campo_operando FOR EACH ROW EXECUTE FUNCTION fn_chk_grupo_nota_campo_operando();
CREATE TRIGGER trg_nota_detalhe_chk_grupo BEFORE INSERT OR UPDATE OF id_class_nota_explicativa, id_nota_wrapper, id_nota_explicativa_bp_dre ON public.nota_detalhe FOR EACH ROW EXECUTE FUNCTION fn_chk_grupo_nota_detalhe();
CREATE TRIGGER trg_nota_itens_chk_grupo BEFORE INSERT OR UPDATE OF id_class_nota_explicativa, id_nota_explicativa_bp_dre ON public.nota_explicativa_bp_dre_itens FOR EACH ROW EXECUTE FUNCTION fn_chk_grupo_nota_itens();
CREATE TRIGGER trg_nota_wrappers_chk_grupo BEFORE INSERT OR UPDATE OF id_nota_wrapper, id_nota_explicativa_bp_dre ON public.nota_explicativa_bp_dre_wrappers FOR EACH ROW EXECUTE FUNCTION fn_chk_grupo_nota_wrappers();
CREATE TRIGGER trg_invest_investida_chk_grupo BEFORE INSERT OR UPDATE OF id_empresa_investida, id_nota_explicativa_bp_dre ON public.nota_invest_investida FOR EACH ROW EXECUTE FUNCTION fn_chk_grupo_invest_investida();
CREATE TRIGGER trg_nota_wrapper_grupo_imutavel BEFORE UPDATE OF id_grupo_empresarial ON public.nota_wrapper FOR EACH ROW EXECUTE FUNCTION fn_bloqueia_troca_grupo();
CREATE TRIGGER trg_wrapper_operando_chk_grupo BEFORE INSERT OR UPDATE OF id_class_nota_explicativa, id_nota_wrapper ON public.nota_wrapper_operando FOR EACH ROW EXECUTE FUNCTION fn_chk_grupo_wrapper_operando();
CREATE TRIGGER trg_plano_contas_grupo_imutavel BEFORE UPDATE OF id_grupo_empresarial ON public.plano_contas FOR EACH ROW EXECUTE FUNCTION fn_bloqueia_troca_grupo();
CREATE TRIGGER trg_plano_contas_itens_chk_nivel_indicador BEFORE INSERT OR UPDATE OF id_class_indicador ON public.plano_contas_itens FOR EACH ROW EXECUTE FUNCTION fn_chk_nivel_indicador();
CREATE TRIGGER trg_plano_contas_itens_chk_uso_dfc BEFORE INSERT OR UPDATE OF id_class_dfc, id_class_subgrupo ON public.plano_contas_itens FOR EACH ROW EXECUTE FUNCTION fn_chk_uso_dfc();
CREATE TRIGGER trg_plano_itens_chk_grupo BEFORE INSERT OR UPDATE OF id_class_nota_explicativa, id_plano_contas ON public.plano_contas_itens FOR EACH ROW EXECUTE FUNCTION fn_chk_grupo_plano_itens();
CREATE TRIGGER trg_vigencia_chk_grupo BEFORE INSERT OR UPDATE OF empresa_id, plano_contas_id ON public.plano_contas_vigencia FOR EACH ROW EXECUTE FUNCTION fn_chk_grupo_vigencia();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── RLS ──────────────────────────────────────────────────────────────────
alter table public."OLD_conta_natureza" enable row level security;
alter table public.balancete enable row level security;
alter table public.balancete_itens enable row level security;
alter table public.bkp_class_papel_trabalho_20261218 enable row level security;
alter table public.bkp_plano_contas_itens_papel_20261218 enable row level security;
alter table public.class_bp_dre enable row level security;
alter table public.class_bp_dre_subgrupo enable row level security;
alter table public.class_dfc enable row level security;
alter table public.class_dmpl enable row level security;
alter table public.class_grupo enable row level security;
alter table public.class_imobilizado enable row level security;
alter table public.class_indicador enable row level security;
alter table public.class_nota_explicativa enable row level security;
alter table public.class_papel_trabalho enable row level security;
alter table public.class_subgrupo enable row level security;
alter table public.df_campo_calculado enable row level security;
alter table public.df_campo_calculado_operando enable row level security;
alter table public.dfc_ajuste enable row level security;
alter table public.dmpl_movimentacao enable row level security;
alter table public.dmpl_movimentacao_valor enable row level security;
alter table public.empresa enable row level security;
alter table public.grupo_empresarial enable row level security;
alter table public.nota_bpdre_item enable row level security;
alter table public.nota_campo enable row level security;
alter table public.nota_campo_operando enable row level security;
alter table public.nota_detalhe enable row level security;
alter table public.nota_detalhe_conta enable row level security;
alter table public.nota_detalhe_item enable row level security;
alter table public.nota_explicativa_bp_dre enable row level security;
alter table public.nota_explicativa_bp_dre_itens enable row level security;
alter table public.nota_explicativa_bp_dre_wrappers enable row level security;
alter table public.nota_invest_config enable row level security;
alter table public.nota_invest_conta enable row level security;
alter table public.nota_invest_investida enable row level security;
alter table public.nota_invest_subnota enable row level security;
alter table public.nota_invest_valor_mensal enable row level security;
alter table public.nota_invest_wrapper enable row level security;
alter table public.nota_invest_wrapper_item enable row level security;
alter table public.nota_pl_config enable row level security;
alter table public.nota_pl_linha enable row level security;
alter table public.nota_pl_subnota enable row level security;
alter table public.nota_wrapper enable row level security;
alter table public.nota_wrapper_operando enable row level security;
alter table public.plano_contas enable row level security;
alter table public.plano_contas_itens enable row level security;
alter table public.plano_contas_vigencia enable row level security;
alter table public.razao_importacao enable row level security;
alter table public.razao_lancamento enable row level security;
alter table public.user_grupo enable row level security;
alter table public.user_perfil enable row level security;
alter table public.users enable row level security;

-- ── Políticas ────────────────────────────────────────────────────────────
create policy "Autenticados" on public."OLD_conta_natureza" as permissive for all to authenticated
  using (true)
  with check (true);
create policy "OLD_conta_natureza: interno altera" on public."OLD_conta_natureza" as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "OLD_conta_natureza: interno exclui" on public."OLD_conta_natureza" as restrictive for delete to public
  using (fn_is_interno());
create policy "OLD_conta_natureza: interno insere" on public."OLD_conta_natureza" as restrictive for insert to public
  with check (fn_is_interno());
create policy "balancete: acesso via plano_contas_vigencia" on public.balancete as permissive for all to authenticated
  using ((vigencia_id IN ( SELECT plano_contas_vigencia.id
   FROM plano_contas_vigencia)))
  with check ((vigencia_id IN ( SELECT plano_contas_vigencia.id
   FROM plano_contas_vigencia)));
create policy "balancete: interno altera" on public.balancete as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "balancete: interno exclui" on public.balancete as restrictive for delete to public
  using (fn_is_interno());
create policy "balancete: interno insere" on public.balancete as restrictive for insert to public
  with check (fn_is_interno());
create policy "balancete_itens: acesso via balancete" on public.balancete_itens as permissive for all to authenticated
  using ((balancete_id IN ( SELECT balancete.id
   FROM balancete)))
  with check ((balancete_id IN ( SELECT balancete.id
   FROM balancete)));
create policy "balancete_itens: interno altera" on public.balancete_itens as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "balancete_itens: interno exclui" on public.balancete_itens as restrictive for delete to public
  using (fn_is_interno());
create policy "balancete_itens: interno insere" on public.balancete_itens as restrictive for insert to public
  with check (fn_is_interno());
create policy "bkp_class_papel_trabalho_20261218: interno altera" on public.bkp_class_papel_trabalho_20261218 as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "bkp_class_papel_trabalho_20261218: interno exclui" on public.bkp_class_papel_trabalho_20261218 as restrictive for delete to public
  using (fn_is_interno());
create policy "bkp_class_papel_trabalho_20261218: interno insere" on public.bkp_class_papel_trabalho_20261218 as restrictive for insert to public
  with check (fn_is_interno());
create policy "bkp_plano_contas_itens_papel_20261218: interno altera" on public.bkp_plano_contas_itens_papel_20261218 as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "bkp_plano_contas_itens_papel_20261218: interno exclui" on public.bkp_plano_contas_itens_papel_20261218 as restrictive for delete to public
  using (fn_is_interno());
create policy "bkp_plano_contas_itens_papel_20261218: interno insere" on public.bkp_plano_contas_itens_papel_20261218 as restrictive for insert to public
  with check (fn_is_interno());
create policy "class_bp_dre: acesso autenticados" on public.class_bp_dre as permissive for all to public
  using ((auth.uid() IS NOT NULL));
create policy "class_bp_dre: interno altera" on public.class_bp_dre as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "class_bp_dre: interno exclui" on public.class_bp_dre as restrictive for delete to public
  using (fn_is_interno());
create policy "class_bp_dre: interno insere" on public.class_bp_dre as restrictive for insert to public
  with check (fn_is_interno());
create policy "class_bp_dre_subgrupo: acesso autenticados" on public.class_bp_dre_subgrupo as permissive for all to public
  using ((auth.uid() IS NOT NULL));
create policy "class_bp_dre_subgrupo: interno altera" on public.class_bp_dre_subgrupo as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "class_bp_dre_subgrupo: interno exclui" on public.class_bp_dre_subgrupo as restrictive for delete to public
  using (fn_is_interno());
create policy "class_bp_dre_subgrupo: interno insere" on public.class_bp_dre_subgrupo as restrictive for insert to public
  with check (fn_is_interno());
create policy "class_dfc: acesso autenticados" on public.class_dfc as permissive for select to public
  using ((auth.uid() IS NOT NULL));
create policy "class_dmpl: acesso autenticados" on public.class_dmpl as permissive for all to authenticated
  using ((auth.uid() IS NOT NULL))
  with check ((auth.uid() IS NOT NULL));
create policy "class_dmpl: interno altera" on public.class_dmpl as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "class_dmpl: interno exclui" on public.class_dmpl as restrictive for delete to public
  using (fn_is_interno());
create policy "class_dmpl: interno insere" on public.class_dmpl as restrictive for insert to public
  with check (fn_is_interno());
create policy "class_grupo: acesso autenticados" on public.class_grupo as permissive for all to public
  using ((auth.uid() IS NOT NULL));
create policy "class_grupo: interno altera" on public.class_grupo as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "class_grupo: interno exclui" on public.class_grupo as restrictive for delete to public
  using (fn_is_interno());
create policy "class_grupo: interno insere" on public.class_grupo as restrictive for insert to public
  with check (fn_is_interno());
create policy "class_imobilizado: acesso autenticados" on public.class_imobilizado as permissive for all to authenticated
  using ((auth.uid() IS NOT NULL))
  with check ((auth.uid() IS NOT NULL));
create policy "class_imobilizado: interno altera" on public.class_imobilizado as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "class_imobilizado: interno exclui" on public.class_imobilizado as restrictive for delete to public
  using (fn_is_interno());
create policy "class_imobilizado: interno insere" on public.class_imobilizado as restrictive for insert to public
  with check (fn_is_interno());
create policy "class_indicador: acesso autenticados" on public.class_indicador as permissive for select to public
  using ((auth.uid() IS NOT NULL));
create policy "class_nota_explicativa: acesso por grupo" on public.class_nota_explicativa as permissive for all to authenticated
  using ((id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)))
  with check ((id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)));
create policy "class_nota_explicativa: interno altera" on public.class_nota_explicativa as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "class_nota_explicativa: interno exclui" on public.class_nota_explicativa as restrictive for delete to public
  using (fn_is_interno());
create policy "class_nota_explicativa: interno insere" on public.class_nota_explicativa as restrictive for insert to public
  with check (fn_is_interno());
create policy "class_papel_trabalho: acesso autenticados" on public.class_papel_trabalho as permissive for all to public
  using ((auth.uid() IS NOT NULL));
create policy "class_papel_trabalho: interno altera" on public.class_papel_trabalho as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "class_papel_trabalho: interno exclui" on public.class_papel_trabalho as restrictive for delete to public
  using (fn_is_interno());
create policy "class_papel_trabalho: interno insere" on public.class_papel_trabalho as restrictive for insert to public
  with check (fn_is_interno());
create policy "class_subgrupo: acesso autenticados" on public.class_subgrupo as permissive for all to public
  using ((auth.uid() IS NOT NULL));
create policy "class_subgrupo: interno altera" on public.class_subgrupo as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "class_subgrupo: interno exclui" on public.class_subgrupo as restrictive for delete to public
  using (fn_is_interno());
create policy "class_subgrupo: interno insere" on public.class_subgrupo as restrictive for insert to public
  with check (fn_is_interno());
create policy "df_campo_calculado: acesso autenticados" on public.df_campo_calculado as permissive for all to authenticated
  using ((auth.uid() IS NOT NULL))
  with check ((auth.uid() IS NOT NULL));
create policy "df_campo_calculado: interno altera" on public.df_campo_calculado as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "df_campo_calculado: interno exclui" on public.df_campo_calculado as restrictive for delete to public
  using (fn_is_interno());
create policy "df_campo_calculado: interno insere" on public.df_campo_calculado as restrictive for insert to public
  with check (fn_is_interno());
create policy "df_campo_calculado_operando: acesso autenticados" on public.df_campo_calculado_operando as permissive for all to authenticated
  using ((auth.uid() IS NOT NULL))
  with check ((auth.uid() IS NOT NULL));
create policy "df_campo_calculado_operando: interno altera" on public.df_campo_calculado_operando as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "df_campo_calculado_operando: interno exclui" on public.df_campo_calculado_operando as restrictive for delete to public
  using (fn_is_interno());
create policy "df_campo_calculado_operando: interno insere" on public.df_campo_calculado_operando as restrictive for insert to public
  with check (fn_is_interno());
create policy "dfc_ajuste: acesso via empresa" on public.dfc_ajuste as permissive for all to authenticated
  using ((empresa_id IN ( SELECT empresa.id
   FROM empresa)))
  with check ((empresa_id IN ( SELECT empresa.id
   FROM empresa)));
create policy "dfc_ajuste: interno altera" on public.dfc_ajuste as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "dfc_ajuste: interno exclui" on public.dfc_ajuste as restrictive for delete to public
  using (fn_is_interno());
create policy "dfc_ajuste: interno insere" on public.dfc_ajuste as restrictive for insert to public
  with check (fn_is_interno());
create policy "dmpl_movimentacao: acesso via empresa" on public.dmpl_movimentacao as permissive for all to authenticated
  using ((empresa_id IN ( SELECT empresa.id
   FROM empresa)))
  with check ((empresa_id IN ( SELECT empresa.id
   FROM empresa)));
create policy "dmpl_movimentacao: interno altera" on public.dmpl_movimentacao as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "dmpl_movimentacao: interno exclui" on public.dmpl_movimentacao as restrictive for delete to public
  using (fn_is_interno());
create policy "dmpl_movimentacao: interno insere" on public.dmpl_movimentacao as restrictive for insert to public
  with check (fn_is_interno());
create policy "dmpl_movimentacao_valor: acesso via dmpl_movimentacao" on public.dmpl_movimentacao_valor as permissive for all to authenticated
  using ((id_dmpl_movimentacao IN ( SELECT dmpl_movimentacao.id
   FROM dmpl_movimentacao)))
  with check ((id_dmpl_movimentacao IN ( SELECT dmpl_movimentacao.id
   FROM dmpl_movimentacao)));
create policy "dmpl_movimentacao_valor: interno altera" on public.dmpl_movimentacao_valor as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "dmpl_movimentacao_valor: interno exclui" on public.dmpl_movimentacao_valor as restrictive for delete to public
  using (fn_is_interno());
create policy "dmpl_movimentacao_valor: interno insere" on public.dmpl_movimentacao_valor as restrictive for insert to public
  with check (fn_is_interno());
create policy "empresa: acesso por grupo" on public.empresa as permissive for all to authenticated
  using ((id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)))
  with check ((id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)));
create policy "empresa: interno altera" on public.empresa as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "empresa: interno exclui" on public.empresa as restrictive for delete to public
  using (fn_is_interno());
create policy "empresa: interno insere" on public.empresa as restrictive for insert to public
  with check (fn_is_interno());
create policy "grupo_empresarial: interno altera" on public.grupo_empresarial as permissive for update to authenticated
  using ((fn_is_interno() AND (id IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario))))
  with check (fn_is_interno());
create policy "grupo_empresarial: interno exclui" on public.grupo_empresarial as permissive for delete to authenticated
  using ((fn_is_interno() AND (id IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario))));
create policy "grupo_empresarial: leitura por acesso" on public.grupo_empresarial as permissive for select to authenticated
  using ((id IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)));
create policy "nota_bpdre_item: acesso via nota_explicativa_bp_dre" on public.nota_bpdre_item as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_bpdre_item: interno altera" on public.nota_bpdre_item as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_bpdre_item: interno exclui" on public.nota_bpdre_item as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_bpdre_item: interno insere" on public.nota_bpdre_item as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_campo: acesso via nota_explicativa_bp_dre" on public.nota_campo as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_campo: interno altera" on public.nota_campo as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_campo: interno exclui" on public.nota_campo as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_campo: interno insere" on public.nota_campo as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_campo_operando: acesso via nota_campo" on public.nota_campo_operando as permissive for all to authenticated
  using ((id_nota_campo IN ( SELECT nota_campo.id
   FROM nota_campo)))
  with check ((id_nota_campo IN ( SELECT nota_campo.id
   FROM nota_campo)));
create policy "nota_campo_operando: interno altera" on public.nota_campo_operando as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_campo_operando: interno exclui" on public.nota_campo_operando as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_campo_operando: interno insere" on public.nota_campo_operando as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_detalhe: acesso via nota_explicativa_bp_dre" on public.nota_detalhe as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_detalhe: interno altera" on public.nota_detalhe as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_detalhe: interno exclui" on public.nota_detalhe as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_detalhe: interno insere" on public.nota_detalhe as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_detalhe_conta: acesso via nota_detalhe" on public.nota_detalhe_conta as permissive for all to authenticated
  using ((id_nota_detalhe IN ( SELECT nota_detalhe.id
   FROM nota_detalhe)))
  with check ((id_nota_detalhe IN ( SELECT nota_detalhe.id
   FROM nota_detalhe)));
create policy "nota_detalhe_conta: interno altera" on public.nota_detalhe_conta as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_detalhe_conta: interno exclui" on public.nota_detalhe_conta as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_detalhe_conta: interno insere" on public.nota_detalhe_conta as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_detalhe_item: acesso via nota_detalhe" on public.nota_detalhe_item as permissive for all to authenticated
  using ((id_nota_detalhe IN ( SELECT nota_detalhe.id
   FROM nota_detalhe)))
  with check ((id_nota_detalhe IN ( SELECT nota_detalhe.id
   FROM nota_detalhe)));
create policy "nota_detalhe_item: interno altera" on public.nota_detalhe_item as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_detalhe_item: interno exclui" on public.nota_detalhe_item as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_detalhe_item: interno insere" on public.nota_detalhe_item as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_explicativa_bp_dre: acesso via empresa" on public.nota_explicativa_bp_dre as permissive for all to authenticated
  using ((id_empresa IN ( SELECT empresa.id
   FROM empresa)))
  with check ((id_empresa IN ( SELECT empresa.id
   FROM empresa)));
create policy "nota_explicativa_bp_dre: interno altera" on public.nota_explicativa_bp_dre as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_explicativa_bp_dre: interno exclui" on public.nota_explicativa_bp_dre as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_explicativa_bp_dre: interno insere" on public.nota_explicativa_bp_dre as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_explicativa_bp_dre_itens: acesso via nota_explicativa_bp_d" on public.nota_explicativa_bp_dre_itens as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_explicativa_bp_dre_itens: interno altera" on public.nota_explicativa_bp_dre_itens as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_explicativa_bp_dre_itens: interno exclui" on public.nota_explicativa_bp_dre_itens as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_explicativa_bp_dre_itens: interno insere" on public.nota_explicativa_bp_dre_itens as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_explicativa_bp_dre_wrappers: acesso via nota_explicativa_b" on public.nota_explicativa_bp_dre_wrappers as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_explicativa_bp_dre_wrappers: interno altera" on public.nota_explicativa_bp_dre_wrappers as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_explicativa_bp_dre_wrappers: interno exclui" on public.nota_explicativa_bp_dre_wrappers as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_explicativa_bp_dre_wrappers: interno insere" on public.nota_explicativa_bp_dre_wrappers as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_invest_config: acesso via nota_explicativa_bp_dre" on public.nota_invest_config as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_invest_config: interno altera" on public.nota_invest_config as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_invest_config: interno exclui" on public.nota_invest_config as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_invest_config: interno insere" on public.nota_invest_config as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_invest_conta: acesso via nota_invest_investida" on public.nota_invest_conta as permissive for all to authenticated
  using ((id_nota_invest_investida IN ( SELECT nota_invest_investida.id
   FROM nota_invest_investida)))
  with check ((id_nota_invest_investida IN ( SELECT nota_invest_investida.id
   FROM nota_invest_investida)));
create policy "nota_invest_conta: interno altera" on public.nota_invest_conta as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_invest_conta: interno exclui" on public.nota_invest_conta as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_invest_conta: interno insere" on public.nota_invest_conta as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_invest_investida: acesso via nota_explicativa_bp_dre" on public.nota_invest_investida as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_invest_investida: interno altera" on public.nota_invest_investida as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_invest_investida: interno exclui" on public.nota_invest_investida as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_invest_investida: interno insere" on public.nota_invest_investida as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_invest_subnota: acesso via nota_explicativa_bp_dre" on public.nota_invest_subnota as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_invest_subnota: interno altera" on public.nota_invest_subnota as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_invest_subnota: interno exclui" on public.nota_invest_subnota as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_invest_subnota: interno insere" on public.nota_invest_subnota as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_invest_valor_mensal: acesso via nota_invest_investida" on public.nota_invest_valor_mensal as permissive for all to authenticated
  using ((id_nota_invest_investida IN ( SELECT nota_invest_investida.id
   FROM nota_invest_investida)))
  with check ((id_nota_invest_investida IN ( SELECT nota_invest_investida.id
   FROM nota_invest_investida)));
create policy "nota_invest_valor_mensal: interno altera" on public.nota_invest_valor_mensal as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_invest_valor_mensal: interno exclui" on public.nota_invest_valor_mensal as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_invest_valor_mensal: interno insere" on public.nota_invest_valor_mensal as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_invest_wrapper: acesso via nota_invest_subnota" on public.nota_invest_wrapper as permissive for all to authenticated
  using ((id_nota_invest_subnota IN ( SELECT nota_invest_subnota.id
   FROM nota_invest_subnota)))
  with check ((id_nota_invest_subnota IN ( SELECT nota_invest_subnota.id
   FROM nota_invest_subnota)));
create policy "nota_invest_wrapper: interno altera" on public.nota_invest_wrapper as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_invest_wrapper: interno exclui" on public.nota_invest_wrapper as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_invest_wrapper: interno insere" on public.nota_invest_wrapper as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_invest_wrapper_item: acesso via nota_invest_wrapper" on public.nota_invest_wrapper_item as permissive for all to authenticated
  using ((id_nota_invest_wrapper IN ( SELECT nota_invest_wrapper.id
   FROM nota_invest_wrapper)))
  with check ((id_nota_invest_wrapper IN ( SELECT nota_invest_wrapper.id
   FROM nota_invest_wrapper)));
create policy "nota_invest_wrapper_item: interno altera" on public.nota_invest_wrapper_item as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_invest_wrapper_item: interno exclui" on public.nota_invest_wrapper_item as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_invest_wrapper_item: interno insere" on public.nota_invest_wrapper_item as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_pl_config: acesso via nota_explicativa_bp_dre" on public.nota_pl_config as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_pl_config: interno altera" on public.nota_pl_config as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_pl_config: interno exclui" on public.nota_pl_config as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_pl_config: interno insere" on public.nota_pl_config as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_pl_linha: acesso via nota_explicativa_bp_dre" on public.nota_pl_linha as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_pl_linha: interno altera" on public.nota_pl_linha as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_pl_linha: interno exclui" on public.nota_pl_linha as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_pl_linha: interno insere" on public.nota_pl_linha as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_pl_subnota: acesso via nota_explicativa_bp_dre" on public.nota_pl_subnota as permissive for all to authenticated
  using ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)))
  with check ((id_nota_explicativa_bp_dre IN ( SELECT nota_explicativa_bp_dre.id
   FROM nota_explicativa_bp_dre)));
create policy "nota_pl_subnota: interno altera" on public.nota_pl_subnota as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_pl_subnota: interno exclui" on public.nota_pl_subnota as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_pl_subnota: interno insere" on public.nota_pl_subnota as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_wrapper: acesso por grupo" on public.nota_wrapper as permissive for all to authenticated
  using ((id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)))
  with check ((id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)));
create policy "nota_wrapper: interno altera" on public.nota_wrapper as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_wrapper: interno exclui" on public.nota_wrapper as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_wrapper: interno insere" on public.nota_wrapper as restrictive for insert to public
  with check (fn_is_interno());
create policy "nota_wrapper_operando: acesso via nota_wrapper" on public.nota_wrapper_operando as permissive for all to authenticated
  using ((id_nota_wrapper IN ( SELECT nota_wrapper.id
   FROM nota_wrapper)))
  with check ((id_nota_wrapper IN ( SELECT nota_wrapper.id
   FROM nota_wrapper)));
create policy "nota_wrapper_operando: interno altera" on public.nota_wrapper_operando as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "nota_wrapper_operando: interno exclui" on public.nota_wrapper_operando as restrictive for delete to public
  using (fn_is_interno());
create policy "nota_wrapper_operando: interno insere" on public.nota_wrapper_operando as restrictive for insert to public
  with check (fn_is_interno());
create policy "plano_contas: acesso por grupo" on public.plano_contas as permissive for all to authenticated
  using ((id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)))
  with check ((id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario)));
create policy "plano_contas: interno altera" on public.plano_contas as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "plano_contas: interno exclui" on public.plano_contas as restrictive for delete to public
  using (fn_is_interno());
create policy "plano_contas: interno insere" on public.plano_contas as restrictive for insert to public
  with check (fn_is_interno());
create policy "plano_contas_itens: acesso via plano_contas" on public.plano_contas_itens as permissive for all to authenticated
  using ((id_plano_contas IN ( SELECT plano_contas.id
   FROM plano_contas)))
  with check ((id_plano_contas IN ( SELECT plano_contas.id
   FROM plano_contas)));
create policy "plano_contas_itens: interno altera" on public.plano_contas_itens as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "plano_contas_itens: interno exclui" on public.plano_contas_itens as restrictive for delete to public
  using (fn_is_interno());
create policy "plano_contas_itens: interno insere" on public.plano_contas_itens as restrictive for insert to public
  with check (fn_is_interno());
create policy "plano_contas_vigencia: acesso via empresa" on public.plano_contas_vigencia as permissive for all to authenticated
  using ((empresa_id IN ( SELECT empresa.id
   FROM empresa)))
  with check ((empresa_id IN ( SELECT empresa.id
   FROM empresa)));
create policy "plano_contas_vigencia: interno altera" on public.plano_contas_vigencia as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "plano_contas_vigencia: interno exclui" on public.plano_contas_vigencia as restrictive for delete to public
  using (fn_is_interno());
create policy "plano_contas_vigencia: interno insere" on public.plano_contas_vigencia as restrictive for insert to public
  with check (fn_is_interno());
create policy "razao_importacao: acesso via empresa" on public.razao_importacao as permissive for all to authenticated
  using ((empresa_id IN ( SELECT empresa.id
   FROM empresa)))
  with check ((empresa_id IN ( SELECT empresa.id
   FROM empresa)));
create policy "razao_importacao: interno altera" on public.razao_importacao as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "razao_importacao: interno exclui" on public.razao_importacao as restrictive for delete to public
  using (fn_is_interno());
create policy "razao_importacao: interno insere" on public.razao_importacao as restrictive for insert to public
  with check (fn_is_interno());
create policy "razao_lancamento: acesso via empresa" on public.razao_lancamento as permissive for all to authenticated
  using ((empresa_id IN ( SELECT empresa.id
   FROM empresa)))
  with check ((empresa_id IN ( SELECT empresa.id
   FROM empresa)));
create policy "razao_lancamento: interno altera" on public.razao_lancamento as restrictive for update to public
  using (fn_is_interno())
  with check (fn_is_interno());
create policy "razao_lancamento: interno exclui" on public.razao_lancamento as restrictive for delete to public
  using (fn_is_interno());
create policy "razao_lancamento: interno insere" on public.razao_lancamento as restrictive for insert to public
  with check (fn_is_interno());
create policy "user_grupo: interno desvincula" on public.user_grupo as permissive for delete to authenticated
  using ((fn_is_interno() AND (id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario))));
create policy "user_grupo: interno ve vinculos dos seus grupos" on public.user_grupo as permissive for select to authenticated
  using ((fn_is_interno() AND (id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario))));
create policy "user_grupo: interno vincula" on public.user_grupo as permissive for insert to authenticated
  with check ((fn_is_interno() AND (id_grupo_empresarial IN ( SELECT fn_grupos_usuario() AS fn_grupos_usuario))));
create policy "user_grupo: ver proprios vinculos" on public.user_grupo as permissive for select to authenticated
  using ((id_user = ( SELECT auth.uid() AS uid)));
create policy "user_perfil: ver proprios vinculos" on public.user_perfil as permissive for select to public
  using ((auth.uid() = id_user));
create policy "users: editar proprio perfil" on public.users as permissive for update to public
  using ((auth.uid() = id));
create policy "users: interno ve todos" on public.users as permissive for select to authenticated
  using (fn_is_interno());
create policy "users: ver proprio perfil" on public.users as permissive for select to public
  using ((auth.uid() = id));

-- ── Permissões ───────────────────────────────────────────────────────────
revoke all on table public."OLD_conta_natureza" from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public."OLD_conta_natureza" to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public."OLD_conta_natureza" to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public."OLD_conta_natureza" to service_role;
revoke all on table public.balancete from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.balancete to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.balancete to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.balancete to service_role;
revoke all on table public.balancete_itens from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.balancete_itens to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.balancete_itens to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.balancete_itens to service_role;
revoke all on table public.bkp_class_papel_trabalho_20261218 from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bkp_class_papel_trabalho_20261218 to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bkp_class_papel_trabalho_20261218 to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bkp_class_papel_trabalho_20261218 to service_role;
revoke all on table public.bkp_plano_contas_itens_papel_20261218 from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bkp_plano_contas_itens_papel_20261218 to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bkp_plano_contas_itens_papel_20261218 to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bkp_plano_contas_itens_papel_20261218 to service_role;
revoke all on table public.class_bp_dre from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_bp_dre to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_bp_dre to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_bp_dre to service_role;
revoke all on table public.class_bp_dre_subgrupo from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_bp_dre_subgrupo to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_bp_dre_subgrupo to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_bp_dre_subgrupo to service_role;
revoke all on table public.class_dfc from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_dfc to service_role;
grant select on table public.class_dfc to authenticated;
revoke all on table public.class_dmpl from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_dmpl to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_dmpl to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_dmpl to service_role;
revoke all on table public.class_grupo from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_grupo to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_grupo to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_grupo to service_role;
revoke all on table public.class_imobilizado from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_imobilizado to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_imobilizado to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_imobilizado to service_role;
revoke all on table public.class_indicador from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_indicador to service_role;
grant select on table public.class_indicador to authenticated;
revoke all on table public.class_nota_explicativa from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_nota_explicativa to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_nota_explicativa to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_nota_explicativa to service_role;
revoke all on table public.class_papel_trabalho from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_papel_trabalho to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_papel_trabalho to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_papel_trabalho to service_role;
revoke all on table public.class_subgrupo from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_subgrupo to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_subgrupo to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.class_subgrupo to service_role;
revoke all on table public.df_campo_calculado from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.df_campo_calculado to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.df_campo_calculado to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.df_campo_calculado to service_role;
revoke all on table public.df_campo_calculado_operando from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.df_campo_calculado_operando to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.df_campo_calculado_operando to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.df_campo_calculado_operando to service_role;
revoke all on table public.dfc_ajuste from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dfc_ajuste to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dfc_ajuste to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dfc_ajuste to service_role;
revoke all on table public.dmpl_movimentacao from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dmpl_movimentacao to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dmpl_movimentacao to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dmpl_movimentacao to service_role;
revoke all on table public.dmpl_movimentacao_valor from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dmpl_movimentacao_valor to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dmpl_movimentacao_valor to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dmpl_movimentacao_valor to service_role;
revoke all on table public.empresa from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.empresa to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.empresa to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.empresa to service_role;
revoke all on table public.grupo_empresarial from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.grupo_empresarial to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.grupo_empresarial to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.grupo_empresarial to service_role;
revoke all on table public.nota_bpdre_item from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_bpdre_item to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_bpdre_item to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_bpdre_item to service_role;
revoke all on table public.nota_campo from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_campo to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_campo to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_campo to service_role;
revoke all on table public.nota_campo_operando from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_campo_operando to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_campo_operando to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_campo_operando to service_role;
revoke all on table public.nota_detalhe from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe to service_role;
revoke all on table public.nota_detalhe_conta from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe_conta to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe_conta to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe_conta to service_role;
revoke all on table public.nota_detalhe_item from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe_item to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe_item to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_detalhe_item to service_role;
revoke all on table public.nota_explicativa_bp_dre from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre to service_role;
revoke all on table public.nota_explicativa_bp_dre_itens from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre_itens to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre_itens to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre_itens to service_role;
revoke all on table public.nota_explicativa_bp_dre_wrappers from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre_wrappers to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre_wrappers to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_explicativa_bp_dre_wrappers to service_role;
revoke all on table public.nota_invest_config from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_config to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_config to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_config to service_role;
revoke all on table public.nota_invest_conta from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_conta to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_conta to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_conta to service_role;
revoke all on table public.nota_invest_investida from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_investida to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_investida to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_investida to service_role;
revoke all on table public.nota_invest_subnota from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_subnota to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_subnota to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_subnota to service_role;
revoke all on table public.nota_invest_valor_mensal from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_valor_mensal to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_valor_mensal to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_valor_mensal to service_role;
revoke all on table public.nota_invest_wrapper from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_wrapper to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_wrapper to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_wrapper to service_role;
revoke all on table public.nota_invest_wrapper_item from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_wrapper_item to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_wrapper_item to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_invest_wrapper_item to service_role;
revoke all on table public.nota_pl_config from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_config to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_config to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_config to service_role;
revoke all on table public.nota_pl_linha from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_linha to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_linha to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_linha to service_role;
revoke all on table public.nota_pl_subnota from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_subnota to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_subnota to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_pl_subnota to service_role;
revoke all on table public.nota_wrapper from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_wrapper to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_wrapper to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_wrapper to service_role;
revoke all on table public.nota_wrapper_operando from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_wrapper_operando to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_wrapper_operando to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.nota_wrapper_operando to service_role;
revoke all on table public.plano_contas from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas to service_role;
revoke all on table public.plano_contas_itens from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas_itens to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas_itens to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas_itens to service_role;
revoke all on table public.plano_contas_vigencia from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas_vigencia to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas_vigencia to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.plano_contas_vigencia to service_role;
revoke all on table public.razao_importacao from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.razao_importacao to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.razao_importacao to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.razao_importacao to service_role;
revoke all on table public.razao_lancamento from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.razao_lancamento to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.razao_lancamento to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.razao_lancamento to service_role;
revoke all on table public.user_grupo from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.user_grupo to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.user_grupo to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.user_grupo to service_role;
revoke all on table public.user_perfil from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.user_perfil to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.user_perfil to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.user_perfil to service_role;
revoke all on table public.users from public, anon, authenticated, service_role;
grant select, truncate, references, trigger, maintain on table public.users to anon;
grant select, truncate, references, trigger, maintain on table public.users to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.users to service_role;
revoke all on table public.vw_balancete_periodo from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_balancete_periodo to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_balancete_periodo to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_balancete_periodo to service_role;
revoke all on table public.vw_empresas_balancetes_vigencia from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_empresas_balancetes_vigencia to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_empresas_balancetes_vigencia to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_empresas_balancetes_vigencia to service_role;
revoke all on table public.vw_empresas_planocontas_vigencia from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_empresas_planocontas_vigencia to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_empresas_planocontas_vigencia to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_empresas_planocontas_vigencia to service_role;
revoke all on table public.vw_planocontas_vigencia from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_planocontas_vigencia to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_planocontas_vigencia to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vw_planocontas_vigencia to service_role;
revoke all on sequence public.balancete_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.balancete_id_seq to anon;
grant select, update, usage on sequence public.balancete_id_seq to authenticated;
grant select, update, usage on sequence public.balancete_id_seq to service_role;
revoke all on sequence public.balancete_itens_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.balancete_itens_id_seq to anon;
grant select, update, usage on sequence public.balancete_itens_id_seq to authenticated;
grant select, update, usage on sequence public.balancete_itens_id_seq to service_role;
revoke all on sequence public.class_bp_dre_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.class_bp_dre_id_seq to anon;
grant select, update, usage on sequence public.class_bp_dre_id_seq to authenticated;
grant select, update, usage on sequence public.class_bp_dre_id_seq to service_role;
revoke all on sequence public.class_bp_dre_subgrupo_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.class_bp_dre_subgrupo_id_seq to anon;
grant select, update, usage on sequence public.class_bp_dre_subgrupo_id_seq to authenticated;
grant select, update, usage on sequence public.class_bp_dre_subgrupo_id_seq to service_role;
revoke all on sequence public.class_dfc_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.class_dfc_id_seq to anon;
grant select, update, usage on sequence public.class_dfc_id_seq to authenticated;
grant select, update, usage on sequence public.class_dfc_id_seq to service_role;
revoke all on sequence public.class_dmpl_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.class_dmpl_id_seq to anon;
grant select, update, usage on sequence public.class_dmpl_id_seq to authenticated;
grant select, update, usage on sequence public.class_dmpl_id_seq to service_role;
revoke all on sequence public.class_imobilizado_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.class_imobilizado_id_seq to anon;
grant select, update, usage on sequence public.class_imobilizado_id_seq to authenticated;
grant select, update, usage on sequence public.class_imobilizado_id_seq to service_role;
revoke all on sequence public.class_indicador_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.class_indicador_id_seq to anon;
grant select, update, usage on sequence public.class_indicador_id_seq to authenticated;
grant select, update, usage on sequence public.class_indicador_id_seq to service_role;
revoke all on sequence public.class_ne_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.class_ne_id_seq to anon;
grant select, update, usage on sequence public.class_ne_id_seq to authenticated;
grant select, update, usage on sequence public.class_ne_id_seq to service_role;
revoke all on sequence public.class_subgrupo_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.class_subgrupo_id_seq to anon;
grant select, update, usage on sequence public.class_subgrupo_id_seq to authenticated;
grant select, update, usage on sequence public.class_subgrupo_id_seq to service_role;
revoke all on sequence public.df_campo_calculado_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.df_campo_calculado_id_seq to anon;
grant select, update, usage on sequence public.df_campo_calculado_id_seq to authenticated;
grant select, update, usage on sequence public.df_campo_calculado_id_seq to service_role;
revoke all on sequence public.df_campo_calculado_operando_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.df_campo_calculado_operando_id_seq to anon;
grant select, update, usage on sequence public.df_campo_calculado_operando_id_seq to authenticated;
grant select, update, usage on sequence public.df_campo_calculado_operando_id_seq to service_role;
revoke all on sequence public.dfc_ajuste_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dfc_ajuste_id_seq to anon;
grant select, update, usage on sequence public.dfc_ajuste_id_seq to authenticated;
grant select, update, usage on sequence public.dfc_ajuste_id_seq to service_role;
revoke all on sequence public.dmpl_movimentacao_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dmpl_movimentacao_id_seq to anon;
grant select, update, usage on sequence public.dmpl_movimentacao_id_seq to authenticated;
grant select, update, usage on sequence public.dmpl_movimentacao_id_seq to service_role;
revoke all on sequence public.dmpl_movimentacao_valor_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dmpl_movimentacao_valor_id_seq to anon;
grant select, update, usage on sequence public.dmpl_movimentacao_valor_id_seq to authenticated;
grant select, update, usage on sequence public.dmpl_movimentacao_valor_id_seq to service_role;
revoke all on sequence public.empresa_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.empresa_id_seq to anon;
grant select, update, usage on sequence public.empresa_id_seq to authenticated;
grant select, update, usage on sequence public.empresa_id_seq to service_role;
revoke all on sequence public.grupo_empresarial_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.grupo_empresarial_id_seq to anon;
grant select, update, usage on sequence public.grupo_empresarial_id_seq to authenticated;
grant select, update, usage on sequence public.grupo_empresarial_id_seq to service_role;
revoke all on sequence public.nota_bpdre_item_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_bpdre_item_id_seq to anon;
grant select, update, usage on sequence public.nota_bpdre_item_id_seq to authenticated;
grant select, update, usage on sequence public.nota_bpdre_item_id_seq to service_role;
revoke all on sequence public.nota_campo_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_campo_id_seq to anon;
grant select, update, usage on sequence public.nota_campo_id_seq to authenticated;
grant select, update, usage on sequence public.nota_campo_id_seq to service_role;
revoke all on sequence public.nota_campo_operando_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_campo_operando_id_seq to anon;
grant select, update, usage on sequence public.nota_campo_operando_id_seq to authenticated;
grant select, update, usage on sequence public.nota_campo_operando_id_seq to service_role;
revoke all on sequence public.nota_detalhe_conta_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_detalhe_conta_id_seq to anon;
grant select, update, usage on sequence public.nota_detalhe_conta_id_seq to authenticated;
grant select, update, usage on sequence public.nota_detalhe_conta_id_seq to service_role;
revoke all on sequence public.nota_detalhe_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_detalhe_id_seq to anon;
grant select, update, usage on sequence public.nota_detalhe_id_seq to authenticated;
grant select, update, usage on sequence public.nota_detalhe_id_seq to service_role;
revoke all on sequence public.nota_detalhe_item_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_detalhe_item_id_seq to anon;
grant select, update, usage on sequence public.nota_detalhe_item_id_seq to authenticated;
grant select, update, usage on sequence public.nota_detalhe_item_id_seq to service_role;
revoke all on sequence public.nota_explicativa_bp_dre_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_id_seq to anon;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_id_seq to authenticated;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_id_seq to service_role;
revoke all on sequence public.nota_explicativa_bp_dre_itens_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_itens_id_seq to anon;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_itens_id_seq to authenticated;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_itens_id_seq to service_role;
revoke all on sequence public.nota_explicativa_bp_dre_variaveis_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_variaveis_id_seq to anon;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_variaveis_id_seq to authenticated;
grant select, update, usage on sequence public.nota_explicativa_bp_dre_variaveis_id_seq to service_role;
revoke all on sequence public.nota_invest_conta_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_invest_conta_id_seq to anon;
grant select, update, usage on sequence public.nota_invest_conta_id_seq to authenticated;
grant select, update, usage on sequence public.nota_invest_conta_id_seq to service_role;
revoke all on sequence public.nota_invest_investida_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_invest_investida_id_seq to anon;
grant select, update, usage on sequence public.nota_invest_investida_id_seq to authenticated;
grant select, update, usage on sequence public.nota_invest_investida_id_seq to service_role;
revoke all on sequence public.nota_invest_subnota_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_invest_subnota_id_seq to anon;
grant select, update, usage on sequence public.nota_invest_subnota_id_seq to authenticated;
grant select, update, usage on sequence public.nota_invest_subnota_id_seq to service_role;
revoke all on sequence public.nota_invest_valor_mensal_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_invest_valor_mensal_id_seq to anon;
grant select, update, usage on sequence public.nota_invest_valor_mensal_id_seq to authenticated;
grant select, update, usage on sequence public.nota_invest_valor_mensal_id_seq to service_role;
revoke all on sequence public.nota_invest_wrapper_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_invest_wrapper_id_seq to anon;
grant select, update, usage on sequence public.nota_invest_wrapper_id_seq to authenticated;
grant select, update, usage on sequence public.nota_invest_wrapper_id_seq to service_role;
revoke all on sequence public.nota_invest_wrapper_item_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_invest_wrapper_item_id_seq to anon;
grant select, update, usage on sequence public.nota_invest_wrapper_item_id_seq to authenticated;
grant select, update, usage on sequence public.nota_invest_wrapper_item_id_seq to service_role;
revoke all on sequence public.nota_pl_linha_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_pl_linha_id_seq to anon;
grant select, update, usage on sequence public.nota_pl_linha_id_seq to authenticated;
grant select, update, usage on sequence public.nota_pl_linha_id_seq to service_role;
revoke all on sequence public.nota_pl_subnota_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_pl_subnota_id_seq to anon;
grant select, update, usage on sequence public.nota_pl_subnota_id_seq to authenticated;
grant select, update, usage on sequence public.nota_pl_subnota_id_seq to service_role;
revoke all on sequence public.nota_variavel_operando_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_variavel_operando_id_seq to anon;
grant select, update, usage on sequence public.nota_variavel_operando_id_seq to authenticated;
grant select, update, usage on sequence public.nota_variavel_operando_id_seq to service_role;
revoke all on sequence public.nota_wrapper_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.nota_wrapper_id_seq to anon;
grant select, update, usage on sequence public.nota_wrapper_id_seq to authenticated;
grant select, update, usage on sequence public.nota_wrapper_id_seq to service_role;
revoke all on sequence public.papel_trabalho_grupo_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.papel_trabalho_grupo_id_seq to anon;
grant select, update, usage on sequence public.papel_trabalho_grupo_id_seq to authenticated;
grant select, update, usage on sequence public.papel_trabalho_grupo_id_seq to service_role;
revoke all on sequence public.papel_trabalho_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.papel_trabalho_id_seq to anon;
grant select, update, usage on sequence public.papel_trabalho_id_seq to authenticated;
grant select, update, usage on sequence public.papel_trabalho_id_seq to service_role;
revoke all on sequence public.papel_trabalho_subgrupo_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.papel_trabalho_subgrupo_id_seq to anon;
grant select, update, usage on sequence public.papel_trabalho_subgrupo_id_seq to authenticated;
grant select, update, usage on sequence public.papel_trabalho_subgrupo_id_seq to service_role;
revoke all on sequence public.plano_contas_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.plano_contas_id_seq to anon;
grant select, update, usage on sequence public.plano_contas_id_seq to authenticated;
grant select, update, usage on sequence public.plano_contas_id_seq to service_role;
revoke all on sequence public.plano_contas_itens_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.plano_contas_itens_id_seq to anon;
grant select, update, usage on sequence public.plano_contas_itens_id_seq to authenticated;
grant select, update, usage on sequence public.plano_contas_itens_id_seq to service_role;
revoke all on sequence public.plano_contas_vigencia_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.plano_contas_vigencia_id_seq to anon;
grant select, update, usage on sequence public.plano_contas_vigencia_id_seq to authenticated;
grant select, update, usage on sequence public.plano_contas_vigencia_id_seq to service_role;
revoke all on sequence public.razao_importacao_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.razao_importacao_id_seq to anon;
grant select, update, usage on sequence public.razao_importacao_id_seq to authenticated;
grant select, update, usage on sequence public.razao_importacao_id_seq to service_role;
revoke all on sequence public.razao_lancamento_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.razao_lancamento_id_seq to anon;
grant select, update, usage on sequence public.razao_lancamento_id_seq to authenticated;
grant select, update, usage on sequence public.razao_lancamento_id_seq to service_role;
revoke all on sequence public.user_grupo_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.user_grupo_id_seq to anon;
grant select, update, usage on sequence public.user_grupo_id_seq to authenticated;
grant select, update, usage on sequence public.user_grupo_id_seq to service_role;
revoke all on sequence public.user_perfil_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.user_perfil_id_seq to anon;
grant select, update, usage on sequence public.user_perfil_id_seq to authenticated;
grant select, update, usage on sequence public.user_perfil_id_seq to service_role;
grant update (nome) on public.users to authenticated;
revoke all on function public.fn_bloqueia_troca_grupo() from public, anon, authenticated, service_role;
grant execute on function public.fn_bloqueia_troca_grupo() to public;
grant execute on function public.fn_bloqueia_troca_grupo() to anon;
grant execute on function public.fn_bloqueia_troca_grupo() to authenticated;
grant execute on function public.fn_bloqueia_troca_grupo() to service_role;
revoke all on function public.fn_chk_grupo_invest_investida() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_grupo_invest_investida() to public;
grant execute on function public.fn_chk_grupo_invest_investida() to anon;
grant execute on function public.fn_chk_grupo_invest_investida() to authenticated;
grant execute on function public.fn_chk_grupo_invest_investida() to service_role;
revoke all on function public.fn_chk_grupo_nota_campo_operando() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_grupo_nota_campo_operando() to public;
grant execute on function public.fn_chk_grupo_nota_campo_operando() to anon;
grant execute on function public.fn_chk_grupo_nota_campo_operando() to authenticated;
grant execute on function public.fn_chk_grupo_nota_campo_operando() to service_role;
revoke all on function public.fn_chk_grupo_nota_detalhe() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_grupo_nota_detalhe() to public;
grant execute on function public.fn_chk_grupo_nota_detalhe() to anon;
grant execute on function public.fn_chk_grupo_nota_detalhe() to authenticated;
grant execute on function public.fn_chk_grupo_nota_detalhe() to service_role;
revoke all on function public.fn_chk_grupo_nota_itens() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_grupo_nota_itens() to public;
grant execute on function public.fn_chk_grupo_nota_itens() to anon;
grant execute on function public.fn_chk_grupo_nota_itens() to authenticated;
grant execute on function public.fn_chk_grupo_nota_itens() to service_role;
revoke all on function public.fn_chk_grupo_nota_wrappers() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_grupo_nota_wrappers() to public;
grant execute on function public.fn_chk_grupo_nota_wrappers() to anon;
grant execute on function public.fn_chk_grupo_nota_wrappers() to authenticated;
grant execute on function public.fn_chk_grupo_nota_wrappers() to service_role;
revoke all on function public.fn_chk_grupo_plano_itens() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_grupo_plano_itens() to public;
grant execute on function public.fn_chk_grupo_plano_itens() to anon;
grant execute on function public.fn_chk_grupo_plano_itens() to authenticated;
grant execute on function public.fn_chk_grupo_plano_itens() to service_role;
revoke all on function public.fn_chk_grupo_vigencia() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_grupo_vigencia() to public;
grant execute on function public.fn_chk_grupo_vigencia() to anon;
grant execute on function public.fn_chk_grupo_vigencia() to authenticated;
grant execute on function public.fn_chk_grupo_vigencia() to service_role;
revoke all on function public.fn_chk_grupo_wrapper_operando() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_grupo_wrapper_operando() to public;
grant execute on function public.fn_chk_grupo_wrapper_operando() to anon;
grant execute on function public.fn_chk_grupo_wrapper_operando() to authenticated;
grant execute on function public.fn_chk_grupo_wrapper_operando() to service_role;
revoke all on function public.fn_chk_nivel_indicador() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_nivel_indicador() to public;
grant execute on function public.fn_chk_nivel_indicador() to anon;
grant execute on function public.fn_chk_nivel_indicador() to authenticated;
grant execute on function public.fn_chk_nivel_indicador() to service_role;
revoke all on function public.fn_chk_uso_dfc() from public, anon, authenticated, service_role;
grant execute on function public.fn_chk_uso_dfc() to public;
grant execute on function public.fn_chk_uso_dfc() to anon;
grant execute on function public.fn_chk_uso_dfc() to authenticated;
grant execute on function public.fn_chk_uso_dfc() to service_role;
revoke all on function public.fn_dashboard_detalhe(p_ano integer, p_empresas integer[], p_mes integer, p_id_class_bp_dre bigint) from public, anon, authenticated, service_role;
grant execute on function public.fn_dashboard_detalhe(p_ano integer, p_empresas integer[], p_mes integer, p_id_class_bp_dre bigint) to authenticated;
grant execute on function public.fn_dashboard_detalhe(p_ano integer, p_empresas integer[], p_mes integer, p_id_class_bp_dre bigint) to service_role;
revoke all on function public.fn_dashboard_resumo(p_ano integer, p_empresas integer[]) from public, anon, authenticated, service_role;
grant execute on function public.fn_dashboard_resumo(p_ano integer, p_empresas integer[]) to authenticated;
grant execute on function public.fn_dashboard_resumo(p_ano integer, p_empresas integer[]) to service_role;
revoke all on function public.fn_grupo_class_ne(p_id bigint) from public, anon, authenticated, service_role;
grant execute on function public.fn_grupo_class_ne(p_id bigint) to public;
grant execute on function public.fn_grupo_class_ne(p_id bigint) to anon;
grant execute on function public.fn_grupo_class_ne(p_id bigint) to authenticated;
grant execute on function public.fn_grupo_class_ne(p_id bigint) to service_role;
revoke all on function public.fn_grupo_criar(p_nome text, p_nome_logo text, p_formatos text[]) from public, anon, authenticated, service_role;
grant execute on function public.fn_grupo_criar(p_nome text, p_nome_logo text, p_formatos text[]) to authenticated;
grant execute on function public.fn_grupo_criar(p_nome text, p_nome_logo text, p_formatos text[]) to service_role;
revoke all on function public.fn_grupo_empresa(p_id integer) from public, anon, authenticated, service_role;
grant execute on function public.fn_grupo_empresa(p_id integer) to public;
grant execute on function public.fn_grupo_empresa(p_id integer) to anon;
grant execute on function public.fn_grupo_empresa(p_id integer) to authenticated;
grant execute on function public.fn_grupo_empresa(p_id integer) to service_role;
revoke all on function public.fn_grupo_nota(p_id bigint) from public, anon, authenticated, service_role;
grant execute on function public.fn_grupo_nota(p_id bigint) to public;
grant execute on function public.fn_grupo_nota(p_id bigint) to anon;
grant execute on function public.fn_grupo_nota(p_id bigint) to authenticated;
grant execute on function public.fn_grupo_nota(p_id bigint) to service_role;
revoke all on function public.fn_grupo_nota_wrapper(p_id bigint) from public, anon, authenticated, service_role;
grant execute on function public.fn_grupo_nota_wrapper(p_id bigint) to public;
grant execute on function public.fn_grupo_nota_wrapper(p_id bigint) to anon;
grant execute on function public.fn_grupo_nota_wrapper(p_id bigint) to authenticated;
grant execute on function public.fn_grupo_nota_wrapper(p_id bigint) to service_role;
revoke all on function public.fn_grupo_plano(p_id integer) from public, anon, authenticated, service_role;
grant execute on function public.fn_grupo_plano(p_id integer) to public;
grant execute on function public.fn_grupo_plano(p_id integer) to anon;
grant execute on function public.fn_grupo_plano(p_id integer) to authenticated;
grant execute on function public.fn_grupo_plano(p_id integer) to service_role;
revoke all on function public.fn_grupos_usuario() from public, anon, authenticated, service_role;
grant execute on function public.fn_grupos_usuario() to authenticated;
grant execute on function public.fn_grupos_usuario() to service_role;
revoke all on function public.fn_indicadores_conta(p_ano integer, p_empresas integer[]) from public, anon, authenticated, service_role;
grant execute on function public.fn_indicadores_conta(p_ano integer, p_empresas integer[]) to authenticated;
grant execute on function public.fn_indicadores_conta(p_ano integer, p_empresas integer[]) to service_role;
revoke all on function public.fn_is_interno() from public, anon, authenticated, service_role;
grant execute on function public.fn_is_interno() to authenticated;
grant execute on function public.fn_is_interno() to service_role;
revoke all on function public.fn_is_super() from public, anon, authenticated, service_role;
grant execute on function public.fn_is_super() to authenticated;
grant execute on function public.fn_is_super() to service_role;
revoke all on function public.fn_nota_detalhe_salvar(p_id_nota bigint, p_id_subgrupo bigint, p_id_class_ne bigint, p_id_wrapper bigint, p_id_bp_dre bigint, p_titulo text, p_itens jsonb) from public, anon, authenticated, service_role;
grant execute on function public.fn_nota_detalhe_salvar(p_id_nota bigint, p_id_subgrupo bigint, p_id_class_ne bigint, p_id_wrapper bigint, p_id_bp_dre bigint, p_titulo text, p_itens jsonb) to authenticated;
grant execute on function public.fn_nota_detalhe_salvar(p_id_nota bigint, p_id_subgrupo bigint, p_id_class_ne bigint, p_id_wrapper bigint, p_id_bp_dre bigint, p_titulo text, p_itens jsonb) to service_role;
revoke all on function public.fn_razao_importar(p_empresa_id integer, p_ano integer, p_mes integer, p_fonte text, p_arquivo text, p_usuario text, p_itens jsonb) from public, anon, authenticated, service_role;
grant execute on function public.fn_razao_importar(p_empresa_id integer, p_ano integer, p_mes integer, p_fonte text, p_arquivo text, p_usuario text, p_itens jsonb) to authenticated;
grant execute on function public.fn_razao_importar(p_empresa_id integer, p_ano integer, p_mes integer, p_fonte text, p_arquivo text, p_usuario text, p_itens jsonb) to service_role;
revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;
grant execute on function public.handle_new_user() to public;
grant execute on function public.handle_new_user() to anon;
grant execute on function public.handle_new_user() to authenticated;
grant execute on function public.handle_new_user() to service_role;

-- ── Comentários ──────────────────────────────────────────────────────────
comment on column public.users.tp_perfil is 'super_usuario/usuario = equipe Carrera (lê e grava; só super cadastra internos); cliente = só leitura. Padrão cliente.';
comment on column public.grupo_empresarial.formatos_balancete is 'Formatos do modal de importação de balancete (chaves de FORMATOS em balanceteParsers.ts). Null = formatos padrão.';
comment on column public.class_indicador.nivel is '1 = papel do item de BP/DRE (class_bp_dre); 2 = marcação da conta (plano_contas_itens)';
```

### 0002_ferramentas_de_teste_por_ambiente.sql   [ APLICADO ]
Arquivo: supabase/migrations/0002_ferramentas_de_teste_por_ambiente.sql
Banco: homologação [x]  produção [x]
O que muda: cria a chave do banco que liga as ferramentas de teste (ligada na homologação, desligada na produção).
Reversão: `drop function public.ferramentas_de_teste_ligadas(), public.definir_ferramentas_de_teste(boolean), privado.exigir_ferramentas_de_teste(); drop table privado.ambiente; drop schema privado;`

```sql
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
```

### 0003_ordem_dos_wrappers_na_nota.sql   [ PENDENTE ]
Arquivo: supabase/migrations/0003_ordem_dos_wrappers_na_nota.sql
Banco: homologação [x]  produção [ ]
O que muda: acrescenta a coluna `ordem` aos wrappers da nota, para escolher a ordem das linhas do quadro.
Reversão: `alter table public.nota_explicativa_bp_dre_wrappers drop column ordem;`

```sql
-- 0003 — Ordem dos wrappers nas linhas do quadro da nota explicativa.
--
-- O usuário passa a escolher a ordem das linhas do quadro (class_ne direta ou wrapper).
-- As class_ne da nota já têm `ordem` (nota_explicativa_bp_dre_itens.ordem); os wrappers
-- ganham a mesma coluna. As duas colunas formam uma ordem só: 1, 2, 3… entre class_ne e
-- wrappers da mesma nota. Sem ordem gravada (null), o quadro sai na ordem de antes.
-- Nenhuma política nova: as de nota_explicativa_bp_dre_wrappers já cobrem a coluna.
--
-- Este arquivo não é executado por nenhum agente, build ou automação. Quem aplica é o Mario:
-- `npm run migrar:homologacao` e, depois de testada, `npm run migrar:producao`.

alter table public.nota_explicativa_bp_dre_wrappers
  add column if not exists ordem integer;
```
