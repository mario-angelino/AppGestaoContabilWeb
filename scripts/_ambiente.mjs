// Leitura dos arquivos de ambiente (modelo Carrera One). Os dados do app vêm SÓ de:
//   .env.homologacao.local  → banco de homologação (testes)
//   .env.producao.local     → banco de produção (dados reais)
// O .env e o .env.local não são usados por nada.
import { readFileSync } from 'node:fs';

export const AMBIENTES = ['homologacao', 'producao'];

/** Versão da CLI do Supabase usada pelos scripts (a mesma do `npm run types:gen`). */
export const CLI = 'npx -y supabase@2.117.0';

/** Variáveis do arquivo, sem comentários; `undefined` se o arquivo não existir. */
export function lerArquivoDeAmbiente(arquivo) {
  let texto;
  try {
    texto = readFileSync(arquivo, 'utf8');
  } catch {
    return undefined;
  }
  return Object.fromEntries(
    texto
      .split(/\r?\n/)
      .map((linha) => /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(linha.trim()))
      .filter(Boolean)
      .map((m) => [m[1], m[2].replace(/\s+#.*$/, '').trim()]),
  );
}

/** O código do projeto em `https://<ref>.supabase.co`. */
export function refDaUrl(url) {
  return /^https:\/\/([a-z0-9]+)\.supabase\.co/.exec(url ?? '')?.[1];
}

/** Lê e confere o arquivo de um ambiente. Devolve `{ env }` ou `{ erro }`. */
export function carregarAmbiente(ambiente) {
  if (!AMBIENTES.includes(ambiente)) return { erro: `Ambiente desconhecido: ${ambiente}.` };
  const arquivo = `.env.${ambiente}.local`;
  const env = lerArquivoDeAmbiente(arquivo);
  if (!env) return { erro: `Não achei o ${arquivo} na raiz do projeto.` };
  if (env.AMBIENTE !== ambiente) return { erro: `O ${arquivo} precisa ter AMBIENTE=${ambiente}.` };
  const faltando = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].filter(
    (nome) => !env[nome],
  );
  if (faltando.length) return { erro: `Preencha no ${arquivo}: ${faltando.join(', ')}.` };
  if (!refDaUrl(env.VITE_SUPABASE_URL)) {
    return { erro: `VITE_SUPABASE_URL no ${arquivo} deve ser https://<ref>.supabase.co.` };
  }
  // As duas chaves são as antigas (Legacy API Keys, formato eyJ...). As novas, sb_publishable_ e
  // sb_secret_, são outras chaves: não podem ir nestes campos.
  for (const nome of ['VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
    if (!env[nome].startsWith('eyJ')) {
      return { erro: `${nome} no ${arquivo} deve ser a chave antiga (Legacy API Keys, começa com eyJ).` };
    }
  }
  if (env.VITE_SUPABASE_ANON_KEY === env.SUPABASE_SERVICE_ROLE_KEY) {
    return { erro: `No ${arquivo}, a chave anon e a service_role estão iguais: são chaves diferentes.` };
  }
  const producao = refDaUrl(lerArquivoDeAmbiente('.env.producao.local')?.VITE_SUPABASE_URL);
  if (ambiente === 'homologacao' && producao && refDaUrl(env.VITE_SUPABASE_URL) === producao) {
    return { erro: 'O .env.homologacao.local aponta para o banco de PRODUÇÃO.' };
  }
  return { env };
}
