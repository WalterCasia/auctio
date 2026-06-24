"use client";

import { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const { token, loading } = useAuth();
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (loading) return;

    // Conectar a Socket.io. Si hay token, enviarlo en auth para handshake JWT
    const socketInstance = io(process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000', {
      auth: {
        token: token ? `Bearer ${token}` : null,
      },
      reconnectionDelayMax: 10000,
    });

    socketInstance.on('connect', () => {
      console.log(`[Socket] Conectado: ${socketInstance.id}`);
    });

    socketInstance.on('disconnect', () => {
      console.log('[Socket] Desconectado');
    });

    socketInstance.on('connect_error', (err) => {
      console.error(`[Socket] Error de conexión: ${err.message}`);
    });

    setSocket(socketInstance);

    // Limpieza al desmontar
    return () => {
      socketInstance.disconnect();
    };
  }, [token, loading]);

  return (
    <SocketContext.Provider value={{ socket }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
