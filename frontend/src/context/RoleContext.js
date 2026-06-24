"use client";

import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';

const RoleContext = createContext();

export const RoleProvider = ({ children }) => {
  const { user, loading } = useAuth();
  
  // Por defecto, asumimos rol de comprador si no hay preferencia guardada.
  // Podríamos leer del localStorage para mantener el estado entre sesiones.
  const [activeRole, setActiveRole] = useState('buyer'); // 'buyer' o 'seller'

  useEffect(() => {
    const savedRole = localStorage.getItem('auctio_active_role');
    if (savedRole && (savedRole === 'buyer' || savedRole === 'seller')) {
      setActiveRole(savedRole);
    }
  }, []);

  const switchRole = (newRole) => {
    // Validar si el usuario tiene permiso para este rol 
    // (Por ejemplo, el usuario debe tener 'seller' en user.roles para cambiar a 'seller')
    if (user && user.roles && user.roles.includes(newRole)) {
      setActiveRole(newRole);
      localStorage.setItem('auctio_active_role', newRole);
    } else if (newRole === 'buyer') {
      // Todo usuario autenticado puede ser comprador
      setActiveRole('buyer');
      localStorage.setItem('auctio_active_role', 'buyer');
    } else {
      console.warn(`Usuario no tiene permisos para el rol: ${newRole}`);
    }
  };

  return (
    <RoleContext.Provider value={{ activeRole, switchRole }}>
      {children}
    </RoleContext.Provider>
  );
};

export const useRole = () => useContext(RoleContext);
