// Sobe o app local já ligado a um banco (modelo Carrera One, adaptado ao Vite):
//   npm run dev   → homologação (.env.homologacao.local)
//   npm run prod  → produção    (.env.producao.local), dados reais
// O Vite prefere o que já vem no ambiente (process.env) aos arquivos .env: o arquivo escolhido
// entra no ambiente e toda variável que só existir num .env que o Vite lê sozinho (.env,
// .env.local, .env.development…) é zerada, para nada de outro banco vazar.
// Só VITE_* chega ao navegador; a service_role e os endereços do banco nunca são passados.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { carregarAmbiente, lerArquivoDeAmbiente } from './_ambiente.mjs';

const ambiente = process.argv[2];
const extras = process.argv.slice(3);
const PORTA = 5173;

const { env: escolhido, erro } = carregarAmbiente(ambiente);
if (erro) {
  console.error(`\n✖ ${erro}\nUse: npm run dev (homologação) ou npm run prod (produção).`);
  process.exit(1);
}

const env = { ...process.env };
for (const arquivo of ['.env', '.env.local', '.env.development', '.env.development.local']) {
  for (const chave of Object.keys(lerArquivoDeAmbiente(arquivo) ?? {})) env[chave] = '';
}
env.VITE_SUPABASE_URL = escolhido.VITE_SUPABASE_URL;
env.VITE_SUPABASE_ANON_KEY = escolhido.VITE_SUPABASE_ANON_KEY;
env.VITE_AMBIENTE = ambiente; // selo H/P na tela (só no servidor de desenvolvimento)
for (const chave of ['SUPABASE_SERVICE_ROLE_KEY', 'BANCO_URL_MIGRACOES', 'DATABASE_URL']) env[chave] = '';

// Um só servidor por vez: se houver um aberto, diz em que banco está e oferece fechá-lo.
const MARCA = '.ambiente-subir.json';
const vivo = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const aberto = (() => {
  try {
    const m = JSON.parse(readFileSync(MARCA, 'utf8'));
    return m.pid && vivo(m.pid) ? m : null;
  } catch {
    return null;
  }
})();
if (aberto) {
  console.log(`\nJá há um servidor aberto em http://localhost:${PORTA} (processo ${aberto.pid}), no banco: ${aberto.banco}.`);
  const pergunta = createInterface({ input: process.stdin, output: process.stdout });
  const resposta = (await pergunta.question('Fechar esse servidor e subir este? (s/N) ')).trim().toLowerCase();
  pergunta.close();
  if (resposta !== 's' && resposta !== 'sim') {
    console.log('Nada mudou: o servidor antigo continua aberto.');
    process.exit(1);
  }
  if (process.platform === 'win32') spawnSync(`taskkill /PID ${aberto.pid} /T /F`, { stdio: 'ignore', shell: true });
  else process.kill(aberto.pid);
  for (let i = 0; i < 50 && vivo(aberto.pid); i++) await new Promise((r) => setTimeout(r, 200));
  if (vivo(aberto.pid)) {
    console.error(`Não consegui fechar o processo ${aberto.pid}. Feche o terminal dele e tente de novo.`);
    process.exit(1);
  }
  console.log('Servidor antigo fechado.');
}

const banco = ambiente === 'producao' ? 'produção' : 'homologação';
const faixa = ambiente === 'producao' ? 'PRODUÇÃO — DADOS REAIS' : 'homologação (testes)';
console.log(`\n=== Banco: ${faixa} — ${escolhido.VITE_SUPABASE_URL} ===\n`);
const filho = spawn(['npx vite --port', PORTA, '--strictPort', ...extras].join(' '), { stdio: 'inherit', shell: true, env });
writeFileSync(MARCA, JSON.stringify({ pid: filho.pid, banco }));
const limpar = () => {
  try {
    if (existsSync(MARCA) && JSON.parse(readFileSync(MARCA, 'utf8')).pid === filho.pid) rmSync(MARCA);
  } catch {}
};
filho.on('exit', (codigo) => {
  limpar();
  process.exit(codigo ?? 0);
});
