import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from '../shared/components/Layout';
import { RequireRole } from './guards';
import Home from '../features/portal/pages/Home';
import Login from '../features/auth/pages/Login';
import Register from '../features/auth/pages/Register';
import Portals from '../features/portal/pages/Portals';
import Journals from '../features/portal/pages/Journals';
import EducationPortal from '../features/portal/pages/EducationPortal';
import PrivacyStatement from '../features/portal/pages/PrivacyStatement';
import Authorities from '../features/portal/pages/Authorities';
import Events from '../features/portal/pages/Events';
import PressReleases from '../features/portal/pages/PressReleases';
import PressReleaseDetail from '../features/portal/pages/PressReleaseDetail';
import PatientRecords from '../features/patients/pages/PatientRecords';
import PrescriptionWriter from '../features/prescriptions/pages/PrescriptionWriter';
import PrescriptionList from '../features/prescriptions/pages/PrescriptionList';
import PatientSearch from '../features/patients/pages/PatientSearch';
import PharmacistFulfillment from '../features/pharmacist/pages/PharmacistFulfillment';
import AdminPanel from '../features/admin/pages/AdminPanel';
import AccessRequests from '../features/admin/pages/AccessRequests';
import PortalAccessLog from '../features/admin/pages/PortalAccessLog';
import PatientDetail from '../features/patients/pages/PatientDetail';
import QrVerifyPage from '../features/qr/pages/QrVerifyPage';
import SharedPrescriptionPage from '../features/rx/pages/SharedPrescriptionPage';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/portals" element={<Portals />} />
        <Route path="/journals" element={<Journals />} />
        <Route path="/medical-education-platform" element={<EducationPortal />} />
        <Route path="/education-portal" element={<Navigate to="/medical-education-platform" replace />} />
        <Route path="/medical-library" element={<Navigate to="/medical-education-platform" replace />} />
        <Route path="/privacy-statement" element={<PrivacyStatement />} />
        <Route path="/authorities" element={<Authorities />} />
        <Route path="/events" element={<Events />} />
        <Route path="/press-releases" element={<PressReleases />} />
        <Route path="/press-releases/:id" element={<PressReleaseDetail />} />
        {/* Role-gated app sections (S2/S3 features mount here) */}
        {/* The homepage is the dashboard for every signed-in role. */}
        <Route path="/dashboard" element={<Navigate to="/" replace />} />
        <Route
          path="/patients"
          element={
            <RequireRole roles={['doctor', 'admin']}>
              <PatientRecords />
            </RequireRole>
          }
        />
        <Route
          path="/prescriptions/new"
          element={
            <RequireRole roles={['doctor']}>
              <PrescriptionWriter />
            </RequireRole>
          }
        />
        <Route
          path="/prescriptions"
          element={
            <RequireRole roles={['doctor', 'admin']}>
              <PrescriptionList />
            </RequireRole>
          }
        />
        <Route
          path="/patient-prescriptions"
          element={
            <RequireRole roles={['doctor', 'admin']}>
              <PatientSearch />
            </RequireRole>
          }
        />
        <Route
          path="/fulfill"
          element={
            <RequireRole roles={['pharmacist']}>
              <PharmacistFulfillment />
            </RequireRole>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireRole roles={['admin']}>
              <AdminPanel />
            </RequireRole>
          }
        />
        <Route
          path="/admin/portal-access"
          element={
            <RequireRole roles={['admin']}>
              <PortalAccessLog />
            </RequireRole>
          }
        />
        <Route
          path="/access-requests"
          element={
            <RequireRole roles={['admin']}>
              <AccessRequests />
            </RequireRole>
          }
        />
        <Route
          path="/patients/:id"
          element={
            <RequireRole roles={['doctor', 'admin']}>
              <PatientDetail />
            </RequireRole>
          }
        />
        {/* Public: opened by the patient's phone after scanning the doctor's QR code. */}
        <Route path="/qr/:token" element={<QrVerifyPage />} />
        <Route path="/rx/:token" element={<SharedPrescriptionPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
