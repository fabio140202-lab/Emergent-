import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { FileText, Loader2, User, DollarSign } from "lucide-react";

const today = () => new Date().toISOString().slice(0, 10);

export default function NovaNota() {
  const nav = useNavigate();
  const [empresa, setEmpresa] = useState(null);
  const [emitindo, setEmitindo] = useState(false);
  const [form, setForm] = useState({
    tomador_nome: "",
    tomador_documento: "",
    valor_servico: "",
    descricao: "",
    data_competencia: today(),
    referencia_shopee: "",
  });

  useEffect(() => { api.get("/empresa").then((r) => setEmpresa(r.data)); }, []);

  const set = (k, v) => setForm({ ...form, [k]: v });

  const emitir = async (e) => {
    e.preventDefault();
    if (!empresa) return toast.error("Cadastre a empresa antes");
    if (!empresa.certificado_uploaded) return toast.error("Envie o certificado A1 antes");
    const v = parseFloat(String(form.valor_servico).replace(",", "."));
    if (!v || v <= 0) return toast.error("Valor do serviço inválido");
    if (!form.descricao) return toast.error("Descrição é obrigatória");

    setEmitindo(true);
    try {
      const r = await api.post("/lotes", {
        empresa_id: empresa.id,
        nome_arquivo: `nota-individual-${Date.now()}`,
        notas: [{
          tomador_nome: form.tomador_nome || "Consumidor",
          tomador_documento: form.tomador_documento || "",
          valor_servico: v,
          descricao: form.descricao,
          data_competencia: form.data_competencia,
          referencia_shopee: form.referencia_shopee || "",
        }],
      });
      toast.success("Nota enviada para emissão");
      nav(`/lotes/${r.data.lote_id}`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Falha ao emitir");
    } finally {
      setEmitindo(false);
    }
  };

  const brl = (v) => {
    const n = parseFloat(String(v).replace(",", "."));
    return isNaN(n) ? "R$ 0,00" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  };

  return (
    <div className="space-y-8" data-testid="nova-nota-page">
      <header>
        <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-2">Emissão individual</div>
        <h1 className="text-4xl sm:text-5xl font-medium tracking-tighter leading-tight">Nova NFS-e</h1>
        <p className="text-neutral-600 mt-3 max-w-2xl">
          Emita uma única nota fiscal de serviço, sem precisar de planilha. Os dados fiscais da empresa (NBS, LC 116, alíquota) são carregados automaticamente.
        </p>
      </header>

      {!empresa?.certificado_uploaded && (
        <div className="border-2 border-[#FFB800] bg-[#FFFBEB] p-4">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#B45309]">
            {!empresa ? "Cadastre a empresa" : "Envie o certificado A1"} em Configurações antes de emitir.
          </div>
        </div>
      )}

      <form onSubmit={emitir} className="grid grid-cols-1 lg:grid-cols-3 gap-0 border border-[#E5E5E5] bg-white">
        <div className="col-span-2 border-r border-[#E5E5E5]">
          <SectionTitle icon={User} title="Tomador do serviço" />
          <div className="p-6 grid grid-cols-2 gap-4">
            <Field label="Nome / Razão social do tomador" value={form.tomador_nome} onChange={(v) => set("tomador_nome", v)} testid="n-tomador-nome" full />
            <Field label="CPF / CNPJ do tomador" value={form.tomador_documento} onChange={(v) => set("tomador_documento", v)} testid="n-tomador-doc" />
            <Field label="Referência interna (ex: pedido Shopee)" value={form.referencia_shopee} onChange={(v) => set("referencia_shopee", v)} testid="n-ref" />
          </div>

          <div className="border-t border-[#E5E5E5]" />
          <SectionTitle icon={DollarSign} title="Serviço e valor" />
          <div className="p-6 grid grid-cols-2 gap-4">
            <Field label="Descrição do serviço" value={form.descricao} onChange={(v) => set("descricao", v)} testid="n-descricao" full required />
            <Field label="Valor do serviço (R$)" value={form.valor_servico} onChange={(v) => set("valor_servico", v)} testid="n-valor" type="text" required />
            <Field label="Data de competência" value={form.data_competencia} onChange={(v) => set("data_competencia", v)} testid="n-data" type="date" required />
          </div>

          <div className="border-t border-[#E5E5E5] p-6 flex items-center justify-between">
            <div className="text-xs text-neutral-500">
              Alíquota ISS aplicada: <span className="font-mono text-black">{empresa?.aliquota_iss ?? "—"}%</span> · NBS: <span className="font-mono text-black">{empresa?.codigo_nbs ?? "—"}</span>
            </div>
            <button type="submit" disabled={emitindo || !empresa?.certificado_uploaded} data-testid="nova-nota-emitir"
              className="px-6 py-3 bg-[#002FA7] hover:bg-[#00247D] text-white text-sm font-medium tracking-tight transition-colors duration-200 disabled:opacity-60 flex items-center gap-2">
              {emitindo ? <><Loader2 size={16} className="animate-spin" /> Emitindo...</> : "Emitir NFS-e"}
            </button>
          </div>
        </div>

        <aside className="p-6 bg-neutral-50">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 mb-4">Resumo da nota</div>
          <div className="space-y-4 font-mono text-sm">
            <SumLine label="Emissor" value={empresa?.razao_social || "—"} />
            <SumLine label="Ambiente" value={empresa?.ambiente || "—"} />
            <SumLine label="Tomador" value={form.tomador_nome || "—"} />
            <SumLine label="Documento" value={form.tomador_documento || "—"} />
            <SumLine label="Competência" value={form.data_competencia} />
            <SumLine label="Descrição" value={form.descricao || "—"} />
            <div className="border-t border-[#E5E5E5] pt-4">
              <div className="text-xs uppercase tracking-widest text-neutral-500">Valor total</div>
              <div className="text-3xl font-medium tracking-tight" data-testid="nova-nota-total">{brl(form.valor_servico)}</div>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}

const SectionTitle = ({ title, icon: Icon }) => (
  <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center gap-2">
    {Icon ? <Icon size={16} className="text-neutral-500" /> : null}
    <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">{title}</div>
  </div>
);

const Field = ({ label, value, onChange, testid, type = "text", required, full }) => (
  <div className={full ? "col-span-2" : ""}>
    <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">
      {label}{required && <span className="text-[#E60000]"> *</span>}
    </label>
    <input
      type={type} required={required} data-testid={testid}
      value={value ?? ""} onChange={(e) => onChange(e.target.value)}
      className="w-full px-3 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
    />
  </div>
);

const SumLine = ({ label, value }) => (
  <div>
    <div className="text-xs uppercase tracking-widest text-neutral-500">{label}</div>
    <div className="truncate">{value}</div>
  </div>
);
