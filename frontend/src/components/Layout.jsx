import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, Upload, FileStack, Building2, LogOut, FileText, FilePlus2 } from "lucide-react";
import { useAuth } from "@/lib/auth";

const NavItem = ({ to, icon: Icon, label, testid }) => (
  <NavLink
    to={to}
    data-testid={testid}
    end
    className={({ isActive }) =>
      `flex items-center gap-3 px-4 py-3 text-sm border-l-2 transition-colors duration-200 ${
        isActive
          ? "bg-white border-l-[#002FA7] text-black font-medium"
          : "border-l-transparent text-neutral-500 hover:text-black hover:bg-white/50"
      }`
    }
  >
    <Icon size={18} strokeWidth={1.75} />
    <span className="tracking-tight">{label}</span>
  </NavLink>
);

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  return (
    <div className="min-h-screen flex bg-[#F9F9FA]">
      {/* Sidebar */}
      <aside className="w-64 border-r border-[#E5E5E5] bg-white flex flex-col" data-testid="sidebar">
        <div className="p-6 border-b border-[#E5E5E5]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[#002FA7] flex items-center justify-center">
              <FileText size={18} className="text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">NFS-e</div>
              <div className="text-sm font-medium tracking-tight -mt-0.5">Nacional Shopee</div>
            </div>
          </div>
        </div>

        <nav className="py-4 flex-1">
          <div className="px-4 pb-2 text-xs font-bold uppercase tracking-[0.2em] text-neutral-400">Menu</div>
          <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" testid="nav-dashboard" />
          <NavItem to="/nova-nota" icon={FilePlus2} label="Nova nota" testid="nav-nova-nota" />
          <NavItem to="/upload" icon={Upload} label="Enviar Lote" testid="nav-upload" />
          <NavItem to="/lotes" icon={FileStack} label="Lotes" testid="nav-lotes" />
          <NavItem to="/empresa" icon={Building2} label="Empresa" testid="nav-empresa" />
        </nav>

        <div className="border-t border-[#E5E5E5] p-4">
          <div className="text-xs font-mono text-neutral-500 mb-2 truncate" data-testid="user-email">{user?.email}</div>
          <button
            onClick={logout}
            data-testid="logout-button"
            className="w-full flex items-center gap-2 px-3 py-2 text-sm border border-[#E5E5E5] hover:bg-neutral-100 transition-colors duration-200"
          >
            <LogOut size={16} strokeWidth={1.75} />
            Sair
          </button>
        </div>
      </aside>

      {/* Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-xl border-b border-[#E5E5E5]">
          <div className="px-8 py-4 flex items-center justify-between">
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">Portal Nacional NFS-e</div>
            <div className="text-xs font-mono text-neutral-500">{new Date().toLocaleDateString("pt-BR")}</div>
          </div>
        </div>
        <div className="p-8 max-w-[1400px]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
