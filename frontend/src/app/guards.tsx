import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Role } from '@aorta-iq/shared';
import { useAuth } from '../shared/lib/useAuth';
import { needsPrivacyAck } from '../shared/lib/landing';

/** Client-side gate. The server enforces the same rule; this only controls UX. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-8 text-center text-slate-500">Loading…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (!roles.includes(user.role)) return <Navigate to="/" replace />;
  // Doctors and pharmacists must accept the undertaking before any staff page.
  if (needsPrivacyAck(user)) return <Navigate to="/privacy-statement" state={{ from: location }} replace />;
  return <>{children}</>;
}
