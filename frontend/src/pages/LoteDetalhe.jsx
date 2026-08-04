import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api, API } from "@/lib/api";
import { toast } from "sonner";
import { ArrowLeft, RefreshCw, Download, Pencil, Search, X } from "lucide-react";
import { StatusBadge } from "./Dashboard";

export default function LoteDetalhe() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("TODOS");
  const [editing, setEditing] = useState(null); // nota sendo editada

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
                    <button onClick={() => setEditing(n)} title="Editar tomador" data-testid={`edit-${n.id}`}
                      className="p-1.5 border border-neutral-300 hover:bg-neutral-50">
                      <Pencil size={14} />
                    </button>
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

      {editing && (
        <EditarTomadorModal
          nota={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function EditarTomadorModal({ nota, onClose, onSaved }) {
  const [form, setForm] = useState({
    tomador_nome: nota.tomador_nome || "",
    tomador_documento: nota.tomador_documento || "",
    tomador_codigo_municipio: nota.tomador_codigo_municipio || "",
    tomador_cep: nota.tomador_cep || "",
    tomador_logradouro: nota.tomador_logradouro || "",
    tomador_numero: nota.tomador_numero || "",
    tomador_complemento: nota.tomador_complemento || "",
    tomador_bairro: nota.tomador_bairro || "",
    tomador_uf: nota.tomador_uf || "",
  });
  const [loading, setLoading] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const buscarCnpj = async () => {
    const doc = (form.tomador_documento || "").replace(/\D/g, "");
    if (doc.length !== 14) {
      toast.error("Preencha um CNPJ válido (14 dígitos)");
      return;
    }
    try {
      setLoading(true);
      toast.info("Consultando Receita Federal...");
      const { data } = await api.get(`/consulta/cnpj/${doc}`);
      setForm((f) => ({
        ...f,
        tomador_nome: data.razao_social || f.tomador_nome,
        tomador_logradouro: data.endereco_logradouro || f.tomador_logradouro,
        tomador_numero: data.endereco_numero || f.tomador_numero,
        tomador_bairro: data.endereco_bairro || f.tomador_bairro,
        tomador_cep: data.endereco_cep || f.tomador_cep,
        tomador_uf: data.endereco_uf || f.tomador_uf,
        tomador_codigo_municipio: data.codigo_municipio || f.tomador_codigo_municipio,
      }));
      toast.success("Dados preenchidos!");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "CNPJ não encontrado");
    } finally {
      setLoading(false);
    }
  };

  const salvar = async () => {
    try {
      setLoading(true);
      await api.patch(`/notas/${nota.id}`, form);
      toast.success("Tomador atualizado");
      onSaved();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Falha ao salvar");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" data-testid="modal-editar-tomador">
      <div className="bg-white border border-[#E5E5E5] w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-[#E5E5E5]">
          <h2 className="text-xl font-medium tracking-tight">Editar dados do tomador</h2>
          <button onClick={onClose} className="p-1 hover:bg-neutral-100"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">Nota #{nota.numero_dps}</div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <Label>Razão Social / Nome</Label>
              <Input value={form.tomador_nome} onChange={(v) => set("tomador_nome", v)} />
            </div>
            <div>
              <Label>CPF / CNPJ</Label>
              <div className="flex gap-2">
                <input value={form.tomador_documento} onChange={(e) => set("tomador_documento", e.target.value)}
                  className="w-full border border-neutral-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-black" />
                <button onClick={buscarCnpj} disabled={loading} title="Buscar dados na Receita"
                  className="px-3 border border-neutral-300 hover:bg-neutral-50 disabled:opacity-50">
                  <Search size={14} />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <Label>CEP</Label>
              <Input value={form.tomador_cep} onChange={(v) => set("tomador_cep", v)} mono />
            </div>
            <div className="md:col-span-2">
              <Label>Logradouro</Label>
              <Input value={form.tomador_logradouro} onChange={(v) => set("tomador_logradouro", v)} />
            </div>
            <div>
              <Label>Número</Label>
              <Input value={form.tomador_numero} onChange={(v) => set("tomador_numero", v)} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>Complemento</Label>
              <Input value={form.tomador_complemento} onChange={(v) => set("tomador_complemento", v)} />
            </div>
            <div>
              <Label>Bairro</Label>
              <Input value={form.tomador_bairro} onChange={(v) => set("tomador_bairro", v)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>UF</Label>
                <Input value={form.tomador_uf} onChange={(v) => set("tomador_uf", v.toUpperCase().slice(0, 2))} mono />
              </div>
              <div>
                <Label>Cód. Município</Label>
                <Input value={form.tomador_codigo_municipio} onChange={(v) => set("tomador_codigo_municipio", v)} mono />
              </div>
            </div>
          </div>

          <p className="text-xs text-neutral-500">
            Dica: preencha o <strong>CNPJ</strong> e clique na lupa 🔍 para buscar os dados automaticamente na Receita Federal.
          </p>
        </div>
        <div className="flex justify-end gap-2 p-5 border-t border-[#E5E5E5]">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium border border-neutral-300 hover:bg-neutral-50">
            Cancelar
          </button>
          <button onClick={salvar} disabled={loading} data-testid="btn-salvar-tomador"
            className="px-4 py-2 text-sm font-medium bg-black text-white hover:bg-neutral-800 disabled:opacity-50">
            {loading ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
}

const Label = ({ children }) => (
  <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-neutral-500 mb-1">{children}</div>
);
const Input = ({ value, onChange, mono }) => (
  <input value={value || ""} onChange={(e) => onChange(e.target.value)}
    className={`w-full border border-neutral-300 px-3 py-2 text-sm ${mono ? "font-mono" : ""} focus:outline-none focus:border-black`} />
);

const Box = ({ label, value, borderL, mono, tone }) => (
  <div className={`p-5 ${borderL ? "border-l border-[#E5E5E5]" : ""}`}>
    <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">{label}</div>
    <div className={`mt-2 text-2xl tracking-tight ${mono ? "font-mono" : "font-medium"} ${tone === "success" ? "text-[#008A00]" : tone === "error" ? "text-[#E60000]" : ""}`}>
      {value}
    </div>
  </div>
);
