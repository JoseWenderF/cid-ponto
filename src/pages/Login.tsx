import { useState, type FormEvent } from 'react'
import { supabase, errMsg } from '../lib/supabase'
import { Logo } from '../components/ui'

export default function Login() {
  const [modo, setModo] = useState<'entrar' | 'cadastrar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [nome, setNome] = useState('')
  const [matricula, setMatricula] = useState('')
  const [curso, setCurso] = useState('')
  const [erro, setErro] = useState('')
  const [info, setInfo] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setInfo('')
    setCarregando(true)
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
        if (error) throw error
      } else {
        if (!nome.trim()) throw new Error('Informe seu nome.')
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: senha,
          options: { data: { nome: nome.trim(), matricula: matricula.trim(), curso: curso.trim() } },
        })
        if (error) throw error
        if (!data.session) setInfo('Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.')
      }
    } catch (err) {
      setErro(errMsg(err))
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="login">
      <div className="login-hero">
        <Logo size={56} color="#fff" />
        <h1>Centro de Inclusão Digital</h1>
        <p>Registro de presença e relatórios dos monitores · UFAL</p>
      </div>
      <form className="card login-card" onSubmit={enviar}>
        <div className="seg">
          <button type="button" className={modo === 'entrar' ? 'on' : ''} onClick={() => setModo('entrar')}>
            Entrar
          </button>
          <button type="button" className={modo === 'cadastrar' ? 'on' : ''} onClick={() => setModo('cadastrar')}>
            Criar conta
          </button>
        </div>
        {modo === 'cadastrar' && (
          <>
            <label>
              Nome completo
              <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required />
            </label>
            <div className="row2">
              <label>
                Matrícula
                <input value={matricula} onChange={(e) => setMatricula(e.target.value)} inputMode="numeric" />
              </label>
              <label>
                Curso
                <input value={curso} onChange={(e) => setCurso(e.target.value)} />
              </label>
            </div>
          </>
        )}
        <label>
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label>
          Senha
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            minLength={6}
            required
          />
        </label>
        {erro && <p className="msg err">{erro}</p>}
        {info && <p className="msg ok">{info}</p>}
        <button className="btn primary big" disabled={carregando}>
          {carregando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar minha conta'}
        </button>
        {modo === 'cadastrar' && (
          <p className="hint">Contas novas entram como monitor. A coordenação pode promover um perfil a coordenador.</p>
        )}
      </form>
    </div>
  )
}
