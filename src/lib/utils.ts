import type { Ponto } from './supabase'

const tz = 'America/Maceio'

export const fmtHora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: tz })

export const fmtData = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: tz }).replace('.', '')

export const fmtDataLonga = (d: Date) =>
  d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz })

/** 'YYYY-MM-DD' no fuso de Maceió */
export function diaLocal(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d
  return x.toLocaleDateString('en-CA', { timeZone: tz })
}

export const mesLocal = (d: Date | string = new Date()) => diaLocal(d).slice(0, 7)

export function nomeMes(mes: string, curto = false): string {
  const [y, m] = mes.split('-').map(Number)
  const s = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('pt-BR', {
    month: curto ? 'short' : 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function ultimosMeses(n = 6): string[] {
  const out: string[] = []
  const [y, m] = mesLocal().split('-').map(Number)
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 15))
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

/** Limites [início, fim) do mês em ISO, considerando o fuso UTC-3 de Maceió */
export function limitesMes(mes: string): [string, string] {
  const [y, m] = mes.split('-').map(Number)
  const ini = new Date(Date.UTC(y, m - 1, 1, 3))
  const fim = new Date(Date.UTC(y, m, 1, 3))
  return [ini.toISOString(), fim.toISOString()]
}

export function duracaoMs(p: Ponto, agora = Date.now()): number {
  const fim = p.saida ? new Date(p.saida).getTime() : agora
  return Math.max(0, fim - new Date(p.entrada).getTime())
}

/** Soma apenas pontos fechados (pontos abertos não contam até serem fechados) */
export const horasFechadas = (ps: Ponto[]) =>
  ps.filter((p) => p.saida).reduce((s, p) => s + duracaoMs(p), 0) / 3_600_000

export function fmtHoras(h: number): string {
  const total = Math.round(h * 60)
  const hh = Math.floor(total / 60)
  const mm = total % 60
  return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`
}

export function fmtCronometro(ms: number): string {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = s % 60
  return [h, m, ss].map((v) => String(v).padStart(2, '0')).join(':')
}

export function distanciaM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000
  const r = (x: number) => (x * Math.PI) / 180
  const a =
    Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export function pegarLocalizacao(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Seu navegador não oferece localização.'))
    navigator.geolocation.getCurrentPosition(resolve, (e) => {
      if (e.code === e.PERMISSION_DENIED)
        reject(new Error('Permita o acesso à localização no navegador para bater o ponto.'))
      else if (e.code === e.TIMEOUT) reject(new Error('A localização demorou demais. Tente de novo.'))
      else reject(new Error('Não foi possível obter sua localização.'))
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
  })
}

export const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || '?'

export const primeiroNome = (nome: string) => nome.split(/\s+/)[0] || nome
