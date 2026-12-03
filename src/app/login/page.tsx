'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { login } from '@/services/authActions';
import { createClient } from '@/lib/supabase/client';

function LoginContent() {
    const searchParams = useSearchParams();
    const [mode, setMode] = useState<'login' | 'forgot'>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    useEffect(() => {
        const urlError = searchParams.get('error');
        if (urlError === 'recovery_failed') {
            setError('El enlace de recuperación no es válido, ha caducado o se abrió en otro navegador. Solicita uno nuevo.');
        } else if (urlError === 'config_error') {
            setError('Error de configuración de autenticación en el servidor.');
        }
    }, [searchParams]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setSuccessMessage(null);

        const formData = new FormData();
        formData.append('email', email);
        formData.append('password', password);

        const result = await login(formData);

        // El server action internamente redirige ('redirect('/')') si tiene éxito,
        // y esta ejecución no continuará. Si llega aquí y hay error:
        if (result?.error) {
            setError(result.error);
            setLoading(false);
        }
    };

    const handleForgotPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setSuccessMessage(null);

        try {
            const supabase = createClient();
            const redirectTo = `${window.location.origin}/auth/callback`;

            const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
                redirectTo,
            });

            if (resetError) {
                setError(resetError.message);
            } else {
                setSuccessMessage(
                    'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña. Ábrelo en este mismo navegador y revisa también la carpeta de spam.'
                );
            }
        } catch (err) {
            setError((err as Error).message || 'Error al enviar el correo de recuperación.');
        } finally {
            setLoading(false);
        }
    };

    const switchMode = (nextMode: 'login' | 'forgot') => {
        setMode(nextMode);
        setError(null);
        setSuccessMessage(null);
    };

    return (
        <div style={containerStyle}>
            <div style={cardStyle}>
                <h1 style={titleStyle}>Titan Club</h1>
                <p style={subtitleStyle}>
                    {mode === 'login'
                        ? 'Inicia sesión para entrenar'
                        : 'Te enviaremos un enlace seguro a tu correo para restablecer tu contraseña'}
                </p>

                {mode === 'login' ? (
                    <form onSubmit={handleLogin} style={formStyle}>
                        <div style={inputGroupStyle}>
                            <label style={labelStyle}>Email</label>
                            <input
                                type="email"
                                name="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                style={inputStyle}
                                placeholder="tu@email.com"
                            />
                        </div>
                        <div style={inputGroupStyle}>
                            <label style={labelStyle}>Contraseña</label>
                            <input
                                type="password"
                                name="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                style={inputStyle}
                                placeholder="••••••••"
                            />
                        </div>

                        {error && <p style={errorStyle}>{error}</p>}

                        <button type="submit" disabled={loading} style={buttonStyle}>
                            {loading ? 'Cargando...' : 'Entrar'}
                        </button>

                        <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            style={linkButtonStyle}
                        >
                            ¿Olvidaste tu contraseña?
                        </button>
                    </form>
                ) : (
                    <form onSubmit={handleForgotPassword} style={formStyle}>
                        <div style={inputGroupStyle}>
                            <label style={labelStyle}>Email</label>
                            <input
                                type="email"
                                name="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                style={inputStyle}
                                placeholder="tu@email.com"
                            />
                        </div>

                        {error && <p style={errorStyle}>{error}</p>}
                        {successMessage && <p style={successStyle}>{successMessage}</p>}

                        <button type="submit" disabled={loading} style={buttonStyle}>
                            {loading ? 'Enviando...' : 'Enviar enlace de recuperación'}
                        </button>

                        <button
                            type="button"
                            onClick={() => switchMode('login')}
                            style={linkButtonStyle}
                        >
                            Volver a iniciar sesión
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={<div style={containerStyle} />}>
            <LoginContent />
        </Suspense>
    );
}

const containerStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: '100vh',
    backgroundColor: '#0a0a0a',
    color: '#fff',
    fontFamily: 'sans-serif'
};

const cardStyle: React.CSSProperties = {
    width: '100%',
    maxWidth: '400px',
    padding: '2.5rem',
    borderRadius: '16px',
    backgroundColor: '#111',
    border: '1px solid #222',
    boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
};

const titleStyle: React.CSSProperties = {
    fontSize: '2rem',
    textAlign: 'center',
    marginBottom: '0.5rem',
    background: 'linear-gradient(45deg, #ff4d4d, #f9cb28)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    fontWeight: '800'
};

const subtitleStyle: React.CSSProperties = {
    textAlign: 'center',
    color: '#666',
    marginBottom: '2rem',
    fontSize: '0.95rem'
};

const formStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.5rem'
};

const inputGroupStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem'
};

const labelStyle: React.CSSProperties = {
    fontSize: '0.9rem',
    color: '#888'
};

const inputStyle: React.CSSProperties = {
    padding: '0.8rem 1rem',
    borderRadius: '8px',
    backgroundColor: '#000',
    border: '1px solid #333',
    color: '#fff',
    fontSize: '1rem'
};

const buttonStyle: React.CSSProperties = {
    padding: '1rem',
    borderRadius: '8px',
    backgroundColor: '#ff4d4d',
    color: '#fff',
    border: 'none',
    fontSize: '1rem',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'opacity 0.2s',
    marginTop: '0.5rem'
};

const linkButtonStyle: React.CSSProperties = {
    background: 'none',
    border: 'none',
    color: '#aaa',
    fontSize: '0.9rem',
    cursor: 'pointer',
    textDecoration: 'underline',
    padding: '0.25rem',
    alignSelf: 'center'
};

const errorStyle: React.CSSProperties = {
    color: '#ff4d4d',
    fontSize: '0.85rem',
    textAlign: 'center',
    margin: 0
};

const successStyle: React.CSSProperties = {
    color: '#4ade80',
    fontSize: '0.85rem',
    textAlign: 'center',
    margin: 0,
    lineHeight: 1.4
};
