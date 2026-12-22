'use client';

import { useEffect, useState } from 'react';
import AuthShell from '../../components/AuthShell';
import AtlasGorilla3D from '../../components/auth/AtlasGorilla3D';

function safeDestination() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/';
}

const Icon = ({ children }) => <span className="simple-icon" aria-hidden="true">{children}</span>;
const Activity = () => <Icon>⌁</Icon>;
const ArrowRight = () => <Icon>›</Icon>;
const LockKeyhole = () => <Icon>◆</Icon>;
const UserIcon = () => <Icon>○</Icon>;

export default function LoginPage() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/dashboard').then(async (response) => {
      if (!response.ok) return;
      const data = await response.json();
      if (active) window.location.replace(data.currentUser?.financialAccess?.blocked || data.currentUser?.financialAccess?.restricted ? '/billing' : safeDestination());
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const username = String(form.get('username')).trim();
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: form.get('password'), rememberMe: form.get('rememberMe') === 'on' }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Não foi possível entrar.');
      window.location.href = body.access?.blocked || body.access?.restricted ? '/billing' : safeDestination();
    } catch (loginError) {
      setError(loginError.message);
      setLoading(false);
    }
  }

  return <AuthShell showcase={<AtlasGorilla3D />}>
    <section className="login-card">
      <p className="eyebrow">ÁREA RESTRITA</p>
      <h1>Bem-vindo de volta</h1>
      <p className="login-copy">Entre para acessar as fichas de treino da sua academia.</p>
      <form onSubmit={handleSubmit} autoComplete="on">
        <label><span>Usuário</span><div className="login-input"><UserIcon /><input name="username" type="text" required minLength="3" maxLength="30" autoComplete="username" placeholder="seu_usuario" /></div></label>
        <label><span>Senha</span><div className="login-input"><LockKeyhole /><input name="password" type={showPassword ? "text" : "password"} required autoComplete="current-password" placeholder="Sua senha" /><button type="button" className="password-visibility" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? "Ocultar" : "Mostrar"}</button></div></label>
        <label className="remember-login"><input name="rememberMe" type="checkbox" defaultChecked /> <span>Manter conectado por 30 dias</span></label>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="primary-button" disabled={loading}>{loading ? 'Entrando...' : 'Entrar'}<ArrowRight /></button>
      </form>
      <div className="login-links"><a href="/forgot-password">Preciso redefinir minha senha</a><a href="/register">Criar conta de aluno</a></div>
    </section>
    <div className="auth-privacy"><a href="/privacy">Privacidade</a></div>
  </AuthShell>;
}
