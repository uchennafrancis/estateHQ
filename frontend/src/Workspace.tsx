import { Navigate, Route, Routes } from 'react-router-dom';
import type { User } from './api/types';
import { isStaffRole } from './components/domain';
import { ModalProvider } from './components/forms/modals';
import { Shell } from './components/Shell';
import { Alerts } from './views/Alerts';
import { Billing } from './views/Billing';
import { Inbox } from './views/Inbox';
import { Leases } from './views/Leases';
import { OwnerDashboard } from './views/OwnerDashboard';
import { People } from './views/People';
import { Photos } from './views/Photos';
import { Properties } from './views/Properties';
import { Settings } from './views/Settings';
import { StaffDashboard } from './views/StaffDashboard';
import { TenantDashboard } from './views/TenantDashboard';

function Dashboard({ user }: { user: User }) {
  if (isStaffRole(user.role)) return <StaffDashboard user={user} />;
  return user.role === 'owner' ? <OwnerDashboard user={user} /> : <TenantDashboard user={user} />;
}

/** Hiding a page is only a courtesy: the API enforces every rule again on the server. */
export default function Workspace({ user }: { user: User }) {
  const isStaff = isStaffRole(user.role);
  return (
    <ModalProvider>
      <Routes>
        <Route element={<Shell user={user} />}>
          <Route index element={<Dashboard user={user} />} />
          {(isStaff || user.role === 'owner') && <Route path="properties" element={<Properties user={user} />} />}
          <Route path="leases" element={<Leases user={user} />} />
          <Route path="billing" element={<Billing user={user} />} />
          <Route path="alerts" element={<Alerts user={user} />} />
          <Route path="photos" element={<Photos user={user} />} />
          <Route path="inbox" element={<Inbox />} />
          {user.role === 'manager' && <Route path="people" element={<People user={user} />} />}
          <Route path="settings" element={<Settings user={user} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ModalProvider>
  );
}
