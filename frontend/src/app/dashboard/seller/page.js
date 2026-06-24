"use client";

import { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useRole } from '../../../context/RoleContext';
import Link from 'next/link';

export default function SellerDashboard() {
  const { fetchApi, user, loading: authLoading } = useAuth();
  const { activeRole } = useRole();
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading || !user || activeRole !== 'seller') return;
    
    const loadAuctions = async () => {
      try {
        const data = await fetchApi('/auctions/my/listings');
        setAuctions(data.data.auctions || []);
      } catch (err) {
        console.error('Error cargando mis subastas:', err);
      } finally {
        setLoading(false);
      }
    };
    
    loadAuctions();
  }, [fetchApi, user, authLoading, activeRole]);

  if (authLoading) return <div className="container flex-center" style={{ minHeight: '60vh' }}>Cargando...</div>;
  
  if (!user || activeRole !== 'seller') {
    return (
      <div className="container" style={{ padding: '4rem 0' }}>
        No tienes permisos de Subastador o no estás en el rol correcto.
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '4rem 0' }}>
      <div className="flex-between" style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2.5rem' }}>Dashboard del Subastador</h1>
        <button className="btn btn-primary" onClick={() => alert('Formulario de creación en construcción (fuera del alcance principal de la Fase 4)')}>
          + Nueva Subasta
        </button>
      </div>
      
      <section className="glass" style={{ padding: '2rem', borderRadius: 'var(--radius)' }}>
        <h2 style={{ marginBottom: '1.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>Mis Listados</h2>
        
        {loading ? (
          <div>Cargando...</div>
        ) : auctions.length === 0 ? (
          <div style={{ color: 'var(--muted-foreground)' }}>No tienes subastas creadas.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '1rem' }}>Título</th>
                  <th style={{ padding: '1rem' }}>Categoría</th>
                  <th style={{ padding: '1rem' }}>Estado</th>
                  <th style={{ padding: '1rem' }}>Precio Base</th>
                  <th style={{ padding: '1rem' }}>Pujas</th>
                  <th style={{ padding: '1rem' }}>Vistas</th>
                </tr>
              </thead>
              <tbody>
                {auctions.map((auction) => (
                  <tr key={auction._id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '1rem' }}>
                      <Link href={`/auction/${auction._id}`} style={{ color: 'var(--primary)', fontWeight: '500' }}>
                        {auction.title}
                      </Link>
                    </td>
                    <td style={{ padding: '1rem', textTransform: 'capitalize' }}>{auction.category}</td>
                    <td style={{ padding: '1rem' }}>
                      <span style={{ 
                        padding: '0.25rem 0.5rem', 
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        fontWeight: '600',
                        textTransform: 'uppercase',
                        background: auction.status === 'active' ? 'var(--success)' : 'var(--muted)',
                        color: auction.status === 'active' ? '#fff' : 'inherit'
                      }}>
                        {auction.status}
                      </span>
                    </td>
                    <td style={{ padding: '1rem' }}>${auction.startingPrice}</td>
                    <td style={{ padding: '1rem' }}>{auction.totalBids || 0}</td>
                    <td style={{ padding: '1rem' }}>{auction.viewCount || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
