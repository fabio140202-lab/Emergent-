import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/lib/auth";
import ProtectedRoute from "@/components/ProtectedRoute";
import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import Cadastro from "@/pages/Cadastro";
import Dashboard from "@/pages/Dashboard";
import Empresa from "@/pages/Empresa";
import UploadLote from "@/pages/UploadLote";
import Lotes from "@/pages/Lotes";
import LoteDetalhe from "@/pages/LoteDetalhe";
import NovaNota from "@/pages/NovaNota";

function App() {
  return (
    <div className="App">
      <AuthProvider>
        <BrowserRouter>
          <Toaster position="top-right" richColors />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/cadastro" element={<Cadastro />} />
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/nova-nota" element={<NovaNota />} />
              <Route path="/upload" element={<UploadLote />} />
              <Route path="/lotes" element={<Lotes />} />
              <Route path="/lotes/:id" element={<LoteDetalhe />} />
              <Route path="/empresa" element={<Empresa />} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </div>
  );
}

export default App;
