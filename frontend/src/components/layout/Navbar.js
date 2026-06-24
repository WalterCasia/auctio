"use client";

import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../context/RoleContext';
import { LogOut, User } from 'lucide-react';
import styles from './Navbar.module.css';

export default function Navbar() {
  const { user, logout, loading } = useAuth();
  const { activeRole, switchRole } = useRole();

  const handleLogin = () => {
    // Redirige al backend de passport.js para el flujo de Google
    window.location.href = `${process.env.NEXT_PUBLIC_API_URL}/auth/google`;
  };

  return (
    <nav className={`${styles.navbar} glass`}>
      <div className={`container ${styles.content}`}>
        <Link href="/" className={styles.logo}>
          Auctio
        </Link>

        {!loading && (
          <div className={styles.actions}>
            {user ? (
              <>
                {/* Switcher de Rol */}
                <div className={styles.roleSwitch}>
                  <button 
                    className={`${styles.roleBtn} ${activeRole === 'buyer' ? styles.active : ''}`}
                    onClick={() => switchRole('buyer')}
                  >
                    Buyer
                  </button>
                  {user.roles?.includes('seller') && (
                    <button 
                      className={`${styles.roleBtn} ${activeRole === 'seller' ? styles.active : ''}`}
                      onClick={() => switchRole('seller')}
                    >
                      Seller
                    </button>
                  )}
                </div>

                <div className={styles.profileInfo}>
                  <Link href={`/dashboard/${activeRole}`}>
                    <div className={styles.avatar} title={user.name}>
                      {user.name ? user.name.charAt(0).toUpperCase() : <User size={16} />}
                    </div>
                  </Link>
                  <button onClick={logout} className={styles.logoutBtn} title="Cerrar sesión">
                    <LogOut size={18} />
                  </button>
                </div>
              </>
            ) : (
              <button className="btn btn-primary" onClick={handleLogin}>
                Login con Google
              </button>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
