# Diretrizes do projeto

## Visão do Projeto

- App web de gestão contábil (React + Vite + TypeScript + Supabase), uso interno da empresa, hospedado na Netlify.
- Migrado do AppGestaoPlanoContas (Electron) para web pura. **Hoje é 100% web — nada mais é feito para Electron.** Não usar, sugerir ou referenciar APIs Electron (`window.electronAPI`, `ipcRenderer`, `dialog`, filesystem nativo, etc.). Toda I/O de arquivo usa a File API do browser — ver `src/lib/fileUtils.ts`.
- Estado atual: Fases 0–11 concluídas (classificação de contas, importação de balancetes, DFs). Fase 12 (DFs PDF/DOCX) implementada com arquitetura diferente da planejada — ver `docs/PATTERNS.md` para o estado real.
- Dois bancos Supabase: **produção** `wjccwtpionrorgkozsbr` e **homologação** `mppyduiclweffhmfvmzz` (ver "Ambientes").

## Arquivos de Contexto

Leia estes arquivos antes de trabalhar em qualquer feature:

- `docs/PRD.md` — requisitos e escopo do produto
- `docs/PLAN.md` — decisões de design + checklist de fases
- `database.md` (raiz, no git) — fila de migrations (`supabase/migrations/`), a partir da `0001_inicial`
- `docs/DATABASE.md` — histórico dos scripts §1-A a §1-Q (até 31/12/2026) e as convenções de banco (nomes, `bigserial`, FKs, RLS, grants)
- `docs/PATTERNS.md` — padrões de código e arquitetura real do projeto

**Sempre leia `docs/PATTERNS.md` antes de implementar qualquer coisa.**

## Manutenção dos Arquivos de Contexto

Sempre que um novo padrão for estabelecido, uma decisão técnica for tomada, ou o estado do projeto mudar, atualizar proativamente os arquivos de contexto relevantes (`docs/PATTERNS.md`, `docs/PLAN.md`, `docs/DATABASE.md`). Não esperar o usuário pedir — esses arquivos são a memória viva do projeto.

## Dependências

Antes de qualquer implementação, verificar se todas as dependências necessárias estão instaladas (`npm ls <pacote>` ou inspecionar `package.json`). Se alguma estiver faltando, informar ao usuário e executar a instalação via `npm install` após confirmação.

## Segurança

- Comandos git/github que alteram o repositório (commit, push, pull, merge, rebase, reset, etc.) só quando o usuário pedir explicitamente, a cada vez. Antes do commit, mostrar o que vai entrar e avisar de arquivos suspeitos (temporários, segredos, exclusões inesperadas). Nunca usar `--force`, `--no-verify` nem reescrever histórico já enviado sem pedido explícito.
- Ao lidar com input do usuário (uploads de planilhas, formulários, query params, filtros), considerar validação e o que acontece com dados malformados ou maliciosos.
- Ao criar ou alterar queries Supabase, verificar se a tabela tem RLS habilitado e se a política cobre o novo caso de acesso — essa é a principal linha de defesa dos dados.
- Toda alteração de banco (novas tabelas, colunas, policies, grants) é uma migration (ver "Banco de dados") e segue as convenções de `docs/DATABASE.md` (nomes, `bigserial`, FKs, RLS, GRANT obrigatório).
- Ao adicionar uma dependência nova, rodar `npm audit` e avisar se aparecer algo de severidade alta/crítica antes de seguir.
- Antes de finalizar uma feature que toca em autenticação, dados sensíveis ou upload de arquivos, rodar a skill `security-review` no diff.
- Não usar `dangerouslySetInnerHTML`, `eval` ou interpolação de HTML não sanitizado.

## Quem usa este repositório

Uma pessoa só: o Mario (GitHub `mario-angelino`), que **não é especialista em git nem em
GitHub**. Fale em português simples, peça uma coisa por vez, diga onde clicar e faça você mesmo
toda a parte de git quando ele pedir ("sobe as minhas mudanças"). Ele é o único que aplica
migrations e o único que grava no banco por linha de comando.

Comandos que pedem confirmação no teclado (`migrar:producao`, `copiar:producao-para-homologacao`)
não funcionam com o `!` do Claude Code: peça para ele rodar num **PowerShell aberto na pasta do
projeto**.

## Ambientes

Dois projetos Supabase. **Mudanças de estrutura vão homologação → produção.** Dados só vão
produção → homologação, e só pelo `copiar:producao-para-homologacao` (decisão do Mario em
31/12/2026); nunca no sentido contrário.

| Comando | O que faz | Quem roda |
|---|---|---|
| `npm run dev` | App local no banco de **homologação** (testes). Selo **H** verde. | qualquer um |
| `npm run prod` | App local no banco de **produção** (dados reais). Selo **P** amarelo. | qualquer um, só para olhar |
| `npm run migrar:homologacao` | Aplica as migrations na homologação e liga as ferramentas de teste. | **só o Mario** |
| `npm run migrar:producao` | Confere o vínculo da CLI, faz backup, mostra o `--dry-run`, pede que se digite `producao` e aplica. | **só o Mario** (PowerShell) |
| `npm run copiar:producao-para-homologacao` | Apaga os dados da homologação e copia todos os da produção (lê a produção pela API). | **só o Mario** (PowerShell) |
| `npm run backup:homologacao` / `backup:producao` | Exporta as tabelas em JSON para `.backups/` (fora do git). | qualquer um |
| `npm run check:database` | Confere que cada migration tem o bloco idêntico em `database.md`. | qualquer um, e a CI |
| `npm run types:gen` | Gera `src/lib/database.types.ts` da produção (só grava se a geração der certo). | o Claude |

- As chaves ficam **só** em `.env.homologacao.local` e `.env.producao.local` (fora do git). O
  `.env` e o `.env.local` não são usados por nada. O site da Netlify usa as variáveis do painel
  da Netlify (produção).
- Chaves **antigas** (Settings → API Keys → *Legacy API Keys*, `eyJ…`): `anon` em
  `VITE_SUPABASE_ANON_KEY` e `service_role` em `SUPABASE_SERVICE_ROLE_KEY`. A service_role
  **nunca** com prefixo `VITE_` (iria para o navegador); só os scripts a usam.
- Nunca mostre o valor de uma chave no chat. Para conferir, diga só se o campo está preenchido.
- Script novo que mexe em banco = par `x:homologacao` / `x:producao`, lendo
  `.env.<ambiente>.local` por `scripts/_ambiente.mjs`, com a produção pedindo que se digite
  `producao`.
- Ferramenta de teste só funciona com `privado.ambiente.ferramentas_de_teste` ligada (migration
  `0002`): ligada na homologação, desligada na produção. Função nova "só para testes" começa com
  `perform privado.exigir_ferramentas_de_teste();`.

## Fluxo de git — sempre este (quando o Mario pedir para subir)

1. Nunca commite nem faça push na `main`: o hook `pre-push` bloqueia.
2. `git checkout -b <feat|fix|docs|chore>/<descricao-curta>`; commit em português. Antes do
   commit, mostre o que vai entrar e avise de arquivo suspeito.
3. `git push -u origin <branch>` e `gh pr create --base main`, descrição em português.
4. `gh pr checks --watch`; se a CI falhar, corrija na mesma branch.
5. **Se o PR trouxer migration nova: pare antes do merge** e avise. O Mario roda
   `npm run migrar:homologacao`, testa com `npm run dev` e diz "pode publicar".
6. CI verde (e "pode publicar", se houver migration): `gh pr merge --merge --delete-branch`,
   `git checkout main`, `git pull`. Se houver migration, o Mario roda `npm run migrar:producao`
   **logo em seguida** (o site novo pode falhar contra o banco antigo). A Netlify publica a
   `main` sozinha; lembre que ela tem limite de deploys (junte mudanças num PR quando der).
7. Nunca `--no-verify`, `--force` nem `--admin`.

## Banco de dados

**Pode (e deve):**
- Criar a migration: `supabase/migrations/NNNN_nome.sql` + o mesmo SQL em `database.md`, num
  bloco `[ PENDENTE ]` com `Banco: homologação [ ]  produção [ ]`. Rodar `npm run check:database`.
- Consultar os bancos **só em modo leitura** (CLI `db query --read-only`, MCP `read_only=true`).
- Rodar `npm run types:gen` depois que o Mario aplicar a migration na produção.
- Marcar um bloco como aplicado **só com autorização expressa do Mario para aquele bloco**,
  depois de conferir no banco (só leitura) que a migration consta lá.

**Não pode, em nenhum ambiente, nem na homologação:**
- Executar SQL que altere o banco (DDL, insert/update/delete, seed, correção de dados).
- Rodar `migrar:*`, `copiar:*`, `npx supabase db push`, `migration repair`, `db reset`,
  `functions deploy` nem outro comando que grave no banco ou no projeto Supabase.

**Convenções da migration:**
- `NNNN` = maior número existente + 1. Nunca preencha buraco.
- Cabeçalho explicando o que muda e a frase: "Este arquivo não é executado por nenhum agente,
  build ou automação. Quem aplica é o Mario: `npm run migrar:homologacao` e, depois de testada,
  `npm run migrar:producao`."
- Toda função nova: `revoke execute ... from public, anon, authenticated` e `grant execute`
  explícito só para quem precisa.
- Tabela nova: RLS habilitada na mesma migration e incluída em `TABELAS` de
  `scripts/backup-banco.mjs`.

## Antes de subir

`npm run build` (tipos + build) e `npm run check:database`. A CI roda os mesmos.
