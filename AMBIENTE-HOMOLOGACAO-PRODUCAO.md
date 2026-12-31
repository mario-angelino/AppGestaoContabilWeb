# Guia para o Claude Code: homologação + produção com Supabase (modelo Carrera One)

> **Para quem é este arquivo:** o Claude Code aberto em **outro projeto** do mesmo dono, o Mario. Ele vai copiar
> este arquivo para a raiz do outro projeto e pedir: "leia o AMBIENTE-HOMOLOGACAO-PRODUCAO.md e prepare o ambiente".
>
> **Objetivo:** deixar o outro projeto trabalhando **exatamente como o Carrera One** (`C:\AppsClaude\carrera-one`):
> dois bancos Supabase (homologação e produção), um comando para subir o app em cada um, migrations aplicadas sempre
> pelo mesmo comando (com trava, backup e confirmação na produção), testes só na homologação e o Claude mexendo no
> banco **somente por arquivos de migration**, que quem aplica é o Mario.
>
> **Ponto de partida do outro projeto:** hoje ele só tem **produção**. A homologação será criada do zero.
>
> **Revisado em 2026-12-31** contra o que roda no Carrera One. A versão anterior deste arquivo tinha sido escrita a
> partir de outro projeto (FinCondo) e estava desatualizada em chaves, scripts, testes e regras do agente.

O Mario não é programador nem especialista em git. Fale em português simples, peça **uma coisa por vez**, diga
**onde clicar** e faça você mesmo toda a parte de git. Ele roda os comandos que gravam no banco; você não.

---

## 0. Os arquivos de origem

Os arquivos abaixo **já existem e funcionam** no Carrera One. Não reescreva de memória: **copie** e adapte só o que
este guia mandar adaptar.

**Onde estão:** o Mario traz este guia junto com a pasta **`_referencia-carrera/`**, que deve ficar na raiz do outro
projeto, ao lado deste arquivo. Ela tem os arquivos com os mesmos caminhos do Carrera One (ex.:
`_referencia-carrera/scripts/subir.mjs`). Sempre que este guia citar um arquivo do Carrera One, leia-o dentro dessa
pasta. A convenção do `database.md` está em `_referencia-carrera/database-convencao.md`. O `CLAUDE.md`, o
`package.json` e o `.mcp.json` de lá são só modelo: o *ref* e os nomes são do Carrera One.

**A pasta é só referência:** copie dela para os lugares certos do projeto, nunca importe nada de dentro dela, e não a
coloque no git (acrescente `_referencia-carrera/` ao `.gitignore`). Apague-a quando os dois guias estiverem
concluídos, avisando o Mario.

| Arquivo no Carrera One | Para que serve |
|---|---|
| `scripts/_ambiente.mjs` | Lê e confere `.env.<ambiente>.local` (usado por todos os outros) |
| `scripts/subir.mjs` | `npm run dev` / `npm run prod` |
| `scripts/migrar.mjs` | `npm run migrar:homologacao` / `npm run migrar:producao` |
| `scripts/backup-banco.mjs` | `npm run backup:*` (tabelas + arquivos do Storage) |
| `scripts/verificar-database-md.mjs` | `npm run check:database` (migrations ↔ `database.md`) |
| `scripts/limpar-dados-de-teste.mjs` | Limpeza dos dados de teste ao fim da CI (opcional, §8) |
| `tests/_ambiente-de-teste.ts` | Trava: testes nunca rodam na produção |
| `lib/ambiente-local.ts` + `app/_componentes/selo-do-ambiente.tsx` | Selo **H**/**P** na tela (§9) |
| `.githooks/` (`pre-push`, `post-merge`, `post-checkout`, `sincronizar.sh`) | Bloqueio da `main` e avisos (§10) |
| `.github/workflows/ci.yml` | CI contra a homologação (§10) |
| `supabase/migrations/0021_ferramentas_de_teste_por_ambiente.sql` | Ferramentas de teste travadas pelo banco (§8) |
| `.env.example` | Modelo das variáveis |
| `database.md` (seções "Como funciona" até "Como aplicar") | Convenção do registro de migrations (§6) |

Se a pasta `_referencia-carrera/` não estiver na raiz, **pare e peça ao Mario** que a coloque lá (ela vem no mesmo
pacote deste guia). Não tente recriar os scripts sem ela.

---

## 1. Como o ambiente funciona

| Comando | O que faz | Quem roda |
|---|---|---|
| `npm run dev` | App local no banco de **homologação** (testes). Selo **H** verde. | qualquer um |
| `npm run prod` | App local no banco de **produção** (dados reais). Selo **P** amarelo. | qualquer um, só para olhar |
| `npm run migrar:homologacao` | Aplica as migrations na homologação e liga as ferramentas de teste. | **só o Mario** |
| `npm run migrar:producao` | Confere o vínculo da CLI, faz backup, mostra o `--dry-run`, pede que se digite `producao`, aplica e deixa as ferramentas de teste desligadas. | **só o Mario** |
| `npm run backup:homologacao` / `backup:producao` | Exporta tabelas e arquivos em JSON para `.backups/` (fora do git, sem Docker). | qualquer um |
| `npm run check:database` | Confere que cada migration tem o seu bloco idêntico em `database.md`. | qualquer um, e a CI |
| `npm run types:gen` | Gera os tipos TypeScript do banco de produção, depois de uma migration aplicada lá. | o Claude |

Regras que valem sempre:

1. **Dois projetos Supabase.** A produção é o que já existe, com os dados reais. A homologação é um projeto novo, com
   a mesma estrutura (as migrations) e só dados de teste.
2. **Mudanças vão homologação → produção; dados nunca**, em nenhum sentido. Nenhum dado é copiado de um banco para o
   outro.
3. **Toda mudança de banco é um arquivo de migration** em `supabase/migrations/NNNN_nome.sql`, registrado também em
   `database.md`. Ninguém altera a estrutura pelo painel do Supabase.
4. **As chaves ficam só em `.env.homologacao.local` e `.env.producao.local`** (fora do git). O `.env.local` **não é
   usado por nada**: não crie nem leia esse arquivo para o app.
5. **Chaves antigas (Legacy API Keys)**, não as novas. Ver §3.3.
6. **Um servidor local por vez.** O `subir.mjs` avisa qual está aberto, em que banco, e oferece fechá-lo.
7. **Produção sempre com confirmação:** backup antes, `--dry-run` mostrando o que entra e o Mario digitando
   `producao`. Se o backup sair incompleto, nada é aplicado.
8. **Testes automatizados (locais e da CI) rodam só na homologação.**
9. **Ferramentas de teste só na homologação**, travadas por uma chave no próprio banco (§8).

---

## 2. O que o Claude pode e não pode fazer no banco

Esta é a regra mais importante do guia. Grave-a no `CLAUDE.md` do outro projeto (§11), **substituindo** qualquer
regra antiga sobre como o Claude mexe no Supabase.

**Pode (e deve):**

- **Criar a migration**: `supabase/migrations/NNNN_nome.sql` + o mesmo SQL em `database.md`, num bloco
  `[ PENDENTE ]` com `Banco: homologação [ ]  produção [ ]`. Rodar `npm run check:database`.
- Subir a migration pelo fluxo de git (§10) e **parar antes do merge**, avisando o Mario que há migration nova.
- **Consultar** o banco em modo somente leitura pelo MCP do Supabase (`read_only=true`): listar tabelas, conferir
  `list_migrations`, rodar os advisors de segurança e desempenho.
- Rodar `npm run types:gen` e commitar os tipos depois que o Mario aplicar a migration na produção.
- Marcar o bloco como aplicado em `database.md`, **só com autorização expressa do Mario para aquele bloco**, e antes
  de marcar a produção, conferir com o MCP (`list_migrations`) que a migration consta lá.

**Não pode, em nenhum ambiente, nem na homologação:**

- Executar SQL que altere o banco (DDL, `insert`/`update`/`delete` administrativo, seed, correção de dados).
- Rodar `npm run migrar:homologacao`, `npm run migrar:producao`, `npx supabase db push`, `migration repair`,
  `db reset`, nem qualquer outro comando que grave no banco.
- Usar o MCP com permissão de escrita.

**Quem aplica** é sempre o Mario, no próprio computador: primeiro `npm run migrar:homologacao`, testa com
`npm run dev`, diz "pode publicar"; depois do merge, ele roda `npm run migrar:producao` **logo em seguida** (senão o
site novo pode falhar contra o banco antigo).

**Convenções da migration:**

- `NNNN` é **sempre o maior número existente + 1**. Nunca preencha buraco: o `db push` recusa migration com número
  menor que a última aplicada.
- Toda função nova: `revoke execute ... from public, anon, authenticated` e depois `grant execute` **explícito**
  só para quem precisa. Nenhuma função nasce executável.
- Tabela nova: RLS habilitada na mesma migration e incluída em `TABELAS` de `scripts/backup-banco.mjs`. Arquivo novo
  no Storage: em `ARQUIVOS`.
- Cabeçalho da migration explicando o que muda, e a frase: "Este arquivo não é executado por nenhum agente, build ou
  automação. Quem aplica é o Mario: `npm run migrar:homologacao` e, depois de testada, `npm run migrar:producao`."
- Função "só para testes" começa com `perform privado.exigir_ferramentas_de_teste();` (§8).

---

## 3. Antes de mexer: olhe o projeto e pergunte

### 3.1 Leia sem alterar nada

- `package.json`: framework e versão, scripts existentes, se já há `@supabase/supabase-js`, `@supabase/ssr`.
- `supabase/`: há `migrations/` com arquivos? `config.toml`? `.temp/project-ref` (CLI já vinculada)?
- Arquivos `.env*`: anote **só os nomes das variáveis**, nunca os valores. **Nunca mostre o valor de uma chave no
  chat**; para conferir, diga só se o campo está preenchido.
- `.gitignore`: `.env*` e `.backups/` estão fora do git?
- Onde o app lê a URL e as chaves do Supabase (nomes das variáveis no código).
- Se a estrutura atual do banco foi feita pelo painel, sem migrations (caso mais comum; exige a §5.2).
- Se há `CLAUDE.md`, `.mcp.json`, CI e hooks de git.

Conte ao Mario, em poucas linhas, o que encontrou e o que vai fazer. Só então comece as perguntas.

### 3.2 O que pedir (uma pergunta por vez)

**Nunca peça que cole senha ou chave no chat:** crie o arquivo `.env.*.local` com os campos vazios e peça que ele
mesmo cole lá.

1. **Qual projeto Supabase é a produção?** O *ref* é o código em `https://<ref>.supabase.co`.
2. **Criar a homologação:** supabase.com → *New project*, nome `<projeto>-homologacao`, mesma região da produção e
   **senha do banco só com letras e números** (aspas, `%` ou espaço quebram o endereço de conexão). Que ele guarde a
   senha fora de pasta sincronizada e informe o *ref* novo.
3. **Chaves de cada projeto** (§3.3), coladas por ele nos dois arquivos.
4. **Endereço de conexão da homologação:** painel da homologação → **Connect** → **Session pooler**. Ele troca
   `[YOUR-PASSWORD]` pela senha e cola em `BANCO_URL_MIGRACOES` no `.env.homologacao.local`. Use o pooler: o
   endereço direto (`db.<ref>.supabase.co`) só funciona com IPv6, que muitas redes domésticas não têm.
5. **Login e vínculo da CLI com a produção** (ele mesmo roda, com `!` na frente):
   `! npx supabase login` e `! npx supabase link --project-ref <ref-da-producao>`. Isso cria
   `supabase/.temp/project-ref`, que o `migrar:producao` confere.
6. **Onde o app é publicado** (Vercel…). O site publicado continua apontando para a produção.
7. **Login no app (Supabase Auth)?** No painel da homologação → Authentication → URL Configuration: Site URL
   `http://localhost:3000` e as URLs de redirecionamento iguais às da produção, com `localhost`.
8. **Segredos da CI** (§10), apontando para a **homologação**.

### 3.3 Quais chaves (importante)

O Carrera One usa as **chaves antigas**: Supabase → Settings → API Keys → aba **Legacy API Keys**.

| Variável | Chave | Formato |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` `public` | começa com `eyJ` |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` `secret` | começa com `eyJ` |

- **Nunca misture com as novas** `sb_publishable_…` / `sb_secret_…`: são outras chaves. O `_ambiente.mjs` recusa
  chave que não comece com `eyJ` e recusa as duas iguais.
- A `service_role` ignora RLS: **nunca** com prefixo `NEXT_PUBLIC_`, nunca importada em componente de cliente. No app,
  só para o que roda antes de haver sessão (login, bloqueio por tentativas, auditoria do login) e para criar a
  identidade de um convidado. Toda operação de negócio passa pela sessão da pessoa, sob RLS.
- Se o outro projeto já usa as chaves novas no código, combine com o Mario a troca para as antigas, para ficar igual
  ao Carrera One, ou adapte os nomes no `_ambiente.mjs` (e nunca aceite os dois formatos misturados).

---

## 4. Arquivos a criar

### 4.1 `.env.homologacao.local` e `.env.producao.local` (fora do git)

Copie o `.env.example` do Carrera One e adapte os comentários. Campos:

```dotenv
AMBIENTE=homologacao            # ou producao; os scripts conferem
NEXT_PUBLIC_SUPABASE_URL=https://REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=  # Legacy → anon public (eyJ...)
SUPABASE_SERVICE_ROLE_KEY=      # Legacy → service_role secret (eyJ...)
BANCO_URL_MIGRACOES=            # SÓ homologação: Connect → Session pooler, com a senha
DATABASE_URL=                   # SÓ homologação, opcional: conexão como dono, para testes de RLS que exigem
E2E_BASE_URL=                   # opcional; padrão http://localhost:3000
```

Na produção: `AMBIENTE=producao`, **sem** `BANCO_URL_MIGRACOES` e sem `DATABASE_URL` (a produção usa o vínculo da
CLI). O `.env.example` (com nomes e comentários, sem valores) vai para o git.

### 4.2 `.gitignore`

```gitignore
.env
.env.*
!.env.example
.backups/
```

E em `supabase/.gitignore`: `.branches`, `.temp`, `.env.keys`, `.env.local`, `.env.*.local`.

### 4.3 `package.json`

```json
{
  "scripts": {
    "dev": "node scripts/subir.mjs homologacao",
    "prod": "node scripts/subir.mjs producao",
    "migrar:homologacao": "node scripts/migrar.mjs homologacao",
    "migrar:producao": "node scripts/migrar.mjs producao",
    "backup:homologacao": "node scripts/backup-banco.mjs --homologacao",
    "backup:producao": "node scripts/backup-banco.mjs --producao",
    "check:database": "node scripts/verificar-database-md.mjs",
    "types:gen": "npx -y supabase@<versão> gen types typescript --project-id <ref-da-producao> --schema public > lib/supabase/tipos-banco.ts",
    "prepare": "git config core.hooksPath .githooks || true"
  }
}
```

Node ≥ 20.12. Use a **mesma versão fixa da CLI** em `CLI` do `_ambiente.mjs` e no `types:gen` (no Carrera One,
`supabase@2.117.0`). Antes do primeiro uso, confira `npx -y supabase@<versão> db push --help`: essa versão usa
`--db-url` para a homologação e `--linked` para a produção.

### 4.4 Os scripts (copiar de `_referencia-carrera/scripts/`)

**`_ambiente.mjs`**: copie inteiro. Ajuste só os nomes de variáveis se o projeto usar outros. Ele:
recusa ambiente desconhecido; exige `AMBIENTE` igual ao arquivo; exige URL e as duas chaves; exige chaves `eyJ`
diferentes entre si; recusa `.env.homologacao.local` apontando para o *ref* da produção.

**`subir.mjs`**: copie inteiro. Ele:
- zera toda variável que vier de `.env`, `.env.local`, `.env.development(.local)` e não estiver no arquivo
  escolhido (o Next lê esses arquivos sozinho e misturaria bancos);
- zera `SUPABASE_URL`/`SUPABASE_ANON_KEY` herdados e **nunca** passa `BANCO_URL_MIGRACOES` nem `DATABASE_URL` ao app;
- trata a trava do Next 16 (`.next/dev/lock`): se já há servidor, diz em que banco e oferece fechá-lo; a marca do
  banco fica em `.next/ambiente-subir`, **fora** de `.next/dev` (o Next esvazia essa pasta);
- mostra a faixa `homologação (testes)` ou `PRODUÇÃO — DADOS REAIS`.
- Outro framework: troque `npx next dev` e a trava.

**`migrar.mjs`**: copie inteiro. Homologação: confere `BANCO_URL_MIGRACOES` (sem `[YOUR-PASSWORD]`, sem aspas,
`%` ou espaço, do mesmo *ref* da URL e nunca o da produção), roda `db push --include-all --db-url` e liga as
ferramentas de teste. Produção: confere `supabase/.temp/project-ref` = *ref* da produção, faz backup (para se sair
incompleto), `db push --linked --dry-run`, pede `producao`, aplica e desliga as ferramentas de teste. Usa
`process.exitCode` em vez de `process.exit` (no Windows, sair logo depois de um `fetch` derruba o Node).

**`backup-banco.mjs`**: copie e **troque `TABELAS` e `ARQUIVOS`** pelas do outro projeto, lidas das migrations e do
Storage. Tabela inexistente no banco (`PGRST205`) não conta como falha; qualquer outro erro marca o backup como
incompleto (`completo: false` no `_resumo.json`) e faz o `migrar:producao` parar. As contas de login (`auth`) não
saem pela API: ficam no backup diário do Supabase.

**`verificar-database-md.mjs`**: copie inteiro (§6).

---

## 5. Ordem de preparação

### 5.1 Criar os arquivos

1. Arquivos da §4, `.githooks/` (§10) e a CI.
2. `.env.homologacao.local` e `.env.producao.local` vazios; o Mario preenche (§3.2).
3. `npm install` (ativa os hooks pelo `prepare`).

### 5.2 A estrutura atual do banco em migrations

- **Se `supabase/migrations` já tem tudo:** pule para 5.3.
- **Se a produção foi montada pelo painel:** é preciso uma migration inicial (*baseline*) que recria tudo:
  1. `npx supabase db pull --linked` (precisa do **Docker Desktop**; pergunte se ele tem ou quer instalar);
  2. sem Docker, com PostgreSQL local: `pg_dump --schema-only --no-owner --no-privileges` no Session pooler da
     produção, só os schemas do app, e revisar à mão (tirar `auth`, `storage`, extensões padrão);
  3. último caso: montar a `0001_inicial.sql` lendo tabelas, políticas, funções e gatilhos pelo MCP (somente leitura).
- A baseline **já existe na produção**. Para a CLI não tentar recriá-la lá, ela precisa ser marcada como aplicada com
  `npx supabase migration repair --status applied 0001 --linked`. **Quem roda é o Mario**, com `!`, uma vez só. O
  Claude só explica e entrega o comando. Na homologação ela entra pelo `migrar:homologacao` como qualquer outra.

### 5.3 Homologação de pé

1. O Mario roda `npm run migrar:homologacao`.
2. Dados de teste: pelo próprio app ou por seed com trava (§8). **Nunca copiar da produção.**
3. `npm run dev` → `http://localhost:3000`, selo **H**. Ele confere entrando no app.

### 5.4 Produção sem mudar nada

1. `npm run backup:producao`: confira o `_resumo.json` com ele (`completo: true`, cada tabela com um número).
2. `npm run prod`: app local nos dados reais, selo **P**. Só olhar.
3. O primeiro `migrar:producao` só acontece quando houver migration nova já testada na homologação.

---

## 6. `database.md`: o registro das migrations

Copie de `_referencia-carrera/database-convencao.md` as seções de convenção ("Como funciona", "Convenção de cada
bloco", "Antes de executar", "Como aplicar"), troque as referências ao Carrera One e comece a `## Fila` vazia. Cada migration vira um bloco:

````markdown
### 0002_nome_da_migration.sql   [ PENDENTE ]
Arquivo: supabase/migrations/0002_nome_da_migration.sql
Banco: homologação [ ]  produção [ ]
Reversão: <como desfazer, em uma ou duas frases>

```sql
-- exatamente o mesmo conteúdo do arquivo .sql
```
````

- `npm run check:database` confere que toda migration tem bloco, todo bloco tem migration e o SQL é idêntico.
- O cabeçalho `APLICADO` vale para a **produção**. As caixas e o cabeçalho só mudam com autorização expressa do
  Mario para aquele bloco (§2).
- Os hooks avisam, depois de um `git pull`, quais blocos estão `PENDENTE`.

---

## 7. Testes só na homologação

- Copie `tests/_ambiente-de-teste.ts` e chame `carregarAmbienteDeTeste()` na configuração dos testes que tocam banco
  (RLS, E2E). Fora da CI, ele lê **só** o `.env.homologacao.local` e **recusa** rodar se a URL for a da produção.
- Na CI, as chaves vêm dos segredos do repositório, que são os da **homologação**.
- Dados criados por teste precisam ser reconhecíveis: contas com e-mail em `@teste.invalid` (terminam inativas) e
  registros com nome iniciado por `[TESTE]`. Depois de testar localmente, apague as contas de teste.

---

## 8. Ferramentas de teste travadas pelo banco

Tudo o que apaga ou reescreve dados para testar só funciona se o **próprio banco** permitir. Copie a migration
`0021_ferramentas_de_teste_por_ambiente.sql` do Carrera One como modelo (com o próximo número do outro projeto) e
adapte a parte 4, que lá envolve a limpeza de contas de teste. Ela cria:

- `privado.ambiente` (uma linha, `ferramentas_de_teste` desligada por padrão);
- `privado.exigir_ferramentas_de_teste()`: primeira linha de toda função "só para testes";
- `public.definir_ferramentas_de_teste(boolean)`: só a `service_role` chama; é o que o `migrar:*` usa para ligar
  (homologação) e desligar (produção);
- `public.ferramentas_de_teste_ligadas()`: a tela pergunta antes de mostrar um botão de teste.

O `migrar.mjs` já chama `definir_ferramentas_de_teste`. **Até essa migration existir**, a chamada falha e o script
avisa; por isso ela deve ser uma das primeiras do outro projeto.

**Seed (se houver):** script `seed:homologacao` que lê só o `.env.homologacao.local`, exige `AMBIENTE=homologacao` e
recusa se a URL for a da produção. Não existe `seed:producao`.

**Limpeza ao fim da CI (opcional):** `scripts/limpar-dados-de-teste.mjs` chama a função de limpeza com uma conta
`super_usuario` de teste. Só faz sentido depois de existirem os perfis (ver `PERFIS-E-PERMISSOES.md`).

---

## 9. Selo do ambiente na tela

Copie `lib/ambiente-local.ts` e `app/_componentes/selo-do-ambiente.tsx` e ponha o selo **na barra superior das telas
logadas e no topo da tela de login**: **H** verde = homologação, **P** amarelo = produção, com o texto completo no
`title` e no `aria-label`. No build de produção (`NODE_ENV=production`) não aparece nada.

---

## 10. Git, CI e hooks (o mesmo fluxo do Carrera One)

**Hooks (`.githooks/`, ativados pelo `prepare` no `npm install`):**

- `pre-push`: bloqueia push direto na `main`.
- `post-merge` / `post-checkout` → `sincronizar.sh`: roda `npm ci` se o `package-lock.json` mudou; avisa se o
  `.env.example` ganhou variável que os `.env.*.local` não têm; avisa se chegaram migrations e quais blocos estão
  `PENDENTE`. **Não toca em banco.** Troque o prefixo `[carrera-one]` pelo nome do projeto.

**Fluxo para subir mudanças** (o Claude executa, o Mario só pede "sobe"):

1. Nunca commitar nem dar push na `main`.
2. `git checkout -b <feat|fix|docs|chore>/<descricao-curta>`, commit em português.
3. `git push -u origin <branch>` e `gh pr create --base main`, descrição em português.
4. `gh pr checks --watch`; se a CI falhar, corrigir na mesma branch.
5. **Se o PR traz migration: parar antes do merge** e avisar (§2).
6. CI verde (e "pode publicar", se houver migration): `gh pr merge --merge --delete-branch`, `git checkout main`,
   `git pull`, conferir se o site publicou.
7. Nunca `--no-verify`, `--force` nem `--admin`.

**Antes de subir:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:database`.

**CI (`.github/workflows/ci.yml`):** os mesmos comandos + build e, nos PRs, testes de RLS e E2E contra a
**homologação**. Segredos do repositório (GitHub → Settings → Secrets and variables → Actions), **todos da
homologação**: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e, se houver testes que exigem
conexão como dono, `DATABASE_URL`. A CI **nunca** aplica migration.

**Vercel no plano gratuito com repositório privado:** só publica commit cujo autor é o dono da conta. Por isso o
merge é sempre feito na conta do Mario.

---

## 11. Registrar o jeito de trabalhar

1. **`CLAUDE.md` do outro projeto:** use o do Carrera One como modelo e escreva as seções **Quem usa este
   repositório**, **Ambientes**, **Fluxo de git**, **Banco de dados** (com as regras da §2 inteiras) e **Antes de
   subir**. Remova qualquer regra antiga que permita ao Claude aplicar SQL ou rodar `db push`.
2. **`.mcp.json`:** MCP do Supabase **somente leitura**, apontando para a produção:
   `https://mcp.supabase.com/mcp?project_ref=<ref-da-producao>&read_only=true`.
3. **Memória do Claude no projeto:** o Mario aplica as migrations; o Claude só gera; não pedir de novo para aplicar
   algo que ele já confirmou ter aplicado; script novo que mexe em banco = par `x:homologacao` / `x:producao`, lendo
   `.env.<ambiente>.local` por `scripts/_ambiente.mjs`, com a produção pedindo que se digite `producao`.

---

## 12. Armadilhas conhecidas (já resolvidas no Carrera One)

- **IPv6:** o endereço direto do banco não conecta em muitas redes. Use o **Session pooler**.
- **Senha com aspas, `%` ou espaço** quebra o endereço. Troque no painel (Settings → Database).
- **Chave nova no campo da antiga** (`sb_…` no lugar de `eyJ…`): o app falha de formas estranhas. O `_ambiente.mjs`
  recusa.
- **Windows + Node:** `process.exit(1)` logo depois de um `fetch` derruba o Node; use `process.exitCode = 1`.
- **PowerShell 5:** não tem `&&`; aspas curvas quebram comandos. Mensagem de commit longa: `git commit -F arquivo`.
- **`UPDATE` sem `WHERE` vindo da API** é recusado (safeupdate). Em tabela de uma linha, `where id`.
- **Next 16** recusa dois `next dev` na mesma pasta; o `subir.mjs` trata.
- **Gerador de tipos** marca todo parâmetro de função como obrigatório, mesmo quando a função aceita nulo. No
  Carrera One, `lib/supabase/nulavel.ts` resolve isso sem perder a tipagem do resto.
- **CI travada** numa etapa que costuma levar segundos (ex.: instalar o Playwright): cancele e rode de novo.

---

## 13. Pronto quando

- [ ] `npm run dev` abre o app na homologação, com a faixa "homologação (testes)" e o selo **H**.
- [ ] `npm run prod` abre na produção, com "PRODUÇÃO — DADOS REAIS" e o selo **P**.
- [ ] `npm run migrar:homologacao` recusa se `BANCO_URL_MIGRACOES` for da produção (teste trocando o *ref* de
      propósito, sem aplicar nada) e, com o endereço certo, aplica e liga as ferramentas de teste.
- [ ] `npm run backup:producao` gera `.backups/<data>-producao/_resumo.json` com `completo: true`.
- [ ] `npm run migrar:producao` para na confirmação quando não se digita `producao` (teste só até a pergunta).
- [ ] Os testes recusam rodar com a URL da produção.
- [ ] `npm run check:database` passa.
- [ ] Push direto na `main` é bloqueado pelo hook.
- [ ] A CI passa com os segredos da homologação.
- [ ] `git status` não mostra nenhum `.env*.local` nem `.backups/`.
- [ ] `CLAUDE.md` com as seções da §11, `.mcp.json` somente leitura e a memória gravada.

Ao terminar, diga ao Mario em poucas linhas o que ficou pronto, o que ele mesmo precisa fazer (preencher chaves,
`link`, `repair`, primeiro `migrar:homologacao`) e o comando do dia a dia: **`npm run dev`**.

Depois deste guia, o próximo é o **`PERFIS-E-PERMISSOES.md`**: a estrutura de perfis do Carrera One.
