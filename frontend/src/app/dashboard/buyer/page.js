"use client";

import { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import Link from 'next/link';

export default function BuyerDashboard() {
  const { fetchApi, user, loading: authLoading } = useAuth();
  const [bids, setBids] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading || !user) return;
    
    const loadBids = async () => {
      try {
        const data = await fetchApi('/bids/my');
        setBids(data.data.bids || []);
      } catch (err) {
        console.error('Error cargando pujas:', err);
      } finally {
        setLoading(false);
      }
    };
    
    loadBids();
  }, [fetchApi, user, authLoading]);

  if (authLoading) return <div className="container flex-center" style={{ minHeight: '60vh' }}>Cargando...</div>;
  if (!user) return <div className="container" style={{ padding: '4rem 0' }}>No estás autenticado.</div>;

  return (
    <div className="container" style={{ padding: '4rem 0' }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '2rem' }}>Dashboard del Comprador</h1>
      
      <section className="glass" style={{ padding: '2rem', borderRadius: 'var(--radius)' }}>
        <h2 style={{ marginBottom: '1.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>Mis Pujas Recientes</h2>
        
        {loading ? (
          <div>Cargando...</div>
        ) : bids.length === 0 ? (
          <div style={{ color: 'var(--muted-foreground)' }}>No has realizado ninguna puja aún.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '1rem' }}>Subasta</th>
                  <th style={{ padding: '1rem' }}>Estado</th>
                  <th style={{ padding: '1rem' }}>Mi Puja</th>
                  <th style={{ padding: '1rem' }}>Precio Actual</th>
                  <th style={{ padding: '1rem' }}>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {bids.map((bid) => (
                  <tr key={bid._id} style={{ borderBottom: '1px solid var(--border)', transition: 'background-color 0.2s' }}>
                    <td style={{ padding: '1rem' }}>
                      {bid.auctionId ? (
                        <Link href={`/auction/${bid.auctionId._id}`} style={{ color: 'var(--primary)', fontWeight: '500' }}>
                          {bid.auctionId.title}
                        </Link>
                      ) : 'Subasta Eliminada'}
                    </td>
                    <td style={{ padding: '1rem' }}>
                      <span style={{ textTransform: 'capitalize' }}>
                        {bid.auctionId?.status || '-'}
                      </span>
                    </td>
                    <td style={{ padding: '1rem', fontWeight: '600' }}>${bid.amount}</td>
                    <td style={{ padding: '1rem' }}>${bid.auctionId?.currentPrice || bid.auctionId?.startingPrice || '-'}</td>
                    <td style={{ padding: '1rem', color: 'var(--muted-foreground)' }}>
                      {new Date(bid.createdAt).toLocaleString()}
                    </td>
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
