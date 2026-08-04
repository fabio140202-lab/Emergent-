import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api, API } from "@/lib/api";
import { toast } from "sonner";
import { ArrowLeft, RefreshCw, Download } from "lucide-react";
import { StatusBadge } from "./Dashboard";

export default function LoteDetalhe() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("TODOS");

  const load = () => api.get(`/lotes/${id}`).then((r) => setData(r.data)).catch(() => {});
  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [id]);

  const reemitir = async (notaId) => {
    try {
      toast.info("Reenviando...");
      await api.post(`/notas/${notaId}/reemitir`);
      toast.success("Reemissão solicitada");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Falha ao reemitir");
    }
  };

  const download = (notaId, tipo) => {
    const token = localStorage.getItem("nfse_token");
    const url = `${API}/notas/${notaId}/xml?tipo=${tipo}`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.ok ? r.blob() : Promise.reject(r))
      .then((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${tipo}-${notaId}.xml`;
        a.click();
      })
      .catch(() => toast.error("XML indisponível"));
  };

  if (!data) return <div className="text-neutral-500 text-sm">Carregando...</div>;
  const { lote, notas } = data;
  const brl = (v) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const filtered = filter === "TODOS" ? notas : notas.filter((n) => n.status === filter);

  return (
    <div className="space-y-8" data-testid="lote-detalhe">
      <div>
        <Link to="/lotes" className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 hover:text-black mb-3">
          <ArrowLeft size={14} /> Voltar para lotes
        </Link>
        <h1 className="text-3xl sm:text-4xl font-medium tracking-tighter">Detalhe do lote</h1>
        <div className="mt-1 font-mono text-xs text-neutral-500">{lote.nome_arquivo}</div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-0 border border-[#E5E5E5] bg-white">
        <Box label="Status" value={<StatusBadge status={lote.status} />} />
        <Box label="Ambiente" value={lote.ambiente} borderL mono />
        <Box label="Notas" value={lote.total_notas} borderL />
        <Box label="Autorizadas" value={lote.total_autorizadas} borderL tone="success" />
        <Box label="Erros" value={lote.total_erros} borderL tone="error" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {["TODOS", "AUTORIZADA", "PROCESSANDO", "PENDENTE", "ERRO"].map((f) => (
          <button key={f} onClick={() => setFilter(f)} data-testid={`filter-${f}`}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-widest border ${filter === f ? "bg-black text-white border-black" : "bg-white border-neutral-300 hover:bg-neutral-50"}`}>
            {f}
          </button>
        ))}
        <div className="ml-auto text-xs font-mono text-neutral-500">{filtered.length} nota(s)</div>
      </div>

      <div className="border border-[#E5E5E5] bg-white overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-neutral-50 border-b border-[#E5E5E5]">
              <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Nº DPS</th>
              <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Ref. Shopee</th>
              <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Tomador</th>
              <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-neutral-500">Valor</th>
              <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Chave / Nº NFSe</th>
              <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Status</th>
              <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-neutral-500">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((n) => (
              <tr key={n.id} className="border-b border-[#F0F0F0] hover:bg-neutral-50" data-testid={`nota-row-${n.id}`}>
                <td className="px-4 py-3 font-mono text-xs">{n.numero_dps}</td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-600">{n.referencia_shopee || "—"}</td>
                <td className="px-4 py-3">{n.tomador_nome}</td>
                <td className="px-4 py-3 text-right font-mono">{brl(n.valor_servico)}</td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-600">
                  {n.chave_acesso ? <span>{n.chave_acesso}</span> : n.mensagem_erro ? <span className="text-[#E60000]" title={n.mensagem_erro}>{n.mensagem_erro.slice(0, 60)}...</span> : "—"}
                </td>
                <td className="px-4 py-3"><StatusBadge status={n.status} /></td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2 justify-end">
                    <button onClick={() => download(n.id, "dps")} title="Baixar DPS" data-testid={`dl-dps-${n.id}`}
                      className="p-1.5 border border-neutral-300 hover:bg-neutral-50">
                      <Download size={14} />
                    </button>
                    {n.status === "ERRO" && (
                      <button onClick={() => reemitir(n.id)} title="Reemitir" data-testid={`reemitir-${n.id}`}
                        className="p-1.5 bg-[#002FA7] hover:bg-[#00247D] text-white">
                        <RefreshCw size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const Box = ({ label, value, borderL, mono, tone }) => (
  <div className={`p-5 ${borderL ? "border-l border-[#E5E5E5]" : ""}`}>
    <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">{label}</div>
    <div className={`mt-2 text-2xl tracking-tight ${mono ? "font-mono" : "font-medium"} ${tone === "success" ? "text-[#008A00]" : tone === "error" ? "text-[#E60000]" : ""}`}>
      {value}
    </div>
  </div>
);
