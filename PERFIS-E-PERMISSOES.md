# Guia para o Claude Code: implantar a estrutura de perfis do Carrera One

> **Para quem é este arquivo:** o Claude Code aberto em **outro projeto** do Mario, muito parecido com o Carrera One
> (`C:\AppsClaude\carrera-one`). O Mario vai copiá-lo para a raiz do outro projeto e pedir: "leia o
> PERFIS-E-PERMISSOES.md e implante os perfis".
>
> **Objetivo:** o outro projeto passa a controlar o acesso **exatamente como o Carrera One**: seis perfis fixos
> (`super_usuario`, `diretor`, `adm`, `user`, `usuario_externo`, `ai_user`), uma matriz de capacidades, um ponto
> único de decisão (`can()`) no servidor **e** no banco, RLS em todas as tabelas, níveis de administração de contas
> e trilha de auditoria. **Isso vale qualquer que seja o jeito como o projeto controla acesso hoje**: o modelo antigo
> é substituído, não convive com o novo.
>
> **Pré-requisito:** o `AMBIENTE-HOMOLOGACAO-PRODUCAO.md` já foi seguido. Homologação de pé, `migrar:*` funcionando,
> e a regra de que **o Claude só escreve migrations e o Mario aplica** (lá, §2) já está no `CLAUDE.md`.
>
> Fale em português simples com o Mario, uma pergunta por vez. Ele não é programador.
>
> **Não depende do Spec Kit.** O Carrera One usa o Spec Kit (pastas `specs/` e `.specify/`), e por isso alguns
> arquivos de referência vêm de lá. O outro projeto não precisa instalá-lo: os contratos viram arquivos comuns em
> `docs/acesso/`, e as regras da Constituição que importam aqui vão para o `CLAUDE.md` (§10).

---

## 0. Os arquivos de origem

Leia estes arquivos antes de escrever qualquer coisa. Eles estão na pasta **`_referencia-carrera/`**, na raiz do
projeto, com os mesmos caminhos do Carrera One (ex.: `_referencia-carrera/lib/autorizacao/can.ts`). Ela veio no mesmo
pacote deste guia. Se não estiver lá, pare e peça ao Mario. Este guia explica o que cada arquivo faz e o que
adaptar. Os arquivos são só referência: copie e adapte, nunca importe de dentro da pasta.

A pasta também traz as ações do servidor das telas de administração (`actions/`) e `actions/autenticacao.ts` (login).

| Arquivo | O que tem |
|---|---|
| `.specify/memory/constitution.md` (Princípios II, IV, V, VII, VIII, X) | As regras de acesso em forma de princípio |
| `specs/001-acesso-rbac-auditoria/contracts/capacidades.md` | A matriz em tabela, legível por gente |
| `specs/001-acesso-rbac-auditoria/contracts/rls.md` | Como cada tabela recebe RLS |
| `specs/001-acesso-rbac-auditoria/contracts/eventos-auditoria.md` | Vocabulário fechado de eventos |
| `specs/001-acesso-rbac-auditoria/contracts/server-actions.md` | Contrato das ações do servidor |
| `lib/autorizacao/capacidades.ts` | A matriz no servidor |
| `lib/autorizacao/can.ts` | O `can()` do servidor (puro, sem banco) |
| `lib/autorizacao/niveis.ts` | Níveis de administração de contas |
| `lib/autorizacao/guardas.ts` + `lib/auth/envelope.ts` | O envelope de toda Server Action |
| `lib/auth/contexto-sessao.ts` | Lê perfil e escopo do banco a cada requisição |
| `lib/auth/tentativas.ts`, `inatividade.ts`, `convite.ts` | Bloqueio por tentativas, sessão expirada, convite |
| `supabase/migrations/0001_acesso_rbac_auditoria.sql` | Enumerados, tabelas, `perfil_atual()`, `can()`, RLS, auditoria |
| `supabase/migrations/0002`, `0005`, `0008` a `0014` | Privilégios de funções, níveis, contas/atribuições/externos/agentes só por função |
| `tests/unit/paridade-can.test.ts` | Garante que contrato, matriz TS e `can()` SQL concordam |
| `tests/rls/` (`_identidades.ts` e cinco testes de exemplo) | Testes de RLS por perfil, contra a homologação |
| `app/(autenticado)/admin/contas`, `admin/auditoria`, `admin/zona-perigosa`, `config/parametros` | As telas de administração |

As migrations do Carrera One estão **aplicadas** e não se editam lá. No outro projeto, você escreve migrations
**novas**, com a numeração dele, que juntam o estado **final** dessas regras (não repita o histórico de correções).

---

## 1. Os seis perfis

| Perfil | Quem é | Nível de administração |
|---|---|---|
| `super_usuario` | O dono do sistema (o Mario). Faz tudo, inclusive parâmetros e limpeza de testes. O sistema **sempre** precisa de pelo menos um ativo. | 4 |
| `diretor` | Gestão sênior. Quase tudo, menos parâmetros do sistema e limpeza de testes. Convida usuário externo. | 3 |
| `adm` | Gestão operacional. Cadastros, carteira inteira, contratos, atribuições. Não convida externo, não vê auditoria, não mexe em catálogos globais. | 2 |
| `user` | Equipe técnica. Vê e trabalha **só nos clientes atribuídos** a ele. | 1 |
| `usuario_externo` | Pessoa de fora (o cliente final). Vê **só** o que foi liberado, das empresas a que está vinculado, uma a uma. | sem nível |
| `ai_user` | Identidade técnica de um agente de IA. `can()` nega **tudo**; o que ele lê vem de policies próprias, explícitas. | sem nível |

**Regras que não mudam, em nenhum projeto:**

1. **Falso por padrão.** Só é permitido o que a matriz concede, nome a nome. Capacidade desconhecida = falso (e é
   registrada como erro de programação).
2. **Sem herança.** `diretor` não "herda" do `adm`, nem o `super_usuario` de ninguém: cada célula da matriz é lida
   literalmente.
3. **Cada célula é sim ou não.** Não existe "sim, mas só leitura". Se precisar de leitura sem escrita, são duas
   capacidades com nomes diferentes.
4. **Conta não ativa não pode nada.** Situação da conta: `pendente` (convidada, ainda não entrou), `ativa`,
   `inativa`. Só `ativa` decide alguma coisa.
5. **Conta nunca é excluída**, é desativada. Nada de negócio some (exceção única: dados de teste, §9).
6. **Perfil e escopo são lidos do banco a cada requisição**, nunca do token/JWT. Mudou o perfil ou a atribuição,
   vale na próxima ação, sem novo login.
7. **A interface não autoriza.** Esconder botão ou menu é conforto; quem decide é o `can()` no servidor e, de novo,
   a RLS no banco.

---

## 2. Escopo: o que cada um enxerga

Cada capacidade tem um **escopo**:

| Escopo | Significa |
|---|---|
| `global` | Vale ou não vale, sem alvo. |
| `por_cliente` | Vale dentro do escopo da conta: **toda a carteira** para quem tem `ver_todos_clientes` (super, diretor, adm); **só os clientes atribuídos** para o `user`. |
| `empresas_vinculadas` | Vale só para cada empresa vinculada explicitamente à conta externa, **e só enquanto a empresa estiver ativa**. |

- **`user`**: vê exatamente os clientes atribuídos, em telas, buscas, filtros, exportações e links diretos. Mostrar
  cliente não atribuído é falha de sigilo; esconder cliente atribuído é falha de igual gravidade.
- **`usuario_externo`**: vínculo N:N, nominal, auditado, empresa a empresa. **Grupo econômico, nome parecido ou
  qualquer "herança" não dão acesso.** Conta externa sem vínculo é válida e enxerga nada.
- **Alvo fora do escopo responde como inexistente**: a mensagem de recusa é a mesma de "não encontrado", para não
  revelar que o registro existe.

> **Adaptação:** no Carrera One o "cliente" é a tabela `clients` (empresas atendidas pelo escritório). No outro
> projeto, descubra **qual é a entidade equivalente** (cliente, condomínio, empresa, unidade…) e pergunte ao Mario
> se é por ela que o `user` e o `usuario_externo` são recortados. Use o nome que o projeto já usa; a lógica é a mesma.

---

## 3. A matriz de capacidades

A matriz atual do Carrera One (fonte: `lib/autorizacao/capacidades.ts`):

| Capacidade | super | diretor | adm | user | externo | ai | Escopo | Tipo |
|---|---|---|---|---|---|---|---|---|
| `gerir_contas` | sim | sim | sim | não | não | não | global | **base** |
| `convidar_usuario_externo` | sim | sim | não | não | não | não | global | **base** |
| `atribuir_clientes` | sim | sim | sim | não | não | não | global | **base** |
| `gerir_clientes` | sim | sim | sim | não | não | não | global | **base** |
| `ver_todos_clientes` | sim | sim | sim | não | não | não | global | **base** |
| `ver_clientes_atribuidos` | sim | sim | sim | sim | não | não | por_cliente | **base** |
| `ver_auditoria` | sim | sim | não | não | não | não | global | **base** |
| `gerir_parametros` | sim | não | não | não | não | não | global | **base** |
| `limpar_dados_de_teste` | sim | não | não | não | não | não | global | **base** |
| `access_cadastros` | sim | sim | sim | não | não | não | por_cliente | do negócio |
| `view_contracts` | sim | sim | sim | não | não | não | por_cliente | do negócio |
| `manage_service_types` | sim | sim | não | não | não | não | global | do negócio |
| `configurar_demonstracoes` | sim | sim | não | não | não | não | global | do negócio |
| `gerir_planos_de_contas` | sim | sim | sim | não | não | não | global | do negócio |
| `reabrir_item` | sim | sim | sim | não | não | não | por_cliente | do negócio |
| `remover_balancete` | sim | sim | sim | não | não | não | por_cliente | do negócio |
| `ver_demonstracoes_emitidas_vinculadas` | não | não | não | não | sim | não | empresas_vinculadas | do negócio |

- As **base** vão para o outro projeto **como estão** (ajustando só o nome da entidade "cliente", se for o caso).
- As **do negócio** são do Carrera One. No outro projeto, faça com o Mario a lista de capacidades **dele**: liste as
  telas e ações que existem hoje, proponha um nome de capacidade para cada grupo de ações e uma linha da matriz, e
  peça que ele confirme célula por célula. Mostre a tabela inteira antes de escrever código.
- O `usuario_externo` começa com **uma** capacidade, a menor possível (no Carrera One, ver documentos já emitidos das
  empresas vinculadas). Cada coisa a mais exige decisão explícita do Mario.
- `ai_user`: não em tudo, sempre.

**A mesma matriz em três lugares, que precisam concordar:**

1. o **contrato** em Markdown (ex.: `docs/acesso/capacidades.md`; não precisa do Spec Kit, é só um arquivo), que é o que
   uma pessoa lê;
2. a **matriz do servidor** (`lib/autorizacao/capacidades.ts`);
3. a **função `can()` do banco** (migration).

O **teste de paridade** (copie `tests/unit/paridade-can.test.ts` e adapte os caminhos) lê os três e quebra a CI em
qualquer divergência. Capacidade nova = contrato → matriz TS → **migration nova** que recria o `can()` SQL.

---

## 4. Níveis de administração de contas

`gerir_contas` é de `super_usuario`, `diretor` e `adm`, mas **ninguém age acima do próprio nível**
(`super_usuario` 4 > `diretor` 3 > `adm` 2 > `user` 1):

- não concede perfil acima do seu (no convite e na troca de perfil);
- não altera, desativa nem reativa conta de nível acima do seu;
- `super_usuario` alcança qualquer perfil; `usuario_externo` e `ai_user` ficam fora do alcance dos demais.

É regra da **ação de administração**, não herança. No servidor: `lib/autorizacao/niveis.ts`. No banco:
`nivel_de_administracao()` e `alcanca_perfil()`, usadas dentro das funções de conta.

**Último `super_usuario`:** um gatilho no banco recusa desativar ou rebaixar o último `super_usuario` ativo, venha a
ordem de onde vier.

---

## 5. O que vai para o banco (migrations que você escreve)

Escreva em **poucas migrations, por assunto** (ex.: `NNNN_perfis_e_capacidades.sql`, `NNNN_contas_por_funcao.sql`,
`NNNN_auditoria.sql`), cada uma com bloco em `database.md`. **Quem aplica é o Mario**, primeiro na homologação.

### 5.1 Estrutura

- `create type user_role as enum ('super_usuario','diretor','adm','user','usuario_externo','ai_user')`
- `create type situacao_conta as enum ('pendente','ativa','inativa')`
- `usuarios`: `id` = `auth.users.id` (`on delete restrict`), `nome`, `email` (único em minúsculas), `perfil`,
  `situacao` (padrão `pendente`), `criado_em`, `ultimo_acesso_em`.
- `client_assignments` (atribuição interna conta `user` ↔ cliente), par único.
- `usuario_externo_empresas` (vínculo externo N:N), par único, com **gatilho** que só aceita conta de perfil
  `usuario_externo`.
- `ai_agents` (identidade do agente, ligada a uma conta `ai_user`), com gatilho equivalente.
- `parametros_acesso` (inatividade, falhas até bloquear, janela, duração do bloqueio, com mínimo e máximo).
- `tentativas_login` (apoio do bloqueio; a contagem acontece antes de saber se a conta existe, para a mensagem ser a
  mesma com e sem conta).
- `audit_log`: **só inclusão** (gatilhos recusam `update` e `delete`, e os privilégios são revogados), vocabulário
  fechado de eventos (`tipo_evento_auditoria` enum), sem senha nem token, retido sem expurgo.

### 5.2 Funções centrais (todas `security definer`, `set search_path` fixo)

- `perfil_atual()`: perfil da conta de `auth.uid()` **se ativa**; senão nulo (e nulo nega tudo).
- `can(p_capacidade text, p_alvo uuid default null)`: a matriz em SQL, com as mesmas regras de escopo do servidor;
  `ai_user` → falso; desconhecida → falso.
- `tem_escopo_no_cliente(p_client_id)`: usada pelas policies de leitura de toda tabela que tem coluna de cliente.
- `registrar_evento_auditoria(...)`: chamada **dentro** das funções de negócio, na mesma transação.
- `nivel_de_administracao()`, `alcanca_perfil()`, `proteger_ultimo_super_usuario()` (gatilho).

### 5.3 Escrita só por função

Contas, atribuições, vínculos externos, agentes e parâmetros **não têm policy de escrita direta**. Toda escrita passa
por uma função `security definer` que: confere `can()` (e o nível, quando é conta), grava, e registra o evento de
auditoria **na mesma transação**. No Carrera One: `convidar_conta`, `alterar_perfil`, `definir_situacao_conta`,
`atribuir_cliente`, `remover_atribuicao`, `convidar_usuario_externo`, `vincular_empresa`, `desvincular_empresa`,
`registrar_agente`, `definir_situacao_agente` e `alterar_parametro` (migrations `0008` a `0014`). Leia essas antes de escrever as suas.

### 5.4 RLS

- **Toda** tabela de negócio com RLS habilitada, na mesma migration que a cria. Sem policy, ninguém lê nem escreve.
- Leitura e escrita em **policies separadas**; leitura por escopo chama `tem_escopo_no_cliente()` ou `can()`.
- Não usar `FORCE ROW LEVEL SECURITY` (quebra as funções `security definer` que leem as tabelas de escopo; o motivo
  está comentado na `0001` do Carrera One).
- **Privilégios de função:** toda função nova `revoke execute ... from public, anon, authenticated` e `grant
  execute` explícito só para quem chama (normalmente `authenticated`; as de manutenção, `service_role`).
- Rode os advisors de segurança do Supabase pelo MCP (somente leitura) depois que o Mario aplicar.

---

## 6. O que vai para o servidor (Next.js)

- **`lib/autorizacao/capacidades.ts`**: `PAPEIS`, `CAPACIDADES`, `MATRIZ_DE_CAPACIDADES` (escopo + seis booleanos +
  origem por linha). O tipo exige os seis papéis em toda linha.
- **`lib/autorizacao/can.ts`**: `can(contexto, capacidade, alvo?)` **puro**, sem banco; `exigir()` lança
  `ErroDeAutorizacao`, cuja mensagem não revela se o alvo existe.
- **`lib/auth/contexto-sessao.ts`**: monta o contexto (conta, perfil, situação, clientes atribuídos, empresas
  vinculadas) **lendo o banco a cada requisição**.
- **Envelope de Server Action** (`guardas.ts` + `envelope.ts`), nesta ordem: 1) contexto, senão "não autenticado";
  2) inatividade; 3) `exigir(capacidade, alvo)`; 4) validação da entrada (zod), só depois da autorização;
  5) operação **com a sessão da pessoa, sob RLS**, nunca com a `service_role`. **Toda** ação que exerce capacidade é
  definida por esse envelope.
- **`service_role` só** no login (antes de haver sessão: bloqueio por tentativas e auditoria de login/falha/logout)
  e para criar a identidade de um convidado no Auth. Nenhum outro caminho.
- **Login:** mensagem **única** para senha errada, e-mail sem conta, conta inativa e conta bloqueada. Bloqueio por
  tentativas e sessão expirada por inatividade, com os valores de `parametros_acesso`.
- **Sem autocadastro.** Toda conta nasce por convite de quem tem `gerir_contas` (interna) ou
  `convidar_usuario_externo` (externa).
- Nenhuma rota de negócio pública ou indexável.

---

## 7. Telas de administração

Copie a estrutura e o comportamento de:

- **Contas da equipe** (`admin/contas`): convidar, trocar perfil, ativar/desativar, respeitando o nível de quem age
  (o seletor de perfil só oferece o que ele alcança); atribuir clientes a contas `user`; convidar externo e vincular
  empresas (só super e diretor).
- **Auditoria** (`admin/auditoria`): consulta só leitura, paginada por cursor (super e diretor).
- **Parâmetros** (`config/parametros`): inatividade e bloqueio (só super).
- **Zona Perigosa** (`admin/zona-perigosa`): limpeza de dados de teste (só super e só com as ferramentas de teste
  ligadas no banco, isto é, só na homologação).
- **Menu:** cada item aparece conforme o `can()`, mas a página e a ação conferem de novo no servidor.

Siga os padrões visuais do outro projeto. Se ele não tiver, pergunte ao Mario se quer os do Carrera One.

---

## 8. Como migrar do modelo atual (qualquer que seja)

O projeto pode hoje ter: nenhum controle, um campo `role`/`is_admin` em alguma tabela, papéis em `user_metadata` ou
no JWT, listas de e-mails no código, verificações só na tela, policies abertas… **Tudo isso sai.** Passo a passo:

1. **Inventário (só ler):** onde o projeto decide acesso hoje (código, middleware, policies, metadados do Auth,
   telas); quais contas existem (consulte pelo MCP, somente leitura; **não** mostre e-mails no chat sem necessidade);
   quais tabelas têm RLS e quais não têm. Conte ao Mario em poucas linhas.
2. **Decisões com o Mario (uma por vez):**
   - qual é a entidade "cliente" do projeto (§2);
   - a matriz de capacidades do negócio (§3), célula por célula;
   - **o perfil de cada conta existente** (mostre uma tabela nome → perfil sugerido e peça confirmação). A conta do
     Mario é `super_usuario`;
   - quais clientes cada `user` atende e a quais empresas cada externo se vincula, se já houver externos.
3. **Migrations de estrutura** (§5), aplicadas pelo Mario na homologação.
4. **Migration de carga das contas existentes:** insere em `usuarios` as contas do Auth com o perfil decidido e
   `situacao = 'ativa'`, e as atribuições/vínculos decididos. Ela roda na produção também (pelo `migrar:producao`):
   escreva-a para **identificar as contas pelo e-mail** e não falhar se uma conta não existir naquele banco (na
   homologação, as contas são outras). Registre a carga como evento de auditoria. Confirme com o Mario que a
   migration contém e-mails reais antes de commitar (o repositório é privado, mas ele decide).
5. **Servidor e telas** (§6, §7) trocando **todas** as verificações antigas pelo `can()`. Procure e remova cada uma
   do inventário do passo 1; nenhuma pode sobrar como caminho paralelo.
6. **Migration de limpeza:** remove o modelo antigo do banco (coluna `role`, policies abertas, funções antigas).
   Ela só entra **depois** que o código novo estiver no ar, para o site não quebrar no meio.
7. **Ordem segura na produção:** estrutura + carga → código novo publicado → limpeza do antigo. Em cada passo, o
   Mario aplica na homologação, testa com `npm run dev` entrando com contas de cada perfil, diz "pode publicar", e
   aplica na produção logo depois do merge.
8. **Nunca deixe o Mario trancado para fora:** antes de publicar o código novo na produção, confirme pelo MCP que a
   conta dele está em `usuarios` com `super_usuario` e `ativa`.

---

## 9. Testes

- **Unitários:** `can()` do servidor para cada célula da matriz; níveis de administração; o teste de **paridade**.
- **RLS (contra a homologação):** uma identidade de teste por perfil (`_identidades.ts` do Carrera One), provando o
  que cada perfil lê e escreve, o escopo do `user` (atribuído sim, não atribuído não), o externo (vinculado e ativo
  sim; inativo, não vinculado ou do mesmo grupo não), `ai_user` negado em tudo, trilha só inclusão, último
  super-usuário protegido.
- **E2E:** login, bloqueio por tentativas, sessão expirada e o que cada perfil vê no menu e nas telas.
- **Dados de teste reconhecíveis:** contas `@teste.invalid` (terminam inativas), registros `[TESTE]`. A limpeza é uma
  função "só para testes" (começa com `privado.exigir_ferramentas_de_teste()`), exige `limpar_dados_de_teste` e só
  alcança dados de teste. A CI pode chamá-la ao fim de cada rodada com uma conta `super_usuario` de teste.

---

## 10. Registrar no `CLAUDE.md` do outro projeto

Acrescente uma seção **Perfis e acesso** com:

- os seis perfis, "falso por padrão", "sem herança", "cada célula sim/não";
- "toda decisão de acesso passa pelo `can()` no servidor e é repetida em RLS no banco; a tela não autoriza";
- "capacidade nova = contrato → `capacidades.ts` → migration nova do `can()`; o teste de paridade confere";
- "toda tabela nova nasce com RLS; toda função nova com `grant execute` explícito; escrita sensível só por função,
  com auditoria na mesma transação";
- "a `service_role` só no login e no convite";
- "o `usuario_externo` é a menor superfície possível; ampliar exige decisão do Mario".

---

## 11. Pronto quando

- [ ] O Mario confirmou a entidade "cliente", a matriz e o perfil de cada conta existente.
- [ ] Contrato, `capacidades.ts` e `can()` SQL concordam (paridade verde na CI).
- [ ] Toda tabela de negócio tem RLS; os advisors de segurança não apontam tabela sem RLS nem função exposta.
- [ ] Nenhuma verificação de acesso antiga sobrou no código nem no banco.
- [ ] Testes de RLS por perfil e E2E de login passam na homologação.
- [ ] Na homologação, o Mario entrou com uma conta de cada perfil e viu o que esperava.
- [ ] Na produção, a conta do Mario é `super_usuario` ativa e as demais contas têm o perfil combinado.
- [ ] Auditoria registrando convite, troca de perfil, ativação/desativação, atribuição, vínculo e login.
- [ ] `CLAUDE.md` com a seção da §10.

Ao terminar, diga ao Mario em poucas linhas o que mudou para cada pessoa que usa o sistema e o que ele precisa fazer
(aplicar as migrations na ordem da §8, conferir as contas).
