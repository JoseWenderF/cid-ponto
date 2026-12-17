import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)

export const supabase = createClient(url || 'https://exemplo.supabase.co', key || 'chave-ausente', {
  auth: { persistSession: true, autoRefreshToken: true },
})

export type Role = 'monitor' | 'coordenador'

export interface Profile {
  id: string
  nome: string
  email: string
  matricula: string | null
  curso: string | null
  role: Role
  ativo: boolean
  criado_em: string
}

export interface Ponto {
  id: string
  monitor_id: string
  entrada: string
  saida: string | null
  entrada_dist_m: number | null
  saida_dist_m: number | null
  fechado_por: string | null
  observacao: string | null
}

export interface HorasPagas {
  monitor_id: string
  mes: string
  horas: number
  observacao: string | null
  editado_em: string
}

export interface Relatorio {
  id: string
  monitor_id: string
  mes: string
  texto: string | null
  arquivo_path: string | null
  arquivo_nome: string | null
  enviado_em: string
  status: 'enviado' | 'aprovado' | 'ajustes'
  comentario: string | null
}

export interface Config {
  id: number
  nome_local: string
  lat: number
  lng: number
  raio_m: number
}

export function errMsg(e: unknown): string {
  if (!e) return 'Algo deu errado.'
  const m = typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/already registered/i.test(m)) return 'Este e-mail já está cadastrado.'
  if (/Password should be/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.'
  return m
}
