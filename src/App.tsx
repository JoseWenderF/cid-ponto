import { useEffect, useState, useCallback } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, configured, type Profile } from './lib/supabase'
import Login from './pages/Login'
import { MonitorHome, MonitorRelatorios } from './pages/Monitor'
import { CoordPainel, CoordRelatorios, CoordConfig } from './pages/Coord'
import { Conta } from './pages/Conta'
import { Icon, Logo, Spinner } from './components/ui'

type Tab = 'inicio' | 'relatorios' | 'config' | 'conta'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [pronto, setPronto] = useState(false)
  const [perfil, setPerfil] = useState<Profile | null>(null)
  const [erroPerfil, setErroPerfil] = useState('')
  const [tab, setTab] = useState<Tab>('inicio')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setPronto(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const uid = session?.user.id
  const carregarPerfil = useCallback(async () => {
    if (!uid) return setPerfil(null)
    setErroPerfil('')
    // o perfil é criado por gatilho no cadastro; tenta algumas vezes por segurança
    for (let i = 0; i < 4; i++) {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
      if (error) return setErroPerfil(error.message)
      if (data) return setPerfil(data as Profile)
      await new Promise((r) => setTimeout(r, 700))
    }
    setErroPerfil('Não encontramos seu perfil. Fale com a coordenação.')
  }, [uid])

  useEffect(() => {
    setTab('inicio')
    carregarPerfil()
  }, [carregarPerfil])

  if (!configured)
    return (
      <div className="center-page">
        <Logo size={48} color="#0f2a47" />
        <p>Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para usar o app.</p>
      </div>
    )
  if (!pronto) return <div className="center-page"><Spinner /></div>
  if (!session) return <Login />
  if (!perfil)
    return (
      <div className="center-page">
        {erroPerfil ? (
          <>
            <p>{erroPerfil}</p>
            <button className="btn" onClick={() => supabase.auth.signOut()}>Sair</button>
          </>
        ) : (
          <Spinner />
        )}
      </div>
    )

  const coord = perfil.role === 'coordenador'
  const itens: { id: Tab; label: string; icon: string }[] = coord
    ? [
        { id: 'inicio', label: 'Painel', icon: 'users' },
        { id: 'relatorios', label: 'Relatórios', icon: 'doc' },
        { id: 'config', label: 'Local', icon: 'pin' },
        { id: 'conta', label: 'Conta', icon: 'user' },
      ]
    : [
        { id: 'inicio', label: 'Ponto', icon: 'home' },
        { id: 'relatorios', label: 'Relatórios', icon: 'doc' },
        { id: 'conta', label: 'Conta', icon: 'user' },
      ]

  return (
    <div className={coord ? 'shell wide' : 'shell'}>
      <nav className="nav">
        <div className="nav-brand">
          <Logo size={26} color="#fff" />
          <span>CID</span>
        </div>
        {itens.map((i) => (
          <button key={i.id} className={tab === i.id ? 'on' : ''} onClick={() => setTab(i.id)} aria-current={tab === i.id}>
            <Icon name={i.icon} />
            <span>{i.label}</span>
          </button>
        ))}
      </nav>
      <main className="main">
        {tab === 'inicio' && (coord ? <CoordPainel perfil={perfil} /> : <MonitorHome perfil={perfil} />)}
        {tab === 'relatorios' && (coord ? <CoordRelatorios /> : <MonitorRelatorios perfil={perfil} />)}
        {tab === 'config' && coord && <CoordConfig />}
        {tab === 'conta' && <Conta perfil={perfil} />}
      </main>
    </div>
  )
}
