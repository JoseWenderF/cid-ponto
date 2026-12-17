import { supabase, type Profile } from '../lib/supabase'
import { Avatar, Icon } from '../components/ui'

export function Conta({ perfil }: { perfil: Profile }) {
  return (
    <>
      <header className="band">
        <div className="band-row">
          <div>
            <p className="band-kicker">Sua conta</p>
            <h1>{perfil.nome}</h1>
          </div>
          <Avatar nome={perfil.nome} size={52} />
        </div>
      </header>
      <section className="pad">
        <div className="card list">
          <div className="li"><span className="muted">Perfil</span><b>{perfil.role === 'coordenador' ? 'Coordenação' : 'Monitor'}</b></div>
          <div className="li"><span className="muted">E-mail</span><b>{perfil.email}</b></div>
          {perfil.matricula && <div className="li"><span className="muted">Matrícula</span><b>{perfil.matricula}</b></div>}
          {perfil.curso && <div className="li"><span className="muted">Curso</span><b>{perfil.curso}</b></div>}
        </div>
        <button className="btn big outline" onClick={() => supabase.auth.signOut()}>
          <Icon name="out" /> Sair da conta
        </button>
        <p className="hint center">CID · Centro de Inclusão Digital · UFAL</p>
      </section>
    </>
  )
}
