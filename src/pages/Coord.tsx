import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, errMsg, type Config, type HorasPagas, type Ponto, type Profile, type Relatorio } from '../lib/supabase'
import {
  diaLocal, distanciaM, duracaoMs, fmtData, fmtHora, fmtHoras, horasFechadas, limitesMes, nomeMes, pegarLocalizacao, ultimosMeses,
} from '../lib/utils'
import { Avatar, Empty, Icon, Modal, Spinner } from '../components/ui'
import { RelatorioModal, StatusChip } from './shared'

// Maceió não tem horário de verão: UTC-3 fixo
const paraInput = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 16)
const deInput = (v: string) => new Date(`${v}:00-03:00`).toISOString()

interface Dados {
  monitores: Profile[]
  pontos: Ponto[]
  abertos: Ponto[]
  pagas: HorasPagas[]
  rels: Relatorio[]
}

function useDados(mes: string) {
  const [dados, setDados] = useState<Dados | null>(null)
  const carregar = useCallback(async () => {
    const [ini, fim] = limitesMes(mes)
    const [m, p, a, h, r] = await Promise.all([
      supabase.from('profiles').select('*').order('nome'),
      supabase.from('pontos').select('*').gte('entrada', ini).lt('entrada', fim).order('entrada', { ascending: false }),
      supabase.from('pontos').select('*').is('saida', null).order('entrada'),
      supabase.from('horas_pagas').select('*').eq('mes', mes),
      supabase.from('relatorios').select('*').eq('mes', mes),
    ])
    setDados({
      monitores: ((m.data as Profile[]) || []).filter((x) => x.role === 'monitor'),
      pontos: (p.data as Ponto[]) || [],
      abertos: (a.data as Ponto[]) || [],
      pagas: (h.data as HorasPagas[]) || [],
      rels: (r.data as Relatorio[]) || [],
    })
  }, [mes])
  useEffect(() => { setDados(null); carregar() }, [carregar])
  return { dados, carregar }
}

function SeletorMes({ mes, setMes }: { mes: string; setMes: (m: string) => void }) {
  return (
    <select className="band-select" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">
      {ultimosMeses(12).map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
    </select>
  )
}

export function CoordPainel({ perfil }: { perfil: Profile }) {
  const [mes, setMes] = useState(ultimosMeses(1)[0]!)
  const { dados, carregar } = useDados(mes)
  const [sel, setSel] = useState<Profile | null>(null)
  const [fechar, setFechar] = useState<Ponto | null>(null)

  if (sel && dados)
    return <MonitorDetalhe monitor={sel} mes={mes} setMes={setMes} dados={dados} recarregar={carregar} voltar={() => setSel(null)} coordId={perfil.id} />

  const nome = (id: string) => dados?.monitores.find((m) => m.id === id)?.nome || '—'
  const totalHoras = dados ? horasFechadas(dados.pontos) : 0

  return (
    <>
      <header className="band">
        <div className="band-row">
          <div>
            <p className="band-kicker">Coordenação do CID</p>
            <h1>Acompanhamento dos monitores</h1>
          </div>
          <SeletorMes mes={mes} setMes={setMes} />
        </div>
      </header>
      <section className="pad overlap">
        {!dados ? <div className="card"><Spinner /></div> : (
          <>
            <div className="stats four">
              <div className="stat"><b>{dados.monitores.length}</b><span>monitores cadastrados</span></div>
              <div className="stat accent"><b>{dados.abertos.length}</b><span>em serviço agora</span></div>
              <div className="stat"><b>{fmtHoras(totalHoras)}</b><span>registradas no mês</span></div>
              <div className="stat"><b>{dados.rels.length}/{dados.monitores.length}</b><span>relatórios recebidos</span></div>
            </div>

            {dados.abertos.length > 0 && (
              <>
                <div className="sec-head"><h2>Pontos abertos</h2><span className="muted">feche se o monitor esqueceu</span></div>
                <div className="card list">
                  {dados.abertos.map((p) => {
                    const velho = Date.now() - new Date(p.entrada).getTime() > 10 * 3_600_000
                    return (
                      <div key={p.id} className="li">
                        <div className="li-main">
                          <Avatar nome={nome(p.monitor_id)} size={38} />
                          <div>
                            <b>{nome(p.monitor_id)}</b>
                            <small className={velho ? 'warn block' : 'muted block'}>
                              {velho && <Icon name="alert" size={14} />} Entrou {fmtData(p.entrada)} às {fmtHora(p.entrada)} · {fmtHoras(duracaoMs(p) / 3_600_000)}
                            </small>
                          </div>
                        </div>
                        <button className="btn small primary" onClick={() => setFechar(p)}>Fechar ponto</button>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            <div className="sec-head"><h2>Monitores</h2><span className="muted">{nomeMes(mes)}</span></div>
            <div className="card list">
              {dados.monitores.length === 0 && <Empty>Nenhum monitor cadastrado ainda. Peça para criarem a conta em “Criar conta”.</Empty>}
              {dados.monitores.map((m) => {
                const hs = horasFechadas(dados.pontos.filter((p) => p.monitor_id === m.id))
                const pg = dados.pagas.find((x) => x.monitor_id === m.id)
                const rel = dados.rels.find((x) => x.monitor_id === m.id)
                const on = dados.abertos.some((x) => x.monitor_id === m.id)
                return (
                  <button key={m.id} className="li click" onClick={() => setSel(m)}>
                    <div className="li-main">
                      <span className="av-wrap"><Avatar nome={m.nome} size={40} />{on && <i className="online" />}</span>
                      <div>
                        <b>{m.nome}</b>
                        <small className="muted block">{m.curso || m.email}</small>
                      </div>
                    </div>
                    <div className="li-end">
                      <div className="hrs">
                        <b>{pg ? fmtHoras(Number(pg.horas)) : fmtHoras(hs)}</b>
                        <small className="muted">{pg ? `pagas · ${fmtHoras(hs)} reg.` : 'registradas'}</small>
                      </div>
                      <StatusChip status={rel?.status || 'pendente'} />
                      <Icon name="right" size={18} />
                    </div>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </section>
      {fechar && <PontoModal ponto={fechar} fechando coordId={perfil.id} onClose={() => setFechar(null)} onSalvo={carregar} nome={nome(fechar.monitor_id)} />}
    </>
  )
}

function PontoModal({ ponto, fechando, coordId, nome, onClose, onSalvo }: { ponto: Ponto; fechando?: boolean; coordId: string; nome: string; onClose: () => void; onSalvo: () => void }) {
  const [entrada, setEntrada] = useState(paraInput(ponto.entrada))
  const [saida, setSaida] = useState(ponto.saida ? paraInput(ponto.saida) : paraInput(new Date().toISOString()))
  const [obs, setObs] = useState(ponto.observacao || (fechando ? 'Fechado pela coordenação (monitor esqueceu)' : ''))
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const ent = deInput(entrada)
    const sai = deInput(saida)
    if (sai <= ent) return setErro('A saída precisa ser depois da entrada.')
    setSalvando(true)
    const { error } = await supabase.from('pontos').update({ entrada: ent, saida: sai, observacao: obs.trim() || null, fechado_por: coordId }).eq('id', ponto.id)
    setSalvando(false)
    if (error) return setErro(errMsg(error))
    onSalvo()
    onClose()
  }

  return (
    <Modal title={fechando ? 'Fechar ponto' : 'Ajustar ponto'} onClose={onClose}>
      <form className="form" onSubmit={salvar}>
        <p className="muted">{nome}</p>
        <div className="row2">
          <label>Entrada<input type="datetime-local" value={entrada} onChange={(e) => setEntrada(e.target.value)} required /></label>
          <label>Saída<input type="datetime-local" value={saida} onChange={(e) => setSaida(e.target.value)} required /></label>
        </div>
        <label>Observação<input value={obs} onChange={(e) => setObs(e.target.value)} /></label>
        {erro && <p className="msg err">{erro}</p>}
        <button className="btn big primary" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </form>
    </Modal>
  )
}

function HorasModal({ monitor, mes, registradas, atual, coordId, onClose, onSalvo }: { monitor: Profile; mes: string; registradas: number; atual?: HorasPagas; coordId: string; onClose: () => void; onSalvo: () => void }) {
  const [horas, setHoras] = useState(String(atual ? Number(atual.horas) : Math.round(registradas * 100) / 100))
  const [obs, setObs] = useState(atual?.observacao || '')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const n = Number(horas.replace(',', '.'))
    if (!Number.isFinite(n) || n < 0) return setErro('Informe um número de horas válido.')
    setSalvando(true)
    const { error } = await supabase.from('horas_pagas').upsert({ monitor_id: monitor.id, mes, horas: n, observacao: obs.trim() || null, editado_por: coordId, editado_em: new Date().toISOString() })
    setSalvando(false)
    if (error) return setErro(errMsg(error))
    onSalvo()
    onClose()
  }
  async function remover() {
    setSalvando(true)
    await supabase.from('horas_pagas').delete().eq('monitor_id', monitor.id).eq('mes', mes)
    setSalvando(false)
    onSalvo()
    onClose()
  }

  return (
    <Modal title={`Horas pagas · ${nomeMes(mes)}`} onClose={onClose}>
      <form className="form" onSubmit={salvar}>
        <p className="muted">{monitor.nome} registrou <b>{fmtHoras(registradas)}</b> em pontos fechados neste mês.</p>
        <label>Horas pagas<input inputMode="decimal" value={horas} onChange={(e) => setHoras(e.target.value)} required /></label>
        <label>Motivo do ajuste (opcional)<input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: abono por evento externo" /></label>
        {erro && <p className="msg err">{erro}</p>}
        <button className="btn big primary" disabled={salvando}>Salvar horas pagas</button>
        {atual && <button type="button" className="btn outline" onClick={remover} disabled={salvando}>Voltar a usar as horas registradas</button>}
      </form>
    </Modal>
  )
}

function MonitorDetalhe({ monitor, mes, setMes, dados, recarregar, voltar, coordId }: { monitor: Profile; mes: string; setMes: (m: string) => void; dados: Dados; recarregar: () => void; voltar: () => void; coordId: string }) {
  const [editPonto, setEditPonto] = useState<Ponto | null>(null)
  const [editHoras, setEditHoras] = useState(false)
  const [verRel, setVerRel] = useState(false)
  const pontos = dados.pontos.filter((p) => p.monitor_id === monitor.id)
  const aberto = dados.abertos.find((p) => p.monitor_id === monitor.id)
  const lista = aberto && !pontos.some((p) => p.id === aberto.id) ? [aberto, ...pontos] : pontos
  const hs = horasFechadas(pontos)
  const pg = dados.pagas.find((x) => x.monitor_id === monitor.id)
  const rel = dados.rels.find((x) => x.monitor_id === monitor.id)
  const dias = new Set(pontos.map((p) => diaLocal(p.entrada))).size

  return (
    <>
      <header className="band">
        <button className="back" onClick={voltar}><Icon name="back" size={18} /> Monitores</button>
        <div className="band-row">
          <div className="li-main">
            <Avatar nome={monitor.nome} size={52} />
            <div>
              <h1>{monitor.nome}</h1>
              <p className="band-kicker">{[monitor.curso, monitor.matricula && `Mat. ${monitor.matricula}`, monitor.email].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <SeletorMes mes={mes} setMes={setMes} />
        </div>
      </header>
      <section className="pad overlap">
        <div className="stats four">
          <div className="stat"><b>{fmtHoras(hs)}</b><span>registradas</span></div>
          <button className="stat accent click" onClick={() => setEditHoras(true)}>
            <b>{fmtHoras(pg ? Number(pg.horas) : hs)} <Icon name="edit" size={16} /></b>
            <span>{pg ? 'pagas (ajustado)' : 'pagas · toque para ajustar'}</span>
          </button>
          <div className="stat"><b>{dias}</b><span>dias de presença</span></div>
          <button className="stat click" onClick={() => rel && setVerRel(true)} disabled={!rel}>
            <b><StatusChip status={rel?.status || 'pendente'} /></b>
            <span>{rel ? 'relatório · toque para ler' : 'relatório não enviado'}</span>
          </button>
        </div>
        {pg?.observacao && <p className="msg info">Ajuste de horas: {pg.observacao}</p>}

        <div className="sec-head"><h2>Registros de ponto</h2><span className="muted">{nomeMes(mes)}</span></div>
        <div className="card list">
          {lista.length === 0 && <Empty>Nenhum ponto neste mês.</Empty>}
          {lista.map((p) => (
            <div key={p.id} className="li">
              <div>
                <b>{fmtData(p.entrada)} · {fmtHora(p.entrada)} – {p.saida ? fmtHora(p.saida) : <span className="live-txt">em aberto</span>}</b>
                <small className="muted block">
                  {fmtHoras(duracaoMs(p) / 3_600_000)}
                  {p.entrada_dist_m != null ? ` · ${p.entrada_dist_m} m do CID` : ''}
                  {p.fechado_por ? ' · ajustado pela coordenação' : ''}
                  {p.observacao ? ` · ${p.observacao}` : ''}
                </small>
              </div>
              <button className={p.saida ? 'btn small outline' : 'btn small primary'} onClick={() => setEditPonto(p)}>
                {p.saida ? 'Ajustar' : 'Fechar ponto'}
              </button>
            </div>
          ))}
        </div>
      </section>
      {editPonto && <PontoModal ponto={editPonto} fechando={!editPonto.saida} coordId={coordId} nome={monitor.nome} onClose={() => setEditPonto(null)} onSalvo={recarregar} />}
      {editHoras && <HorasModal monitor={monitor} mes={mes} registradas={hs} atual={pg} coordId={coordId} onClose={() => setEditHoras(false)} onSalvo={recarregar} />}
      {verRel && rel && <RelatorioModal rel={rel} monitor={monitor} onClose={() => setVerRel(false)} onSalvo={recarregar} />}
    </>
  )
}

export function CoordRelatorios() {
  const [mes, setMes] = useState(ultimosMeses(1)[0]!)
  const { dados, carregar } = useDados(mes)
  const [ver, setVer] = useState<Relatorio | null>(null)

  return (
    <>
      <header className="band">
        <div className="band-row">
          <div>
            <p className="band-kicker">Relatórios mensais</p>
            <h1>Entregas de {nomeMes(mes).toLowerCase()}</h1>
          </div>
          <SeletorMes mes={mes} setMes={setMes} />
        </div>
      </header>
      <section className="pad overlap">
        <div className="card list">
          {!dados && <Spinner />}
          {dados && dados.monitores.length === 0 && <Empty>Nenhum monitor cadastrado.</Empty>}
          {dados?.monitores.map((m) => {
            const r = dados.rels.find((x) => x.monitor_id === m.id)
            return (
              <button key={m.id} className="li click" onClick={() => r && setVer(r)} disabled={!r}>
                <div className="li-main">
                  <Avatar nome={m.nome} size={38} />
                  <div>
                    <b>{m.nome}</b>
                    <small className="muted block">
                      {r ? `Enviado em ${new Date(r.enviado_em).toLocaleDateString('pt-BR')}${r.arquivo_nome ? ' · com arquivo' : ''}` : 'Ainda não enviou'}
                    </small>
                  </div>
                </div>
                <StatusChip status={r?.status || 'pendente'} />
              </button>
            )
          })}
        </div>
      </section>
      {ver && dados && <RelatorioModal rel={ver} monitor={dados.monitores.find((m) => m.id === ver.monitor_id)} onClose={() => setVer(null)} onSalvo={carregar} />}
    </>
  )
}

export function CoordConfig() {
  const [c, setC] = useState<Config | null>(null)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [aqui, setAqui] = useState<{ lat: number; lng: number; acc: number } | null>(null)

  useEffect(() => {
    supabase.from('config').select('*').eq('id', 1).maybeSingle().then(({ data }) => setC(data as Config))
  }, [])

  async function usarAtual() {
    setMsg(null)
    try {
      const p = await pegarLocalizacao()
      setAqui({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) })
      setC((x) => x && { ...x, lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) })
      setMsg({ tipo: 'ok', texto: `Localização capturada (precisão de ~${Math.round(p.coords.accuracy)} m). Clique em salvar.` })
    } catch (e) {
      setMsg({ tipo: 'err', texto: errMsg(e) })
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!c) return
    setSalvando(true)
    const { error } = await supabase.from('config').update({ nome_local: c.nome_local, lat: c.lat, lng: c.lng, raio_m: c.raio_m, atualizado_em: new Date().toISOString() }).eq('id', 1)
    setSalvando(false)
    setMsg(error ? { tipo: 'err', texto: errMsg(error) } : { tipo: 'ok', texto: 'Local salvo! Os próximos pontos já usam esta área.' })
  }

  return (
    <>
      <header className="band">
        <p className="band-kicker">Configuração</p>
        <h1>Onde o ponto é aceito</h1>
      </header>
      <section className="pad overlap">
        {!c ? <div className="card"><Spinner /></div> : (
          <form className="card form" onSubmit={salvar}>
            <label>Nome do local<input value={c.nome_local} onChange={(e) => setC({ ...c, nome_local: e.target.value })} /></label>
            <div className="row2">
              <label>Latitude<input type="number" step="any" value={c.lat} onChange={(e) => setC({ ...c, lat: Number(e.target.value) })} required /></label>
              <label>Longitude<input type="number" step="any" value={c.lng} onChange={(e) => setC({ ...c, lng: Number(e.target.value) })} required /></label>
            </div>
            <label>
              Raio permitido: <b>{c.raio_m} m</b>
              <input type="range" min={30} max={1000} step={10} value={c.raio_m} onChange={(e) => setC({ ...c, raio_m: Number(e.target.value) })} />
            </label>
            <button type="button" className="btn outline" onClick={usarAtual}><Icon name="pin" /> Usar minha localização atual</button>
            {aqui && <p className="hint">Você está a {Math.round(distanciaM(aqui.lat, aqui.lng, c.lat, c.lng))} m do ponto salvo no formulário.</p>}
            <a className="hint link" href={`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=18/${c.lat}/${c.lng}`} target="_blank" rel="noreferrer">Conferir no mapa ↗</a>
            {msg && <p className={`msg ${msg.tipo}`}>{msg.texto}</p>}
            <button className="btn big primary" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar local'}</button>
            <p className="hint">Dica: para testar longe do CID, toque em “Usar minha localização atual” e salve. Depois volte ao endereço do CID.</p>
          </form>
        )}
      </section>
    </>
  )
}
