// npm run types:gen — tipos TypeScript do banco de PRODUÇÃO (depois de uma migration aplicada lá).
// A CLI escreve erros na saída normal: o resultado só substitui o arquivo se começar com
// "export type"; senão o arquivo antigo é preservado.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { CLI, lerArquivoDeAmbiente, refDaUrl } from './_ambiente.mjs';

const ARQUIVO = 'src/lib/database.types.ts';
const ref = refDaUrl(lerArquivoDeAmbiente('.env.producao.local')?.VITE_SUPABASE_URL);
if (!ref) {
  console.error('✖ Preencha VITE_SUPABASE_URL no .env.producao.local.');
  process.exitCode = 1;
} else {
  const r = spawnSync(`${CLI} gen types typescript --project-id ${ref} --schema public`, {
    shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  const saida = (r.stdout ?? '').replace(/^\uFEFF/, '');
  if (r.status === 0 && saida.startsWith('export type')) {
    writeFileSync(ARQUIVO, saida);
    console.log(`Tipos gerados em ${ARQUIVO}.`);
  } else {
    console.error('✖ Falha na geração — arquivo original preservado.');
    console.error((r.stderr || saida).split('\n').slice(0, 5).join('\n'));
    console.error('Se a CLI não estiver logada: npx supabase login');
    process.exitCode = 1;
  }
}
