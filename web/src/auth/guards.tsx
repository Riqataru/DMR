import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

/** Any signed-in account (every role) — used by "My requests". */
export function RequireAccount({ children }: { children: ReactNode }) {
  const { account, ready } = useAuth();
  if (!ready) return <div className="p-10 text-center text-[15px] text-[#86868b]">Checking session…</div>;
  if (!account) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** Locked MIS/admin areas: redirect to /login until a staff session exists. */
export function RequireStaff({ children, adminOnly = false, misOnly = false, procOnly = false }: {
  children: ReactNode; adminOnly?: boolean; misOnly?: boolean; procOnly?: boolean;
}) {
  const { account, ready, isStaff, isAdmin, isMis, isProcurement } = useAuth();
  if (!ready) return <div className="p-10 text-center text-[15px] text-[#86868b]">Checking session…</div>;
  if (!account || !isStaff) return <Navigate to="/login" replace />;
  if (procOnly && !isProcurement && !isAdmin) {
    return (
      <div className="apple-card mx-auto mt-10 max-w-md p-8 text-center">
        <p className="text-[22px] font-semibold tracking-tight text-[#1d1d1f]">Procurement access required.</p>
        <p className="mt-2 text-[14px] leading-relaxed text-[#6e6e73]">
          The goods-receipt ledger is for the PROCUREMENT role and admins. You are signed in as {account?.role}.
        </p>
      </div>
    );
  }
  if (adminOnly && !isAdmin) {
    return (
      <div className="apple-card mx-auto mt-10 max-w-md p-8 text-center">
        <p className="text-[22px] font-semibold tracking-tight text-[#1d1d1f]">Admin access required.</p>
        <p className="mt-2 text-[14px] leading-relaxed text-[#6e6e73]">
          Bulk CSV maintenance is restricted to ADMIN accounts. You are signed in as {account?.role}.
        </p>
      </div>
    );
  }
  if (misOnly && !isMis) {
    return (
      <div className="apple-card mx-auto mt-10 max-w-md p-8 text-center">
        <p className="text-[22px] font-semibold tracking-tight text-[#1d1d1f]">MIS access required.</p>
        <p className="mt-2 text-[14px] leading-relaxed text-[#6e6e73]">
          This area is for the MIS team (ENGINEER / ADMIN). Procurement accounts work in the Procurement register.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
