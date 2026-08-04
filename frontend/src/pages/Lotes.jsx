import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { FileStack, ArrowUpRight } from "lucide-react";
import { StatusBadge } from "./Dashboard";

export default function Lotes() {
  const [lotes, setLotes] = useState([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    const load = () => api.get("/lotes").then((r) => setLotes(r.data));
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  const brl = (v) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const filtered = lotes.filter((l) => l.nome_arquivo?.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-8" data-testid="lotes-page">
      <header className="flex items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-2">Histórico</div>
          <h1 className="text-4xl sm:text-5xl font-medium tracking-tighter leading-tight">Lotes emitidos</h1>
        </div>
        <Link to="/upload" data-testid="novo-lote" className="hidden md:inline-flex items-center gap-2 px-5 py-3 bg-[#002FA7] hover:bg-[#00247D] text-white text-sm">
          Novo lote <ArrowUpRight size={16} />
        </Link>
      </header>

      <div className="flex items-center gap-3">
        <input placeholder="Filtrar por nome do arquivo..." value={q} onChange={(e) => setQ(e.target.value)}
          data-testid="filtro-lotes"
          className="w-full max-w-sm px-3 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]" />
        <div className="text-xs font-mono text-neutral-500">{filtered.length} lote(s)</div>
      </div>

      <div className="border border-[#E5E5E5] bg-white">
        {filtered.length === 0 ? (
          <div className="py-16 text-center">
            <FileStack size={48} className="mx-auto text-neutral-300" strokeWidth={1} />
            <div className="mt-4 text-sm text-neutral-500">Nenhum lote encontrado</div>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-neutral-50 border-b border-[#E5E5E5]">
                <th className="px-6 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Arquivo</th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Enviado em</th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Ambiente</th>
                <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-neutral-500">Notas</th>
                <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-neutral-500">Autorizadas</th>
                <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-neutral-500">Erros</th>
                <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-neutral-500">Valor</th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id} className="border-b border-[#F0F0F0] hover:bg-neutral-50 cursor-pointer" data-testid={`lote-row-${l.id}`}>
                  <td className="px-6 py-3">
                    <Link to={`/lotes/${l.id}`} className="font-mono text-xs hover:text-[#002FA7]">{l.nome_arquivo}</Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{new Date(l.criado_em).toLocaleString("pt-BR")}</td>
                  <td className="px-4 py-3 text-xs">{l.ambiente}</td>
                  <td className="px-4 py-3 text-right font-mono">{l.total_notas}</td>
                  <td className="px-4 py-3 text-right font-mono text-[#008A00]">{l.total_autorizadas}</td>
                  <td className="px-4 py-3 text-right font-mono text-[#E60000]">{l.total_erros}</td>
                  <td className="px-4 py-3 text-right font-mono">{brl(l.valor_total)}</td>
                  <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
