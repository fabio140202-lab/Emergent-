import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { CheckCircle2, XCircle, FileStack, Wallet, ArrowUpRight } from "lucide-react";

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [empresa, setEmpresa] = useState(null);

  useEffect(() => {
    api.get("/dashboard/stats").then((r) => setStats(r.data));
    api.get("/empresa").then((r) => setEmpresa(r.data));
  }, []);

  const brl = (v) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <div className="space-y-8" data-testid="dashboard">
      <header className="flex items-end justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-2">Dashboard</div>
          <h1 className="text-4xl sm:text-5xl font-medium tracking-tighter leading-tight">
            Visão geral
          </h1>
        </div>
        <Link
          to="/upload"
          data-testid="cta-novo-lote"
          className="hidden md:inline-flex items-center gap-2 px-5 py-3 bg-[#002FA7] hover:bg-[#00247D] text-white text-sm font-medium tracking-tight transition-colors duration-200"
        >
          Emitir novo lote <ArrowUpRight size={16} />
        </Link>
      </header>

      {!empresa && (
        <div className="border-2 border-[#FFB800] bg-[#FFFBEB] p-6" data-testid="alert-empresa">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#B45309] mb-2">Ação necessária</div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium">Complete o cadastro da sua empresa</div>
              <div className="text-sm text-neutral-600 mt-1">Cadastre CNPJ, código de município e envie o certificado A1 para começar a emitir.</div>
            </div>
            <Link to="/empresa" className="px-4 py-2 bg-black text-white text-sm">Cadastrar empresa</Link>
          </div>
        </div>
      )}

      {empresa && !empresa.certificado_uploaded && (
        <div className="border-2 border-[#FFB800] bg-[#FFFBEB] p-6" data-testid="alert-cert">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#B45309] mb-2">Certificado pendente</div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium">Envie o certificado A1 (.pfx) para emitir notas</div>
              <div className="text-sm text-neutral-600 mt-1">A assinatura ICP-Brasil é obrigatória pelo Portal Nacional.</div>
            </div>
            <Link to="/empresa" className="px-4 py-2 bg-black text-white text-sm">Enviar certificado</Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-0 border border-[#E5E5E5]" data-testid="stats-grid">
        <StatBox icon={FileStack} label="Lotes enviados" value={stats?.total_lotes ?? "-"} />
        <StatBox icon={FileStack} label="Notas emitidas" value={stats?.total_notas ?? "-"} borderL />
        <StatBox icon={CheckCircle2} label="Autorizadas" value={stats?.autorizadas ?? "-"} tone="success" borderL />
        <StatBox icon={XCircle} label="Com erro" value={stats?.erros ?? "-"} tone="error" borderL />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border border-[#E5E5E5]">
        <div className="col-span-2 border-r border-[#E5E5E5] p-8">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 mb-4">Últimos lotes</div>
          {(!stats?.ultimos_lotes || stats.ultimos_lotes.length === 0) ? (
            <div className="py-8 text-center text-neutral-500 text-sm">Nenhum lote enviado ainda</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E5E5E5] text-neutral-500">
                  <th className="text-left py-2 text-xs uppercase tracking-wider font-bold">Arquivo</th>
                  <th className="text-left py-2 text-xs uppercase tracking-wider font-bold">Data</th>
                  <th className="text-right py-2 text-xs uppercase tracking-wider font-bold">Notas</th>
                  <th className="text-right py-2 text-xs uppercase tracking-wider font-bold">Valor</th>
                  <th className="text-left py-2 text-xs uppercase tracking-wider font-bold pl-4">Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.ultimos_lotes.map((l) => (
                  <tr key={l.id} className="border-b border-[#F0F0F0] hover:bg-neutral-50">
                    <td className="py-3">
                      <Link to={`/lotes/${l.id}`} className="font-mono text-xs hover:text-[#002FA7]">{l.nome_arquivo}</Link>
                    </td>
                    <td className="py-3 text-xs font-mono text-neutral-500">{new Date(l.criado_em).toLocaleDateString("pt-BR")}</td>
                    <td className="py-3 text-right font-mono">{l.total_notas}</td>
                    <td className="py-3 text-right font-mono">{brl(l.valor_total)}</td>
                    <td className="py-3 pl-4"><StatusBadge status={l.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="p-8">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 mb-4">Faturado (autorizado)</div>
          <div className="text-3xl font-medium font-mono tracking-tight">{brl(stats?.valor_autorizado)}</div>
          <div className="text-xs text-neutral-500 mt-1">Total das NFS-e autorizadas</div>
          <div className="mt-8 pt-6 border-t border-[#E5E5E5]">
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 mb-2">Ambiente</div>
            <div className="font-mono text-sm">{empresa?.ambiente || "—"}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

const StatBox = ({ icon: Icon, label, value, tone = "default", borderL = false }) => (
  <div className={`p-6 bg-white ${borderL ? "border-l border-[#E5E5E5]" : ""}`}>
    <div className="flex items-center justify-between">
      <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">{label}</div>
      <Icon size={16} className={tone === "success" ? "text-[#008A00]" : tone === "error" ? "text-[#E60000]" : "text-neutral-400"} strokeWidth={1.75} />
    </div>
    <div className={`mt-3 text-3xl font-medium tracking-tight font-mono ${tone === "success" ? "text-[#008A00]" : tone === "error" ? "text-[#E60000]" : ""}`}>{value}</div>
  </div>
);

export const StatusBadge = ({ status }) => {
  const map = {
    AUTORIZADA: { bg: "#F0FDF4", fg: "#008A00", label: "Autorizada" },
    PENDENTE: { bg: "#FFFBEB", fg: "#B45309", label: "Pendente" },
    PROCESSANDO: { bg: "#EFF6FF", fg: "#002FA7", label: "Processando" },
    ERRO: { bg: "#FEF2F2", fg: "#E60000", label: "Erro" },
    CONCLUIDO: { bg: "#F0FDF4", fg: "#008A00", label: "Concluído" },
    PARCIAL: { bg: "#FFFBEB", fg: "#B45309", label: "Parcial" },
  };
  const s = map[status] || { bg: "#F5F5F5", fg: "#525252", label: status };
  return (
    <span className="inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-wider" style={{ background: s.bg, color: s.fg }}>
      {s.label}
    </span>
  );
};
