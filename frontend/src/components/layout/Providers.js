"use client";

import { AuthProvider } from '../../context/AuthContext';
import { RoleProvider } from '../../context/RoleContext';
import { SocketProvider } from '../../context/SocketContext';

export function Providers({ children }) {
  return (
    <AuthProvider>
      <RoleProvider>
        <SocketProvider>
          {children}
        </SocketProvider>
      </RoleProvider>
    </AuthProvider>
  );
}
