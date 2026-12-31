// Confere que database.md e supabase/migrations/ dizem a mesma coisa (D-23):
// toda migration tem um bloco em database.md, todo bloco tem sua migration, e o SQL
// publicado no bloco é idêntico ao arquivo, linha a linha.
//
// Só lê arquivos. Não se conecta a nenhum banco.
import { readFileSync, readdirSync } from 'node:fs';

const normalizar = (texto) => texto.replace(/\r\n/g, '\n').trimEnd();

const databaseMd = normalizar(readFileSync('database.md', 'utf8'));
const migrations = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort();

// Só os blocos da Fila: o gabarito da convenção usa NNNN e não entra aqui.
const blocos = new Map();
const cabecalho = /^### (\d{4}_[^\s]+\.sql)\s+\[ (PENDENTE|APLICADO) \]$/gm;
let achado;
while ((achado = cabecalho.exec(databaseMd)) !== null) {
  const resto = databaseMd.slice(achado.index);
  const sql = /```sql\n([\s\S]*?)\n```/.exec(resto);
  blocos.set(achado[1], sql ? normalizar(sql[1]) : null);
}

const erros = [];
for (const arquivo of migrations) {
  if (!blocos.has(arquivo)) {
    erros.push(`${arquivo}: existe em supabase/migrations/ mas não tem bloco em database.md.`);
    continue;
  }
  const noArquivo = normalizar(readFileSync(`supabase/migrations/${arquivo}`, 'utf8'));
  if (blocos.get(arquivo) !== noArquivo) {
    erros.push(`${arquivo}: o SQL do bloco em database.md difere do arquivo da migration.`);
  }
}
for (const arquivo of blocos.keys()) {
  if (!migrations.includes(arquivo)) {
    erros.push(`${arquivo}: tem bloco em database.md mas não existe em supabase/migrations/.`);
  }
}

if (erros.length > 0) {
  console.error('database.md fora de sincronia com supabase/migrations/:');
  for (const erro of erros) console.error(`  - ${erro}`);
  process.exit(1);
}
console.log(`database.md em sincronia: ${migrations.length} migration(s) conferida(s).`);
