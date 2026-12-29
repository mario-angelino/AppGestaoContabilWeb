// Edge Function admin-usuarios (Fase 20-C, docs/DATABASE.md §1-H)
//
// Administração de usuários pela equipe interna. Roda com service_role, que nunca vai para o
// front. Toda chamada:
//   1. exige o JWT de quem chamou (verify_jwt padrão do Supabase + getUser abaixo);
//   2. confere que quem chamou é interno (public.users.tp_perfil super_usuario ou usuario);
//   3. usuário interno (super_usuario/usuario) só é criado ou alterado por super_usuario;
//      usuario administra apenas clientes;
//   4. só mexe em vínculos de grupos que o próprio chamador tem.
//
// Ações (body JSON { acao, ... }):
//   listar                                          → usuários + grupos + situação no Auth
//   criar        { email, nome, tp_perfil, senha, grupos }
//   atualizar    { id, nome, tp_perfil, grupos }
//   redefinir_senha { id, senha }
//   bloquear     { id } / desbloquear { id }
//
// Deploy (feito pelo usuário):  npx supabase@latest functions deploy admin-usuarios --project-ref wjccwtpionrorgkozsbr
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

type Perfil = 'super_usuario' | 'usuario' | 'cliente'
const INTERNOS: Perfil[] = ['super_usuario', 'usuario']
const ehInterno = (p: unknown): boolean => INTERNOS.includes(p as Perfil)

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
// Opcional: lista separada por vírgula (ex.: https://app.netlify.app,http://localhost:5173)
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SENHA_MIN = 10
const BAN_PERMANENTE = '876000h' // ~100 anos

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

function corsHeaders(origin: string | null): Record<string, string> {
  const permitido =
    ALLOWED_ORIGINS.length === 0 ? '*' : origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
  return {
    'Access-Control-Allow-Origin': permitido,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

function texto(v: unknown, campo: string, max = 200): string {
  if (typeof v !== 'string') throw new HttpError(400, `Campo inválido: ${campo}.`)
  const s = v.trim()
  if (s.length > max) throw new HttpError(400, `Campo muito longo: ${campo}.`)
  return s
}

function uuid(v: unknown): string {
  const s = texto(v, 'id', 36)
  if (!/^[0-9a-f-]{36}$/i.test(s)) throw new HttpError(400, 'Id de usuário inválido.')
  return s
}

function perfil(v: unknown): Perfil {
  if (v !== 'super_usuario' && v !== 'usuario' && v !== 'cliente') throw new HttpError(400, 'Perfil inválido.')
  return v
}

function senha(v: unknown): string {
  if (typeof v !== 'string' || v.length < SENHA_MIN || v.length > 72)
    throw new HttpError(400, `A senha precisa ter de ${SENHA_MIN} a 72 caracteres.`)
  return v
}

function listaGrupos(v: unknown): number[] {
  if (!Array.isArray(v) || v.length > 500) throw new HttpError(400, 'Lista de grupos inválida.')
  const ids = v.map(Number)
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) throw new HttpError(400, 'Lista de grupos inválida.')
  return [...new Set(ids)]
}

/** Sincroniza user_grupo do usuário dentro dos grupos que o chamador administra. */
async function sincronizarGrupos(
  admin: SupabaseClient,
  idUser: string,
  desejados: number[],
  gruposChamador: Set<number>,
): Promise<void> {
  const alvo = desejados.filter((g) => gruposChamador.has(g))
  const { data: atuais, error } = await admin
    .from('user_grupo')
    .select('id_grupo_empresarial')
    .eq('id_user', idUser)
  if (error) throw new HttpError(500, error.message)
  const atuaisSet = new Set((atuais ?? []).map((r) => Number(r.id_grupo_empresarial)))

  const inserir = alvo.filter((g) => !atuaisSet.has(g))
  const remover = [...atuaisSet].filter((g) => gruposChamador.has(g) && !alvo.includes(g))

  if (inserir.length > 0) {
    const { error: e } = await admin
      .from('user_grupo')
      .insert(inserir.map((g) => ({ id_user: idUser, id_grupo_empresarial: g })))
    if (e) throw new HttpError(500, e.message)
  }
  if (remover.length > 0) {
    const { error: e } = await admin
      .from('user_grupo')
      .delete()
      .eq('id_user', idUser)
      .in('id_grupo_empresarial', remover)
    if (e) throw new HttpError(500, e.message)
  }
}

async function tratar(req: Request): Promise<unknown> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) throw new HttpError(401, 'Não autenticado.')

  // quem chamou
  const comoChamador = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  })
  const { data: userData, error: userErr } = await comoChamador.auth.getUser()
  if (userErr || !userData.user) throw new HttpError(401, 'Sessão inválida.')
  const chamadorId = userData.user.id

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } })

  const { data: chamador, error: perfErr } = await admin
    .from('users')
    .select('tp_perfil')
    .eq('id', chamadorId)
    .maybeSingle()
  if (perfErr) throw new HttpError(500, perfErr.message)
  if (!ehInterno(chamador?.tp_perfil)) throw new HttpError(403, 'Somente usuários internos administram usuários.')
  const chamadorSuper = chamador?.tp_perfil === 'super_usuario'
  const exigirSuper = () => {
    if (!chamadorSuper) throw new HttpError(403, 'Somente super usuário administra usuários internos.')
  }
  const { data: gc, error: gcErr } = await admin
    .from('user_grupo')
    .select('id_grupo_empresarial')
    .eq('id_user', chamadorId)
  if (gcErr) throw new HttpError(500, gcErr.message)
  const gruposChamador = new Set((gc ?? []).map((r) => Number(r.id_grupo_empresarial)))

  /**
   * Confere se o chamador pode mexer no alvo (404 se não existir):
   * alvo interno → só super_usuario; alvo cliente → precisa ter algum grupo do chamador
   * (ou ainda nenhum vínculo), a mesma regra da listagem.
   */
  const perfilDoAlvo = async (id: string): Promise<Perfil> => {
    const { data, error } = await admin.from('users').select('tp_perfil').eq('id', id).maybeSingle()
    if (error) throw new HttpError(500, error.message)
    if (!data) throw new HttpError(404, 'Usuário não encontrado.')
    if (ehInterno(data.tp_perfil)) {
      exigirSuper()
    } else {
      const { data: vg, error: vErr } = await admin
        .from('user_grupo')
        .select('id_grupo_empresarial')
        .eq('id_user', id)
      if (vErr) throw new HttpError(500, vErr.message)
      const gruposAlvo = (vg ?? []).map((r) => Number(r.id_grupo_empresarial))
      if (gruposAlvo.length > 0 && !gruposAlvo.some((g) => gruposChamador.has(g)))
        throw new HttpError(404, 'Usuário não encontrado.')
    }
    return data.tp_perfil as Perfil
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    throw new HttpError(400, 'Corpo da requisição inválido.')
  }
  const acao = body.acao

  switch (acao) {
    case 'listar': {
      const [{ data: users, error: uErr }, { data: vinculos, error: vErr }] = await Promise.all([
        admin.from('users').select('id, email, nome, tp_perfil, created_at').order('email'),
        admin.from('user_grupo').select('id_user, id_grupo_empresarial'),
      ])
      if (uErr) throw new HttpError(500, uErr.message)
      if (vErr) throw new HttpError(500, vErr.message)

      const auth = new Map<string, { banned_until: string | null; last_sign_in_at: string | null; trocar_senha: boolean }>()
      for (let page = 1; page <= 20; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
        if (error) throw new HttpError(500, error.message)
        for (const u of data.users) {
          auth.set(u.id, {
            banned_until: (u as { banned_until?: string | null }).banned_until ?? null,
            last_sign_in_at: u.last_sign_in_at ?? null,
            trocar_senha: u.user_metadata?.trocar_senha === true,
          })
        }
        if (data.users.length < 1000) break
      }

      const gruposPorUser = new Map<string, number[]>()
      for (const v of vinculos ?? []) {
        const g = Number(v.id_grupo_empresarial)
        const lista = gruposPorUser.get(v.id_user) ?? []
        lista.push(g)
        gruposPorUser.set(v.id_user, lista)
      }

      // Interno vê internos e quem tem vínculo com algum grupo seu (ou nenhum vínculo ainda).
      const usuarios = (users ?? [])
        .map((u) => {
          const grupos = gruposPorUser.get(u.id) ?? []
          const a = auth.get(u.id)
          const bloqueado = !!a?.banned_until && new Date(a.banned_until) > new Date()
          return {
            id: u.id,
            email: u.email,
            nome: u.nome,
            tp_perfil: u.tp_perfil,
            created_at: u.created_at,
            grupos: grupos.filter((g) => gruposChamador.has(g)),
            grupos_outros: grupos.filter((g) => !gruposChamador.has(g)).length,
            bloqueado,
            ultimo_acesso: a?.last_sign_in_at ?? null,
            trocar_senha: a?.trocar_senha ?? false,
          }
        })
        .filter((u) => ehInterno(u.tp_perfil) || u.grupos.length > 0 || u.grupos_outros === 0)
      return { usuarios }
    }

    case 'criar': {
      const email = texto(body.email, 'email', 254).toLowerCase()
      if (!EMAIL_RE.test(email)) throw new HttpError(400, 'E-mail inválido.')
      const nome = texto(body.nome, 'nome', 120)
      if (!nome) throw new HttpError(400, 'Informe o nome.')
      const tp = perfil(body.tp_perfil)
      const pwd = senha(body.senha)
      const grupos = listaGrupos(body.grupos)
      if (ehInterno(tp)) exigirSuper()
      if (tp === 'cliente' && grupos.filter((g) => gruposChamador.has(g)).length === 0)
        throw new HttpError(400, 'Usuário de cliente precisa de ao menos um grupo.')

      const { data: criado, error } = await admin.auth.admin.createUser({
        email,
        password: pwd,
        email_confirm: true,
        user_metadata: { nome, trocar_senha: true },
      })
      if (error || !criado.user) {
        const msg = error?.message ?? ''
        if (/already|registered|exists/i.test(msg)) throw new HttpError(409, 'Já existe um usuário com este e-mail.')
        throw new HttpError(500, msg || 'Falha ao criar o usuário.')
      }
      const id = criado.user.id

      try {
        // a linha em public.users vem do trigger handle_new_user (perfil padrão: cliente)
        const { error: upErr } = await admin
          .from('users')
          .upsert({ id, email, nome, tp_perfil: tp }, { onConflict: 'id' })
        if (upErr) throw new HttpError(500, upErr.message)
        // interno recebe todos os grupos do chamador; cliente, os escolhidos
        await sincronizarGrupos(admin, id, ehInterno(tp) ? [...gruposChamador] : grupos, gruposChamador)
      } catch (e) {
        await admin.auth.admin.deleteUser(id) // não deixa usuário pela metade
        throw e
      }
      return { id }
    }

    case 'atualizar': {
      const id = uuid(body.id)
      const nome = texto(body.nome, 'nome', 120)
      if (!nome) throw new HttpError(400, 'Informe o nome.')
      const tp = perfil(body.tp_perfil)
      const grupos = listaGrupos(body.grupos)
      if (id === chamadorId && tp !== chamador?.tp_perfil)
        throw new HttpError(400, 'Você não pode alterar o seu próprio perfil.')
      await perfilDoAlvo(id) // alvo interno → só super
      if (ehInterno(tp)) exigirSuper() // promover a interno → só super

      const { error: upErr } = await admin.from('users').update({ nome, tp_perfil: tp }).eq('id', id)
      if (upErr) throw new HttpError(500, upErr.message)
      await sincronizarGrupos(admin, id, grupos, gruposChamador)
      return { ok: true }
    }

    case 'redefinir_senha': {
      const id = uuid(body.id)
      const pwd = senha(body.senha)
      await perfilDoAlvo(id)
      const { data: atual, error: gErr } = await admin.auth.admin.getUserById(id)
      if (gErr || !atual.user) throw new HttpError(404, 'Usuário não encontrado.')
      const { error } = await admin.auth.admin.updateUserById(id, {
        password: pwd,
        user_metadata: { ...(atual.user.user_metadata ?? {}), trocar_senha: true },
      })
      if (error) throw new HttpError(500, error.message)
      return { ok: true }
    }

    case 'bloquear':
    case 'desbloquear': {
      const id = uuid(body.id)
      if (id === chamadorId) throw new HttpError(400, 'Você não pode bloquear o seu próprio usuário.')
      await perfilDoAlvo(id)
      const { error } = await admin.auth.admin.updateUserById(id, {
        ban_duration: acao === 'bloquear' ? BAN_PERMANENTE : 'none',
      })
      if (error) throw new HttpError(500, error.message)
      return { ok: true }
    }

    default:
      throw new HttpError(400, 'Ação desconhecida.')
  }
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin'))
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Método não permitido.' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }
  try {
    const result = await tratar(req)
    return new Response(JSON.stringify(result), { headers: { ...cors, 'Content-Type': 'application/json' } })
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500
    const message = e instanceof HttpError ? e.message : 'Erro interno.'
    if (!(e instanceof HttpError)) console.error(e)
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }
})
