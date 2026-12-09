/**
 * Panel de administración (fragmento perezoso, solo para rol admin). Subrutas:
 * `/app/admin` (Resumen), `/app/admin/users` (lista; con `?id=` abre la ficha) y
 * `/app/admin/audit` (Auditoría). Filtros, orden y página viven en la query string.
 */
import { Navigate, Route, Routes } from 'react-router';

import AuditPage from './AuditPage';
import OverviewPage from './OverviewPage';
import UsersPage from './UsersPage';

export default function AdminSection() {
  return (
    <Routes>
      <Route index element={<OverviewPage />} />
      <Route path="users" element={<UsersPage />} />
      <Route path="audit" element={<AuditPage />} />
      <Route path="*" element={<Navigate to="/app/admin" replace />} />
    </Routes>
  );
}
