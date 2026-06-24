"use client";

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { Loader2 } from 'lucide-react';

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [error, setError] = useState('');

  useEffect(() => {
    const token = searchParams.get('token');
    const err = searchParams.get('error');

    if (token) {
      login(token);
      router.push('/dashboard/buyer'); // Redirigir al dashboard por defecto
    } else if (err) {
      setError('Hubo un error en la autenticación con Google.');
    } else {
      setError('Token no encontrado en la URL.');
    }
  }, [searchParams, login, router]);

  if (error) {
    return (
      <div className="container flex-center" style={{ minHeight: '60vh', flexDirection: 'column', gap: '1rem' }}>
        <h1 style={{ color: 'var(--danger)' }}>Error de Autenticación</h1>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={() => router.push('/')}>Volver al inicio</button>
      </div>
    );
  }

  return (
    <div className="container flex-center" style={{ minHeight: '60vh', flexDirection: 'column', gap: '1rem' }}>
      <Loader2 size={48} className="spin" style={{ color: 'var(--primary)' }} />
      <h2>Autenticando...</h2>
    </div>
  );
}

export default function AuthCallback() {
  return (
    <Suspense fallback={<div className="container flex-center" style={{ minHeight: '60vh' }}>Cargando...</div>}>
      <CallbackContent />
    </Suspense>
  );
}
