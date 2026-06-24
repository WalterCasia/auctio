"use client";

import { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Decodifica un JWT simple usando atob
  const decodeJwt = (jwt) => {
    try {
      const base64Url = jwt.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (e) {
      return null;
    }
  };

  useEffect(() => {
    // Al cargar la app, chequear si hay un token
    const storedToken = localStorage.getItem('auctio_token');
    if (storedToken) {
      const decoded = decodeJwt(storedToken);
      // Validar expiracion basica
      if (decoded && decoded.exp * 1000 > Date.now()) {
        setToken(storedToken);
        setUser(decoded); // El payload contiene sub (id), role, name
      } else {
        localStorage.removeItem('auctio_token');
      }
    }
    setLoading(false);
  }, []);

  const login = (newToken) => {
    const decoded = decodeJwt(newToken);
    if (decoded) {
      localStorage.setItem('auctio_token', newToken);
      setToken(newToken);
      setUser(decoded);
    }
  };

  const logout = () => {
    localStorage.removeItem('auctio_token');
    setToken(null);
    setUser(null);
    window.location.href = '/'; // Redirigir a landing
  };

  // Helper para hacer llamadas a la API con token
  const fetchApi = async (path, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, {
      ...options,
      headers,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Error en la petición');
    }
    return data;
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, fetchApi }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
