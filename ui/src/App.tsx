import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Certificates from './pages/Certificates';
import Machines from './pages/Machines';
import CaBundles from './pages/CaBundles';
import Logs from './pages/Logs';
import Settings from './pages/Settings';
import Scanner from './pages/Scanner';
import AiAssistant from './pages/AiAssistant';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('certjem_token');
  return token ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<RequireAuth><Layout /></RequireAuth>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="certificates" element={<Certificates />} />
          <Route path="machines" element={<Machines />} />
          <Route path="ca-bundles" element={<CaBundles />} />
          <Route path="scanner" element={<Scanner />} />
          <Route path="ai-assistant" element={<AiAssistant />} />
          <Route path="logs" element={<Logs />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
