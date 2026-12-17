import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase, errMsg, type Config, type HorasPagas, type Ponto, type Profile, type Relatorio } from '../lib/supabase'
import {
  diaLocal, distanciaM, duracaoMs, fmtCronometro, fmtDataLonga, fmtHora, fmtHoras, horasFechadas,
  limitesMes, mesLocal, nomeMes, pegarLocalizacao, primeiroNome, ultimosMeses,
} from '../lib/utils'
import { Avatar, Empty, Icon, Spinner } from '../components/ui'
import { StatusChip, abrirArquivo } from './shared'

function useAgora(ativo: boolean) {
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => {
    if (!ativo) return
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [ativo])
  return agora
}

function semanaAtual(): Date[] {
  const hoje = new Date()
  const dow = (hoje.getDay() + 6) % 7 // segunda = 0
  return Array.from({ length: 7 }, (_, i) => new Date(hoje.getTime() + (i - dow) * 86_400_000))
}

export function MonitorHome({ perfil }: { perfil: Profile }) {
  const [pontos, setPontos] = useState<Ponto[]>([])
  const [pagas, setPagas] = useState<HorasPagas | null>(null)
  const [config, setConfig] = useState<Config | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [batendo, setBatendo] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null)
  const [dist, setDist] = useState<number | null>(null)
  const [dia, setDia] = useState(diaLocal(new Date()))
  const mes = mesLocal()

  const carregar = useCallback(async () => {
    const [ini, fim] = limitesMes(mes)
    const desde = new Date(Math.min(new Date(ini).getTime(), Date.now() - 8 * 86_400_000)).toISOString()
    const [p, h, c] = await Promise.all([
      supabase.from('pontos').select('*').eq('monitor_id', perfil.id).gte('entrada', desde).order('entrada', { ascending: false }),
      supabase.from('horas_pagas').select('*').eq('monitor_id', perfil.id).eq('mes', mes).maybeSingle(),
      supabase.from('config').select('*').eq('id', 1).maybeSingle(),
    ])
    // inclui ponto aberto antigo, se houver
    const aberto = await supabase.from('pontos').select('*').eq('monitor_id', perfil.id).is('saida', null).maybeSingle()
    const lista = (p.data as Ponto[]) || []
    if (aberto.data && !lista.some((x) => x.id === aberto.data.id)) lista.unshift(aberto.data as Ponto)
    setPontos(lista)
    setPagas((h.data as HorasPagas) || null)
    setConfig((c.data as Config) || null)
    setCarregando(false)
    void fim
  }, [perfil.id, mes])

  useEffect(() => { carregar() }, [carregar])

  const aberto = pontos.find((p) => !p.saida) || null
  const agora = useAgora(Boolean(aberto))
  const [ini, fim] = limitesMes(mes)
  const doMes = pontos.filter((p) => p.entrada >= ini && p.entrada < fim)
  const horasMes = horasFechadas(doMes)
  const diasMes = new Set(doMes.map((p) => diaLocal(p.entrada))).size
  const semana = useMemo(semanaAtual, [])
  const doDia = pontos.filter((p) => diaLocal(p.entrada) === dia).sort((a, b) => a.entrada.localeCompare(b.entrada))

  async function bater() {
    setMsg(null)
    setBatendo(true)
    try {
      const pos = await pegarLocalizacao()
      const { latitude, longitude, accuracy } = pos.coords
      if (config) {
        const d = distanciaM(latitude, longitude, config.lat, config.lng)
        setDist(Math.round(d))
        if (d - Math.min(accuracy || 0, 50) > config.raio_m)
          throw new Error(`Você está a ${Math.round(d)} m do CID. Aproxime-se para bater o ponto (raio de ${config.raio_m} m).`)
      }
      const { data, error } = await supabase.rpc('registrar_ponto', { p_lat: latitude, p_lng: longitude, p_precisao: accuracy })
      if (error) throw error
      const r = data as Ponto
      setMsg({ tipo: 'ok', texto: r.saida ? `Saída registrada às ${fmtHora(r.saida)}. Bom descanso!` : `Entrada registrada às ${fmtHora(r.entrada)}. Bom trabalho!` })
      setDia(diaLocal(new Date()))
      await carregar()
    } catch (e) {
      setMsg({ tipo: 'err', texto: errMsg(e) })
    } finally {
      setBatendo(false)
    }
  }

  return (
    <>
      <header className="band">
        <div className="band-row">
          <div>
            <p className="band-kicker">Olá, {primeiroNome(perfil.nome)}!</p>
            <h1>{aberto ? 'Você está no CID' : 'Pronto para começar?'}</h1>
          </div>
          <Avatar nome={perfil.nome} size={52} />
        </div>
        <p className="band-date">{fmtDataLonga(new Date())}</p>
      </header>

      <section className="pad overlap">
        <div className={aberto ? 'card punch on' : 'card punch'}>
          {carregando ? (
            <Spinner />
          ) : (
            <>
              <div className="punch-top">
                <span className={aberto ? 'dot live' : 'dot'} />
                <span>{aberto ? `Em serviço desde ${fmtHora(aberto.entrada)}` : 'Fora de serviço'}</span>
              </div>
              <div className="timer">{aberto ? fmtCronometro(duracaoMs(aberto, agora)) : '00:00:00'}</div>
              <button className={aberto ? 'btn big light' : 'btn big primary'} onClick={bater} disabled={batendo}>
                <Icon name="pin" />
                {batendo ? 'Verificando localização…' : aberto ? 'Registrar saída' : 'Registrar entrada'}
              </button>
              <p className="punch-loc">
                {dist != null
                  ? `Última leitura: ${dist} m do ${config?.nome_local || 'CID'}`
                  : `O ponto só é aceito a até ${config?.raio_m ?? 150} m do CID.`}
              </p>
            </>
          )}
        </div>
        {msg && <p className={`msg ${msg.tipo}`}>{msg.texto}</p>}

        <div className="stats">
          <div className="stat"><b>{fmtHoras(horasMes)}</b><span>registradas em {nomeMes(mes, true).toLowerCase()}</span></div>
          <div className="stat"><b>{pagas ? fmtHoras(Number(pagas.horas)) : '—'}</b><span>horas pagas no mês</span></div>
          <div className="stat"><b>{diasMes}</b><span>{diasMes === 1 ? 'dia de presença' : 'dias de presença'}</span></div>
        </div>

        <div className="sec-head"><h2>Sua semana</h2></div>
        <div className="week">
          {semana.map((d) => {
            const k = diaLocal(d)
            const tem = pontos.some((p) => diaLocal(p.entrada) === k)
            return (
              <button key={k} className={k === dia ? 'day on' : 'day'} onClick={() => setDia(k)}>
                <span>{d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>
                <b>{d.getDate()}</b>
                <i className={tem ? 'mark' : ''} />
              </button>
            )
          })}
        </div>

        <div className="timeline">
          {doDia.length === 0 && <Empty>Nenhum registro neste dia.</Empty>}
          {doDia.map((p) => (
            <div key={p.id} className="tl-item">
              <span className={p.saida ? 'tl-dot' : 'tl-dot live'} />
              <div className={p.saida ? 'card tl-card' : 'card tl-card dark'}>
                <div className="tl-row">
                  <b>{fmtHora(p.entrada)} – {p.saida ? fmtHora(p.saida) : 'agora'}</b>
                  <span>{fmtHoras(duracaoMs(p, agora) / 3_600_000)}</span>
                </div>
                <p>
                  {p.saida ? 'Turno concluído' : 'Turno em andamento'}
                  {p.fechado_por ? ' · fechado pela coordenação' : ''}
                  {p.observacao ? ` · ${p.observacao}` : ''}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

const TIPOS = '.pdf,.doc,.docx,.odt,.txt,.png,.jpg,.jpeg'

export function MonitorRelatorios({ perfil }: { perfil: Profile }) {
  const meses = ultimosMeses(6)
  const [mes, setMes] = useState(meses[0]!)
  const [lista, setLista] = useState<Relatorio[]>([])
  const [texto, setTexto] = useState('')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null)

  const carregar = useCallback(async () => {
    const { data } = await supabase.from('relatorios').select('*').eq('monitor_id', perfil.id).order('mes', { ascending: false })
    setLista((data as Relatorio[]) || [])
  }, [perfil.id])
  useEffect(() => { carregar() }, [carregar])

  const atual = lista.find((r) => r.mes === mes) || null
  useEffect(() => {
    setTexto(atual?.texto || '')
    setArquivo(null)
    setMsg(null)
  }, [atual?.id, atual?.texto, mes])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (!texto.trim() && !arquivo && !atual?.arquivo_path)
      return setMsg({ tipo: 'err', texto: 'Escreva o relatório ou anexe um arquivo.' })
    if (arquivo && arquivo.size > 10 * 1024 * 1024)
      return setMsg({ tipo: 'err', texto: 'O arquivo pode ter no máximo 10 MB.' })
    setEnviando(true)
    try {
      let arquivo_path = atual?.arquivo_path || null
      let arquivo_nome = atual?.arquivo_nome || null
      if (arquivo) {
        const ext = arquivo.name.split('.').pop()?.toLowerCase() || 'bin'
        arquivo_path = `${perfil.id}/${mes}-${Date.now()}.${ext}`
        const up = await supabase.storage.from('relatorios').upload(arquivo_path, arquivo, { upsert: true })
        if (up.error) throw up.error
        arquivo_nome = arquivo.name
      }
      const linha = { monitor_id: perfil.id, mes, texto: texto.trim() || null, arquivo_path, arquivo_nome, enviado_em: new Date().toISOString(), status: 'enviado' as const }
      const res = atual
        ? await supabase.from('relatorios').update(linha).eq('id', atual.id)
        : await supabase.from('relatorios').insert(linha)
      if (res.error) throw res.error
      setMsg({ tipo: 'ok', texto: atual ? 'Relatório atualizado!' : 'Relatório enviado! A coordenação já pode ver.' })
      await carregar()
    } catch (err) {
      setMsg({ tipo: 'err', texto: errMsg(err) })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <header className="band">
        <p className="band-kicker">Relatório mensal</p>
        <h1>Conte como foi o seu mês</h1>
      </header>
      <section className="pad overlap">
        <form className="card form" onSubmit={enviar}>
          <label>
            Mês de referência
            <select value={mes} onChange={(e) => setMes(e.target.value)}>
              {meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
            </select>
          </label>
          {atual && (
            <div className="note">
              <StatusChip status={atual.status} />
              <span>Enviado em {new Date(atual.enviado_em).toLocaleDateString('pt-BR')}. Você pode reenviar até a coordenação aprovar.</span>
            </div>
          )}
          {atual?.comentario && <p className="msg info"><b>Coordenação:</b> {atual.comentario}</p>}
          <label>
            Escreva aqui
            <textarea rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Atividades realizadas, atendimentos, oficinas, dificuldades…" disabled={atual?.status === 'aprovado'} />
          </label>
          <label className="file">
            <input type="file" accept={TIPOS} onChange={(e) => setArquivo(e.target.files?.[0] || null)} disabled={atual?.status === 'aprovado'} />
            <Icon name="upload" />
            <span>{arquivo ? arquivo.name : atual?.arquivo_nome ? `Trocar arquivo (${atual.arquivo_nome})` : 'Anexar arquivo (PDF, Word, imagem · até 10 MB)'}</span>
          </label>
          {msg && <p className={`msg ${msg.tipo}`}>{msg.texto}</p>}
          <button className="btn big primary" disabled={enviando || atual?.status === 'aprovado'}>
            {enviando ? 'Enviando…' : atual?.status === 'aprovado' ? 'Relatório aprovado' : atual ? 'Atualizar relatório' : 'Enviar relatório'}
          </button>
        </form>

        <div className="sec-head"><h2>Enviados</h2></div>
        <div className="card list">
          {lista.length === 0 && <Empty>Você ainda não enviou relatórios.</Empty>}
          {lista.map((r) => (
            <div key={r.id} className="li">
              <div>
                <b>{nomeMes(r.mes)}</b>
                <small className="muted block">
                  {r.texto ? 'Texto' : ''}{r.texto && r.arquivo_nome ? ' + ' : ''}{r.arquivo_nome ? 'arquivo' : ''}
                </small>
              </div>
              <div className="li-end">
                {r.arquivo_path && (
                  <button className="icon-btn" onClick={() => abrirArquivo(r.arquivo_path!)} aria-label="Abrir arquivo"><Icon name="doc" size={20} /></button>
                )}
                <StatusChip status={r.status} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
