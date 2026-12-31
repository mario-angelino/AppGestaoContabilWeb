// npm run copiar:producao-para-homologacao
//
// Copia TODOS os dados do schema public da PRODUÇÃO para a HOMOLOGAÇÃO (decisão do Mario em
// 31/12/2026). Só nesse sentido: nada vai da homologação para a produção, e não existe o
// script ao contrário.
//
//   - Produção: só LEITURA, pela API, com a service_role do .env.producao.local.
//   - Homologação: APAGA tudo do schema public e grava a cópia, numa transação só, pela conexão
//     BANCO_URL_MIGRACOES do .env.homologacao.local (recusada se for da produção).
//   - Logins: recria na homologação os usuários do login da produção, com o mesmo id e e-mail
//     e uma senha que você digita aqui (a senha da produção não sai pela API).
//   - A chave das ferramentas de teste (privado.ambiente) não é tocada.
//
// SÓ O MARIO RODA ESTE SCRIPT. Nenhum agente, hook ou CI o executa.
import { createInterface } from 'node:readline/promises';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { carregarAmbiente, refDaUrl } from './_ambiente.mjs';

const LOTE = 1000;

function falhar(mensagem) {
  console.error(`\n✖ ${mensagem}`);
  process.exitCode = 1;
}

/** Pergunta no terminal. Sem teclado (ex.: o "!" do Claude Code), devolve '' em vez de travar. */
async function perguntar(texto) {
  if (!process.stdin.isTTY) {
    console.log(texto);
    console.log('(sem terminal interativo: rode este comando num terminal do PowerShell aberto na pasta do projeto)');
    return '';
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const r = (await rl.question(texto)).trim();
  rl.close();
  return r;
}

async function principal() {
  const prod = carregarAmbiente('producao');
  if (prod.erro) return falhar(prod.erro);
  const homol = carregarAmbiente('homologacao');
  if (homol.erro) return falhar(homol.erro);
  const refProd = refDaUrl(prod.env.VITE_SUPABASE_URL);
  const refHomol = refDaUrl(homol.env.VITE_SUPABASE_URL);
  const banco = homol.env.BANCO_URL_MIGRACOES;
  if (refProd === refHomol) return falhar('Os dois arquivos apontam para o mesmo projeto.');
  if (!banco) return falhar('Preencha BANCO_URL_MIGRACOES no .env.homologacao.local.');
  if (banco.includes(refProd)) return falhar('BANCO_URL_MIGRACOES é do banco de PRODUÇÃO.');
  if (!banco.includes(refHomol)) return falhar('BANCO_URL_MIGRACOES não é do projeto da homologação.');

  const leitura = createClient(prod.env.VITE_SUPABASE_URL, prod.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const adminHomol = createClient(homol.env.VITE_SUPABASE_URL, homol.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  console.log(`\nOrigem (só leitura): PRODUÇÃO ${refProd}`);
  console.log(`Destino:             homologação ${refHomol}`);
  console.log('\nIsto APAGA todos os dados da homologação e grava uma cópia dos dados da produção.');
  if ((await perguntar('Digite "homologacao" para continuar: ')) !== 'homologacao') {
    return falhar('Confirmação não digitada. Nada foi feito.');
  }

  // 1. Logins (antes da transação: o gatilho de auth.users cria linhas em public.users,
  //    que a cópia substitui logo depois)
  const usuarios = [];
  for (let pagina = 1; ; pagina++) {
    const { data, error } = await leitura.auth.admin.listUsers({ page: pagina, perPage: 1000 });
    if (error) return falhar(`Não consegui ler os logins da produção: ${error.message}`);
    usuarios.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const existentes = new Set();
  {
    const { data, error } = await adminHomol.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) return falhar(`Não consegui ler os logins da homologação: ${error.message}`);
    for (const u of data.users) existentes.add(u.id);
  }
  const novos = usuarios.filter((u) => !existentes.has(u.id));
  if (novos.length) {
    console.log(`\n${novos.length} login(s) a criar na homologação: ${novos.map((u) => u.email).join(', ')}`);
    const senha = await perguntar('Senha para esses logins na homologação (mínimo 8 caracteres): ');
    if (senha.length < 8) return falhar('Senha curta. Nada foi feito.');
    for (const u of novos) {
      const { error } = await adminHomol.auth.admin.createUser({
        id: u.id,
        email: u.email,
        password: senha,
        email_confirm: true,
        user_metadata: u.user_metadata ?? {},
        app_metadata: u.app_metadata ?? {},
      });
      if (error) return falhar(`Não consegui criar o login ${u.email} na homologação: ${error.message}`);
    }
  }
  console.log(`Logins: ${usuarios.length} na produção, ${novos.length} criado(s) na homologação.`);

  // 2. Dados, numa transação: apaga a homologação e copia tabela por tabela
  const cliente = new pg.Client({ connectionString: banco, ssl: { rejectUnauthorized: false } });
  await cliente.connect();
  const resumo = {};
  try {
    const { rows: tabs } = await cliente.query(
      `select tablename from pg_tables where schemaname = 'public' order by tablename`,
    );
    const tabelas = tabs.map((t) => t.tablename);
    const ident = (t) => `"${t.replace(/"/g, '""')}"`;
    const { rows: comId } = await cliente.query(
      `select table_name from information_schema.columns
        where table_schema = 'public' and column_name = 'id'`,
    );
    const temId = new Set(comId.map((c) => c.table_name));

    await cliente.query('begin');
    // gatilhos e chaves estrangeiras desligados só nesta transação: a ordem das tabelas não importa
    await cliente.query(`set local session_replication_role = replica`);
    await cliente.query(`truncate ${tabelas.map((t) => `public.${ident(t)}`).join(', ')} restart identity cascade`);

    for (const t of tabelas) {
      let total = 0;
      for (let de = 0; ; de += LOTE) {
        let consulta = leitura.from(t).select('*');
        if (temId.has(t)) consulta = consulta.order('id');
        const { data, error } = await consulta.range(de, de + LOTE - 1);
        if (error) throw new Error(`${t}: leitura da produção falhou: ${error.message}`);
        if (data.length) {
          await cliente.query(
            `insert into public.${ident(t)} select * from json_populate_recordset(null::public.${ident(t)}, $1::json)`,
            [JSON.stringify(data)],
          );
          total += data.length;
        }
        if (data.length < LOTE) break;
      }
      // conferência: a quantidade copiada é a da produção
      const { count, error } = await leitura.from(t).select('*', { count: 'exact', head: true });
      if (error) throw new Error(`${t}: contagem na produção falhou: ${error.message}`);
      if (count !== total) throw new Error(`${t}: a produção tem ${count} linhas e foram copiadas ${total}.`);
      resumo[t] = total;
      process.stdout.write(`  ${t}: ${total}\n`);
    }

    // sequências: continuam depois do maior id copiado
    const { rows: seqs } = await cliente.query(
      `select c.table_name, c.column_name,
              pg_get_serial_sequence(format('public.%I', c.table_name), c.column_name) seq
         from information_schema.columns c
        where c.table_schema = 'public'
          and pg_get_serial_sequence(format('public.%I', c.table_name), c.column_name) is not null`,
    );
    for (const s of seqs) {
      await cliente.query(
        `select setval($1, coalesce((select max(${ident(s.column_name)}) from public.${ident(s.table_name)}), 0) + 1, false)`,
        [s.seq],
      );
    }
    await cliente.query('commit');
    console.log(`\n✔ Cópia concluída: ${tabelas.length} tabelas, ${Object.values(resumo).reduce((a, b) => a + b, 0)} linhas, ${seqs.length} sequências ajustadas.`);
  } catch (e) {
    await cliente.query('rollback').catch(() => {});
    falhar(`${e.message}\nA transação foi desfeita: os dados da homologação não mudaram (os logins criados ficam).`);
  } finally {
    await cliente.end();
  }
}

await principal().catch((e) => falhar(e.message));
