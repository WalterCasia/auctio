"use client";

import { useEffect, useState, use } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useSocket } from '../../../context/SocketContext';
import { useRole } from '../../../context/RoleContext';
import styles from './Auction.module.css';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, CheckCircle, Info, Image as ImageIcon } from 'lucide-react';
import Link from 'next/link';

export default function LiveAuction({ params }) {
  // En Next.js 15+ los params son una promesa
  const resolvedParams = use(params);
  const auctionId = resolvedParams.id;
  
  const { fetchApi, user } = useAuth();
  const { activeRole } = useRole();
  const { socket } = useSocket();
  
  const [auction, setAuction] = useState(null);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [bidAmount, setBidAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [bidding, setBidding] = useState(false);
  const [alert, setAlert] = useState(null); // { type: 'error'|'success'|'info', message: string }
  const [history, setHistory] = useState([]);

  useEffect(() => {
    const loadAuction = async () => {
      try {
        const res = await fetchApi(`/auctions/${auctionId}`);
        const data = res.data;
        setAuction(data);
        setCurrentPrice(data.currentPrice || data.startingPrice);
        setBidAmount((data.currentPrice || data.startingPrice) + (data.bidIncrement || 1));
        
        // Cargar historial
        const histRes = await fetchApi(`/bids/history/${auctionId}`);
        setHistory(histRes.data.bids || []);
      } catch (err) {
        setAlert({ type: 'error', message: 'Error cargando subasta: ' + err.message });
      } finally {
        setLoading(false);
      }
    };
    
    loadAuction();
  }, [auctionId, fetchApi]);

  // Manejo de WebSockets
  useEffect(() => {
    if (!socket || !auctionId) return;

    // Unirse a la sala
    socket.emit('join:auction', { auctionId });

    const handleBidAccepted = (payload) => {
      // payload: { amount, bidderId, previousPrice, timestamp }
      setCurrentPrice(payload.amount);
      
      // Animar input al proximo valor minimo
      const inc = auction?.bidIncrement || 1;
      setBidAmount(payload.amount + inc);

      // Si fui yo quien pujo
      if (user && payload.bidderId === user._id) {
        setAlert({ type: 'success', message: `¡Tu puja de $${payload.amount} lidera!` });
      } else {
        setAlert({ type: 'info', message: `Nueva puja líder: $${payload.amount}` });
      }

      // Actualizar historial optimísticamente (simplificado)
      setHistory(prev => [{
        _id: Date.now().toString(),
        amount: payload.amount,
        bidderId: { _id: payload.bidderId, name: 'Usuario' },
        createdAt: payload.timestamp
      }, ...prev]);
    };

    const handleBidRejected = (payload) => {
      // payload: { reason, currentPrice, minimumRequired }
      if (payload.auctionId !== auctionId) return;
      
      setAlert({ 
        type: 'error', 
        message: `Puja rechazada: ${payload.reason}. Mínimo requerido: $${payload.minimumRequired}` 
      });
      setCurrentPrice(payload.currentPrice);
      setBidAmount(payload.minimumRequired);
      setBidding(false);
    };

    const handleAuctionEnded = (payload) => {
      if (payload.auctionId !== auctionId) return;
      setAuction(prev => ({ ...prev, status: 'ended' }));
      if (payload.winnerId === user?._id) {
        setAlert({ type: 'success', message: `¡Felicidades! Ganaste la subasta por $${payload.finalPrice}` });
      } else {
        setAlert({ type: 'info', message: `Subasta finalizada. Precio final: $${payload.finalPrice}` });
      }
    };

    socket.on('bid:accepted', handleBidAccepted);
    socket.on('bid:rejected', handleBidRejected);
    socket.on('auction:ended', handleAuctionEnded);

    return () => {
      socket.off('bid:accepted', handleBidAccepted);
      socket.off('bid:rejected', handleBidRejected);
      socket.off('auction:ended', handleAuctionEnded);
      socket.emit('leave:auction', { auctionId });
    };
  }, [socket, auctionId, user, auction?.bidIncrement]);

  const handlePlaceBid = async () => {
    if (!user) {
      setAlert({ type: 'error', message: 'Debes iniciar sesión para pujar.' });
      return;
    }
    
    if (activeRole !== 'buyer') {
      setAlert({ type: 'error', message: 'Debes estar en rol de Comprador.' });
      return;
    }

    setBidding(true);
    setAlert(null);

    try {
      // Endpoint REST que dispara el script Lua en Redis
      await fetchApi('/bids', {
        method: 'POST',
        body: JSON.stringify({
          auctionId,
          amount: Number(bidAmount)
        })
      });
      // El exito 200 significa que el Lua script lo acepto.
      // La UI se actualizara mediante el evento websocket 'bid:accepted'.
      setBidding(false);
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
      setBidding(false);
    }
  };

  if (loading) return <div className="container flex-center" style={{ minHeight: '60vh' }}>Cargando subasta en vivo...</div>;
  if (!auction) return <div className="container" style={{ padding: '4rem 0' }}>Subasta no encontrada.</div>;

  return (
    <div className={`container ${styles.container}`}>
      {/* Columna Izquierda: Galería */}
      <div className={styles.gallery}>
        {auction.images && auction.images.length > 0 ? (
          <img src={auction.images[0]} alt={auction.title} className={styles.mainImage} />
        ) : (
          <ImageIcon size={64} className={styles.placeholder} />
        )}
      </div>

      {/* Columna Derecha: Controles y Detalles */}
      <div className={styles.sidebar}>
        
        {/* Detalles */}
        <div className={`glass ${styles.details}`}>
          <div style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--primary)', marginBottom: '0.5rem' }}>
            {auction.category}
          </div>
          <h1 className={styles.title}>{auction.title}</h1>
          <div className={styles.meta}>
            <span>Vendedor: {auction.sellerId?.name || 'Anónimo'}</span>
            <span>Incremento: ${auction.bidIncrement || 1}</span>
            <span>Pujas Totales: {auction.totalBids || 0}</span>
          </div>
          <p style={{ color: 'var(--muted-foreground)' }}>{auction.description}</p>
        </div>

        {/* Precio en Vivo Animado */}
        <div className={styles.priceSection}>
          <div className={styles.priceLabel}>
            {auction.status === 'active' ? 'Líder Actual' : auction.status === 'ended' ? 'Precio Final' : 'Precio Inicial'}
          </div>
          <AnimatePresence mode="popLayout">
            <motion.div
              key={currentPrice}
              initial={{ opacity: 0, y: -20, color: 'var(--success)' }}
              animate={{ opacity: 1, y: 0, color: 'var(--primary)' }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.3 }}
              className={styles.price}
            >
              ${currentPrice}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Alertas dinámicas */}
        {alert && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }} 
            animate={{ opacity: 1, scale: 1 }}
            className={`${styles.alert} ${
              alert.type === 'error' ? styles.alertError : 
              alert.type === 'success' ? styles.alertSuccess : styles.alertWarning
            }`}
          >
            {alert.type === 'error' && <AlertCircle size={18} />}
            {alert.type === 'success' && <CheckCircle size={18} />}
            {alert.type === 'info' && <Info size={18} />}
            {alert.message}
          </motion.div>
        )}

        {/* Controles de Puja */}
        <div className={styles.biddingControls}>
          <div className={styles.bidInputWrapper}>
            <span className={styles.currencySymbol}>$</span>
            <input 
              type="number" 
              className={styles.bidInput} 
              value={bidAmount}
              onChange={(e) => setBidAmount(e.target.value)}
              disabled={auction.status !== 'active' || bidding}
              min={(currentPrice || 0) + (auction.bidIncrement || 1)}
            />
          </div>
          
          <button 
            className="btn btn-primary"
            onClick={handlePlaceBid}
            disabled={
              !user || 
              activeRole !== 'buyer' || 
              auction.status !== 'active' || 
              bidding || 
              Number(bidAmount) <= currentPrice
            }
          >
            {bidding ? 'Procesando...' : 
             !user ? 'Inicia sesión para pujar' : 
             activeRole !== 'buyer' ? 'Cambia a Comprador' : 
             auction.status !== 'active' ? `Subasta ${auction.status}` : 
             'Colocar Puja Rápida'}
          </button>
        </div>

        {/* Historial (opcional visual) */}
        {history.length > 0 && (
          <div className={`glass ${styles.history}`}>
            <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>Historial en Vivo</h3>
            {history.slice(0, 5).map(bid => (
              <div key={bid._id} className={styles.historyItem}>
                <span style={{ fontWeight: '500' }}>{bid.bidderId?.name || 'Usuario'}</span>
                <span style={{ color: 'var(--primary)', fontWeight: 'bold' }}>${bid.amount}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
