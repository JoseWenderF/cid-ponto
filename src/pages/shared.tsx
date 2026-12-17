import { useState } from 'react'
import { supabase, errMsg, type Profile, type Relatorio } from '../lib/supabase'
import { nomeMes } from '../lib/utils'
import { Icon, Modal } from '../components/ui'

const rotulos = { enviado: 'Enviado', aprovado: 'Aprovado', ajustes: 'Pedir ajustes' } as const

export function StatusChip({ status }: { status: Relatorio['status'] | 'pendente' }) {
  const t = status === 'pendente' ? 'Pendente' : status === 'ajustes' ? 'Ajustes' : rotulos[status]
  return <span className={`chip ${status}`}>{t}</span>
}

export async function abrirArquivo(path: string) {
  // abre a aba antes do await para não ser bloqueada no celular
  const w = window.open('', '_blank')
  const { data, error } = await supabase.storage.from('relatorios').createSignedUrl(path, 600)
  if (error || !data) {
    w?.close()
    return
  }
  if (w) w.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

export function RelatorioModal({ rel, monitor, onClose, onSalvo }: { rel: Relatorio; monitor?: Profile; onClose: () => void; onSalvo: () => void }) {
  const [comentario, setComentario] = useState(rel.comentario || '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function definir(status: Relatorio['status']) {
    setSalvando(true)
    setErro('')
    const { error } = await supabase.from('relatorios').update({ status, comentario: comentario.trim() || null }).eq('id', rel.id)
    setSalvando(false)
    if (error) return setErro(errMsg(error))
    onSalvo()
    onClose()
  }

  return (
    <Modal title={`Relatório · ${nomeMes(rel.mes)}`} onClose={onClose}>
      {monitor && <p className="muted">{monitor.nome} · enviado em {new Date(rel.enviado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>}
      <p><StatusChip status={rel.status} /></p>
      {rel.texto ? <div className="rel-texto">{rel.texto}</div> : <p className="muted">Sem texto digitado.</p>}
      {rel.arquivo_path && (
        <button className="btn outline" onClick={() => abrirArquivo(rel.arquivo_path!)}>
          <Icon name="doc" /> Abrir {rel.arquivo_nome || 'arquivo'}
        </button>
      )}
      <label>
        Comentário para o monitor (opcional)
        <textarea rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} />
      </label>
      {erro && <p className="msg err">{erro}</p>}
      <div className="row2">
        <button className="btn outline" disabled={salvando} onClick={() => definir('ajustes')}>Pedir ajustes</button>
        <button className="btn primary" disabled={salvando} onClick={() => definir('aprovado')}><Icon name="check" /> Aprovar</button>
      </div>
    </Modal>
  )
}
