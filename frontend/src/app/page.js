"use client";

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';
import styles from './Home.module.css';
import { Car, Monitor, Coffee, Clock } from 'lucide-react';

export default function Home() {
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);
  const { fetchApi } = useAuth();

  useEffect(() => {
    const fetchRecentAuctions = async () => {
      try {
        const data = await fetchApi('/auctions?limit=6&sortBy=newest');
        setAuctions(data.data.auctions);
      } catch (err) {
        console.error('Error fetching auctions:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchRecentAuctions();
  }, [fetchApi]);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'active': return <span className={`${styles.statusBadge} ${styles.statusActive}`}>En Vivo</span>;
      case 'upcoming': return <span className={`${styles.statusBadge} ${styles.statusUpcoming}`}>Próximamente</span>;
      case 'ended': return <span className={`${styles.statusBadge} ${styles.statusEnded}`}>Finalizada</span>;
      default: return null;
    }
  };

  return (
    <div className="container">
      <section className={styles.hero}>
        <motion.h1 
          className={styles.title}
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          Descubre lo Extraordinario. <br/> Puja en Tiempo Real.
        </motion.h1>
        <motion.p 
          className={styles.subtitle}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          Vehículos exclusivos, tecnología de punta y electrodomésticos premium.
          Experimenta la adrenalina de ganar al mejor precio sin latencia.
        </motion.p>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.4 }}
        >
          <button 
            className="btn btn-primary" 
            style={{ padding: '1rem 2.5rem', fontSize: '1.25rem' }}
            onClick={() => window.scrollTo({ top: document.getElementById('explore').offsetTop, behavior: 'smooth'})}
          >
            Explorar Subastas
          </button>
        </motion.div>
      </section>

      <section id="explore" style={{ padding: '4rem 0' }}>
        <h2 style={{ fontSize: '2rem', marginBottom: '2rem' }}>Subastas Destacadas</h2>
        
        {loading ? (
          <div className="flex-center" style={{ minHeight: '300px' }}>
            Cargando subastas...
          </div>
        ) : (
          <motion.div 
            className={styles.grid}
            variants={containerVariants}
            initial="hidden"
            animate="show"
          >
            {auctions.map((auction) => (
              <motion.div key={auction._id} variants={itemVariants}>
                <Link href={`/auction/${auction._id}`}>
                  <div className={`${styles.card} glass`}>
                    {getStatusBadge(auction.status)}
                    <div className={styles.imageWrapper}>
                      {auction.images && auction.images.length > 0 ? (
                        <img 
                          src={auction.images[0]} 
                          alt={auction.title} 
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                        />
                      ) : (
                        <div className={styles.imagePlaceholder}>
                          {auction.category === 'vehicle' && <Car size={48} />}
                          {auction.category === 'tech' && <Monitor size={48} />}
                          {auction.category === 'appliance' && <Coffee size={48} />}
                        </div>
                      )}
                    </div>
                    <div className={styles.cardContent}>
                      <h3 className={styles.cardTitle} title={auction.title}>{auction.title}</h3>
                      <div className="flex-between" style={{ marginTop: '1rem' }}>
                        <div>
                          <div style={{ fontSize: '0.875rem', color: 'var(--muted-foreground)' }}>
                            {auction.status === 'active' ? 'Puja Actual' : 'Precio Inicial'}
                          </div>
                          <div className={styles.price}>${auction.currentPrice || auction.startingPrice}</div>
                        </div>
                        {auction.scheduledEndTime && (
                          <div style={{ textAlign: 'right', fontSize: '0.875rem', color: 'var(--muted-foreground)' }}>
                            <Clock size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                            {new Date(auction.scheduledEndTime).toLocaleDateString()}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        )}
      </section>
    </div>
  );
}
