// Backup dos dados, sem Docker: todas as linhas de cada tabela em JSON e os arquivos dos
// buckets, com a chave service_role. Vai para .backups/ (fora do git: são dados reais).
//   npm run backup:producao | npm run backup:homologacao
//   node scripts/backup-banco.mjs --producao .backups/<pasta>
//
// Só LÊ o banco. A estrutura já está nas migrations. As contas de login (esquema auth) não saem
// pela API: ficam cobertas pelo backup diário do próprio Supabase.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { carregarAmbiente } from './_ambiente.mjs';

// Todas as tabelas de public. Atualize ao criar uma tabela numa migration.
const TABELAS = [
  'OLD_conta_natureza',
  'balancete',
  'balancete_itens',
  'bkp_class_papel_trabalho_20261218',
  'bkp_plano_contas_itens_papel_20261218',
  'class_bp_dre',
  'class_bp_dre_subgrupo',
  'class_dfc',
  'class_dmpl',
  'class_grupo',
  'class_imobilizado',
  'class_indicador',
  'class_nota_explicativa',
  'class_papel_trabalho',
  'class_subgrupo',
  'df_campo_calculado',
  'df_campo_calculado_operando',
  'dfc_ajuste',
  'dmpl_movimentacao',
  'dmpl_movimentacao_valor',
  'empresa',
  'grupo_empresarial',
  'nota_bpdre_item',
  'nota_campo',
  'nota_campo_operando',
  'nota_detalhe',
  'nota_detalhe_conta',
  'nota_detalhe_item',
  'nota_explicativa_bp_dre',
  'nota_explicativa_bp_dre_itens',
  'nota_explicativa_bp_dre_wrappers',
  'nota_invest_config',
  'nota_invest_conta',
  'nota_invest_investida',
  'nota_invest_subnota',
  'nota_invest_valor_mensal',
  'nota_invest_wrapper',
  'nota_invest_wrapper_item',
  'nota_pl_config',
  'nota_pl_linha',
  'nota_pl_subnota',
  'nota_wrapper',
  'nota_wrapper_operando',
  'plano_contas',
  'plano_contas_itens',
  'plano_contas_vigencia',
  'razao_importacao',
  'razao_lancamento',
  'user_grupo',
  'user_perfil',
  'users',
];

// Arquivos guardados no Storage: o bucket e a coluna que guarda o caminho de cada arquivo.
// O app não usa o Storage hoje. Bucket novo: { bucket, tabela, coluna }.
const ARQUIVOS = [];

const argumentos = process.argv.slice(2);
const ambiente = argumentos.find((a) => a === '--producao' || a === '--homologacao')?.slice(2);
const { env, erro } = ambiente
  ? carregarAmbiente(ambiente)
  : { erro: 'Use --producao ou --homologacao.' };

async function exportar() {
  const hora = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const pasta = argumentos.find((a) => !a.startsWith('--')) ?? `.backups/${hora}-${ambiente}`;
  mkdirSync(pasta, { recursive: true });
  console.log(`Backup de ${env.VITE_SUPABASE_URL} (${ambiente}) em ${pasta}`);
  const db = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const tabelas = {};
  const linhasPorTabela = {};
  let completo = true;
  for (const tabela of TABELAS) {
    const linhas = [];
    // Paginação estável: ordena por id quando a tabela tem (sem ordem, o Postgres pode repetir
    // ou pular linhas entre páginas).
    let ordenar = true;
    for (let de = 0; ; de += 1000) {
      let consulta = db.from(tabela).select('*');
      if (ordenar) consulta = consulta.order('id');
      let { data, error } = await consulta.range(de, de + 999);
      if (error?.code === '42703' && ordenar && de === 0) {
        ordenar = false; // sem coluna id
        ({ data, error } = await db.from(tabela).select('*').range(de, de + 999));
      }
      // Tabela que este banco ainda não tem (criada pela migração que vai entrar) ou já não tem
      // (apagada por uma anterior): não há o que guardar. O backup roda antes da migração.
      if (error?.code === 'PGRST205') {
        tabelas[tabela] = 'não existe neste banco';
        break;
      }
      if (error) {
        tabelas[tabela] = `não exportada: ${error.message}`;
        completo = false;
        break;
      }
      linhas.push(...data);
      if (data.length < 1000) {
        tabelas[tabela] = linhas.length;
        linhasPorTabela[tabela] = linhas;
        writeFileSync(join(pasta, `${tabela}.json`), JSON.stringify(linhas, null, 2));
        break;
      }
    }
  }

  const arquivos = {};
  for (const { bucket, tabela, coluna } of ARQUIVOS) {
    const caminhos = (linhasPorTabela[tabela] ?? []).map((l) => l[coluna]).filter(Boolean);
    let baixados = 0;
    const falhas = [];
    for (const caminho of caminhos) {
      const { data, error } = await db.storage.from(bucket).download(caminho);
      if (error || !data) {
        falhas.push(`${caminho}: ${error?.message ?? 'vazio'}`);
        continue;
      }
      const destino = join(pasta, '_arquivos', bucket, ...caminho.split('/'));
      mkdirSync(dirname(destino), { recursive: true });
      writeFileSync(destino, Buffer.from(await data.arrayBuffer()));
      baixados++;
    }
    arquivos[`${bucket} (${tabela})`] = falhas.length ? { baixados, falhas } : baixados;
    if (falhas.length) completo = false;
  }

  writeFileSync(
    join(pasta, '_resumo.json'),
    JSON.stringify(
      { exportado_em: new Date().toISOString(), ambiente, completo, tabelas, arquivos },
      null,
      2,
    ),
  );
  console.log({ tabelas, arquivos });
  if (!completo) {
    console.error('✖ Backup INCOMPLETO: alguma tabela ou arquivo não saiu (veja o _resumo.json).');
    process.exitCode = 1;
  }
}

// No Windows, process.exit logo depois de um fetch derruba o Node: só exitCode.
if (erro) {
  console.error(`✖ ${erro}`);
  process.exitCode = 1;
} else {
  await exportar().catch((e) => {
    console.error(`✖ Backup falhou: ${e.message}`);
    process.exitCode = 1;
  });
}
