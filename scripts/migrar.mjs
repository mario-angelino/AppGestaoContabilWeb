// Aplica as migrations (supabase/migrations) num ambiente, sempre pelo mesmo comando:
//   npm run migrar:homologacao  → lê BANCO_URL_MIGRACOES do .env.homologacao.local, aplica e
//                                 liga as ferramentas de teste daquele banco (0002)
//   npm run migrar:producao     → confere o vínculo da CLI, faz o backup, mostra o que entra,
//                                 pede que se digite "producao", aplica e deixa as
//                                 ferramentas de teste desligadas
//
// SÓ O MARIO RODA ESTE SCRIPT, nos dois ambientes.
// Nenhum agente, hook ou CI o executa. Não use `npx supabase db push` direto: ele vai para o
// projeto vinculado (a produção) sem backup nem confirmação.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { CLI, carregarAmbiente, lerArquivoDeAmbiente, refDaUrl } from './_ambiente.mjs';

const ambiente = process.argv[2];

// No Windows, sair com erro logo depois de um fetch derruba o Node (assert do libuv): erro vira
// mensagem + exitCode, e o processo termina sozinho.
function falhar(mensagem) {
  console.error(`\n✖ ${mensagem}\nNada foi aplicado.`);
  process.exitCode = 1;
}

function rodar(comando) {
  return spawnSync(comando, { stdio: 'inherit', shell: true }).status ?? 1;
}

/** Liga ou desliga as ferramentas de teste no próprio banco (0002). Só a service_role consegue. */
async function ligarFerramentas(env, ligar) {
  const chave = env.SUPABASE_SERVICE_ROLE_KEY;
  const resposta = await fetch(
    `${env.VITE_SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/definir_ferramentas_de_teste`,
    {
      method: 'POST',
      headers: {
        apikey: chave,
        Authorization: `Bearer ${chave}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_ligar: ligar }),
    },
  );
  if (resposta.ok) {
    console.log(
      `Ferramentas de teste ${ligar ? 'LIGADAS' : 'desligadas'} no banco de ${ambiente}.`,
    );
  } else {
    console.error(
      `✖ Migrations aplicadas, mas falhou ${ligar ? 'ligar' : 'desligar'} as ferramentas de teste: ` +
        `${resposta.status} ${await resposta.text()}`,
    );
    process.exitCode = 1;
  }
}

async function homologacao(env) {
  const banco = env.BANCO_URL_MIGRACOES;
  const ref = refDaUrl(env.VITE_SUPABASE_URL);
  const refProducao = refDaUrl(
    lerArquivoDeAmbiente('.env.producao.local')?.VITE_SUPABASE_URL,
  );

  if (!banco)
    return falhar(
      'Preencha BANCO_URL_MIGRACOES no .env.homologacao.local (Connect → Session pooler).',
    );
  if (banco.includes('[YOUR-PASSWORD]')) {
    return falhar('Troque [YOUR-PASSWORD] pela senha do banco em BANCO_URL_MIGRACOES.');
  }
  if (/["'%\s]/.test(banco))
    return falhar(
      'A senha tem aspas, % ou espaço; troque por uma só com letras e números no painel.',
    );
  if (refProducao && banco.includes(refProducao))
    return falhar('BANCO_URL_MIGRACOES é do banco de PRODUÇÃO.');
  if (!banco.includes(ref))
    return falhar('BANCO_URL_MIGRACOES não é do mesmo projeto de VITE_SUPABASE_URL.');

  console.log(`Aplicando as migrations na HOMOLOGAÇÃO (${ref})…`);
  if (rodar(`${CLI} db push --include-all --db-url "${banco}"`) !== 0)
    return falhar('O db push falhou.');
  await ligarFerramentas(env, true);
}

async function producao(env) {
  const ref = refDaUrl(env.VITE_SUPABASE_URL);
  let vinculado;
  try {
    vinculado = readFileSync('supabase/.temp/project-ref', 'utf8').trim();
  } catch {
    return falhar(
      `A CLI do Supabase não está vinculada (rode npx supabase link --project-ref ${ref}).`,
    );
  }
  if (vinculado !== ref) {
    return falhar(
      `A CLI está vinculada a ${vinculado}, mas a produção (.env.producao.local) é ${ref}.`,
    );
  }

  const pasta = `.backups/${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}-producao-antes-da-migracao`;
  console.log('1/3 Backup da produção…');
  if (rodar(`node scripts/backup-banco.mjs --producao "${pasta}"`) !== 0) {
    return falhar('O backup falhou ou ficou incompleto; veja o _resumo.json.');
  }
  console.log(`Backup ok em ${pasta}.`);

  console.log('\n2/3 O que seria aplicado na PRODUÇÃO:');
  if (rodar(`${CLI} db push --linked --dry-run`) !== 0)
    return falhar('Não consegui listar as migrations pendentes.');
  if (!process.stdin.isTTY) {
    return falhar('Este passo pede confirmação: rode num terminal do PowerShell aberto na pasta do projeto (o "!" do Claude Code não tem teclado).');
  }
  const pergunta = createInterface({ input: process.stdin, output: process.stdout });
  const resposta = (
    await pergunta.question(
      '\nIsso muda o banco com os dados reais. Digite "producao" para continuar: ',
    )
  ).trim();
  pergunta.close();
  if (resposta !== 'producao') return falhar('Confirmação não digitada.');

  console.log(`\n3/3 Aplicando as migrations na PRODUÇÃO (${ref})…`);
  if (rodar(`${CLI} db push --linked`) !== 0)
    return falhar(`O db push falhou. O backup está em ${pasta}.`);
  await ligarFerramentas(env, false); // a produção nunca tem as ferramentas de teste
}

const { env, erro } = carregarAmbiente(ambiente);
if (erro) falhar(`${erro}\nUse: npm run migrar:homologacao  ou  npm run migrar:producao`);
else if (ambiente === 'homologacao') await homologacao(env);
else await producao(env);
