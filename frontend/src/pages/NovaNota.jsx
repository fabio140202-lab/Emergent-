import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Loader2, User, DollarSign, MapPin, Search } from "lucide-react";

const today = () => new Date().toISOString().slice(0, 10);
const onlyDigits = (s) => (s || "").replace(/\D/g, "");
const formatDoc = (raw) => {
  const d = onlyDigits(raw);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return raw;
};
const formatCep = (raw) => {
  const d = onlyDigits(raw);
  if (d.length === 8) return d.replace(/(\d{5})(\d{3})/, "$1-$2");
  return raw;
};

export default function NovaNota() {
  const nav = useNavigate();
  const [empresa, setEmpresa] = useState(null);
  const [emitindo, setEmitindo] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [form, setForm] = useState({
    tomador_nome: "",
    tomador_documento: "",
    valor_servico: "",
    descricao: "",
    data_competencia: today(),
    referencia_shopee: "",
    // endereço do tomador
    tomador_cep: "",
    tomador_logradouro: "",
    tomador_numero: "",
    tomador_complemento: "",
    tomador_bairro: "",
    tomador_uf: "",
    tomador_codigo_municipio: "",
  });
  const lastCnpjLookup = useRef("");

  useEffect(() => { api.get("/empresa").then((r) => setEmpresa(r.data)); }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // Busca automática ao completar 14 dígitos no CNPJ
  const buscarCnpj = async (doc) => {
    const d = onlyDigits(doc);
    if (d.length !== 14) {
      toast.error("Digite um CNPJ com 14 dígitos");
      return;
    }
    if (lastCnpjLookup.current === d) return; // evita chamada dupla
    lastCnpjLookup.current = d;
    try {
      setBuscando(true);
      const { data } = await api.get(`/consulta/cnpj/${d}`);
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
      toast.success(`✓ ${data.razao_social || "Dados"} preenchidos automaticamente`);
    } catch (err) {
      lastCnpjLookup.current = ""; // permite tentar de novo
      toast.error(err?.response?.data?.detail || "CNPJ não encontrado na Receita");
    } finally {
      setBuscando(false);
    }
  };

  // Debounce: quando o usuário terminar de digitar 14 dígitos no CNPJ,
  // faz a busca automática após 400 ms.
  const onDocumentoChange = (v) => {
    set("tomador_documento", v);
    const d = onlyDigits(v);
    if (d.length === 14 && d !== lastCnpjLookup.current) {
      clearTimeout(onDocumentoChange._t);
      onDocumentoChange._t = setTimeout(() => buscarCnpj(v), 400);
    }
    if (d.length < 14) lastCnpjLookup.current = "";
  };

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
          tomador_documento: onlyDigits(form.tomador_documento),
          valor_servico: v,
          descricao: form.descricao,
          data_competencia: form.data_competencia,
          referencia_shopee: form.referencia_shopee || "",
          tomador_codigo_municipio: form.tomador_codigo_municipio || "",
          tomador_cep: onlyDigits(form.tomador_cep),
          tomador_logradouro: form.tomador_logradouro || "",
          tomador_numero: form.tomador_numero || "",
          tomador_complemento: form.tomador_complemento || "",
          tomador_bairro: form.tomador_bairro || "",
          tomador_uf: form.tomador_uf || "",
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

  const docLen = onlyDigits(form.tomador_documento).length;

  return (
    <div className="space-y-8" data-testid="nova-nota-page">
      <header>
        <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-2">Emissão individual</div>
        <h1 className="text-4xl sm:text-5xl font-medium tracking-tighter leading-tight">Nova NFS-e</h1>
        <p className="text-neutral-600 mt-3 max-w-2xl">
          Emita uma única nota fiscal. <strong>Digite o CNPJ do tomador</strong> e os dados de endereço são carregados automaticamente da Receita Federal.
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
          <div className="p-6 grid grid-cols-6 gap-4">
            <div className="col-span-6 md:col-span-2">
              <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">
                CPF / CNPJ do tomador
              </label>
              <div className="relative">
                <input
                  data-testid="n-tomador-doc"
                  value={form.tomador_documento}
                  onChange={(e) => onDocumentoChange(e.target.value)}
                  onBlur={(e) => {
                    const d = onlyDigits(e.target.value);
                    if (d.length === 14 && d !== lastCnpjLookup.current) buscarCnpj(e.target.value);
                    if (d.length === 14 || d.length === 11) set("tomador_documento", formatDoc(e.target.value));
                  }}
                  placeholder="00.000.000/0000-00"
                  className="w-full px-3 py-2.5 pr-10 border border-neutral-300 bg-white text-sm font-mono focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
                />
                <button type="button" onClick={() => buscarCnpj(form.tomador_documento)} disabled={buscando || docLen !== 14}
                  title="Buscar dados na Receita Federal"
                  className="absolute right-1 top-1 h-8 w-8 flex items-center justify-center hover:bg-neutral-100 disabled:opacity-40">
                  {buscando ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                </button>
              </div>
              <div className="text-[10px] text-neutral-500 mt-1">
                {docLen === 14 ? "CNPJ — busca automática ativa" : docLen === 11 ? "CPF" : "Digite CPF ou CNPJ"}
              </div>
            </div>

            <Field className="col-span-6 md:col-span-4" label="Nome / Razão social" value={form.tomador_nome} onChange={(v) => set("tomador_nome", v)} testid="n-tomador-nome" />

            <Field className="col-span-6" label="Referência interna (ex: pedido Shopee)" value={form.referencia_shopee} onChange={(v) => set("referencia_shopee", v)} testid="n-ref" />
          </div>

          <div className="border-t border-[#E5E5E5]" />
          <SectionTitle icon={MapPin} title="Endereço do tomador" hint="preenchido automaticamente após buscar o CNPJ" />
          <div className="p-6 grid grid-cols-6 gap-4">
            <Field className="col-span-2 md:col-span-2" label="CEP" value={form.tomador_cep} onChange={(v) => set("tomador_cep", v)} mono
              onBlur={() => set("tomador_cep", formatCep(form.tomador_cep))} testid="n-tom-cep" />
            <Field className="col-span-4 md:col-span-4" label="Logradouro" value={form.tomador_logradouro} onChange={(v) => set("tomador_logradouro", v)} testid="n-tom-lgr" />
            <Field className="col-span-3 md:col-span-1" label="Número" value={form.tomador_numero} onChange={(v) => set("tomador_numero", v)} testid="n-tom-nro" />
            <Field className="col-span-3 md:col-span-2" label="Complemento" value={form.tomador_complemento} onChange={(v) => set("tomador_complemento", v)} testid="n-tom-cpl" />
            <Field className="col-span-6 md:col-span-3" label="Bairro" value={form.tomador_bairro} onChange={(v) => set("tomador_bairro", v)} testid="n-tom-bai" />
            <Field className="col-span-2 md:col-span-1" label="UF" value={form.tomador_uf} onChange={(v) => set("tomador_uf", v.toUpperCase().slice(0, 2))} mono testid="n-tom-uf" />
            <Field className="col-span-4 md:col-span-2" label="Cód. IBGE Município" value={form.tomador_codigo_municipio} onChange={(v) => set("tomador_codigo_municipio", v)} mono testid="n-tom-mun" />
          </div>

          <div className="border-t border-[#E5E5E5]" />
          <SectionTitle icon={DollarSign} title="Serviço e valor" />
          <div className="p-6 grid grid-cols-6 gap-4">
            <Field className="col-span-6" label="Descrição do serviço" value={form.descricao} onChange={(v) => set("descricao", v)} testid="n-descricao" required />
            <Field className="col-span-6 md:col-span-3" label="Valor do serviço (R$)" value={form.valor_servico} onChange={(v) => set("valor_servico", v)} testid="n-valor" required />
            <Field className="col-span-6 md:col-span-3" label="Data de competência" value={form.data_competencia} onChange={(v) => set("data_competencia", v)} testid="n-data" type="date" required />
          </div>

          <div className="border-t border-[#E5E5E5] p-6 flex items-center justify-between">
            <div className="text-xs text-neutral-500">
              Alíquota ISS aplicada: <span className="font-mono text-black">{empresa?.aliquota_iss ?? "—"}%</span> · cTribNac: <span className="font-mono text-black">{empresa?.codigo_lc116 ?? "—"}</span>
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
            <SumLine label="Ambiente" value={empresa?.ambiente || "—"} tone={empresa?.ambiente === "PRODUCAO" ? "warn" : ""} />
            <SumLine label="Tomador" value={form.tomador_nome || "—"} />
            <SumLine label="Documento" value={form.tomador_documento || "—"} />
            <SumLine label="Endereço" value={
              form.tomador_logradouro
                ? `${form.tomador_logradouro}, ${form.tomador_numero || "s/n"} — ${form.tomador_bairro || ""}`
                : "—"
            } />
            <SumLine label="Município / UF" value={
              form.tomador_codigo_municipio
                ? `${form.tomador_codigo_municipio} / ${form.tomador_uf || ""}`
                : "—"
            } />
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

const SectionTitle = ({ title, icon: Icon, hint }) => (
  <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center gap-2">
    {Icon ? <Icon size={16} className="text-neutral-500" /> : null}
    <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">{title}</div>
    {hint && <div className="ml-2 text-[10px] text-neutral-400 tracking-normal">— {hint}</div>}
  </div>
);

const Field = ({ label, value, onChange, testid, type = "text", required, className = "", mono, onBlur }) => (
  <div className={className}>
    <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">
      {label}{required && <span className="text-[#E60000]"> *</span>}
    </label>
    <input
      type={type} required={required} data-testid={testid}
      value={value ?? ""} onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      className={`w-full px-3 py-2.5 border border-neutral-300 bg-white text-sm ${mono ? "font-mono" : ""} focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]`}
    />
  </div>
);

const SumLine = ({ label, value, tone }) => (
  <div>
    <div className="text-xs uppercase tracking-widest text-neutral-500">{label}</div>
    <div className={`truncate ${tone === "warn" ? "text-[#B45309]" : ""}`}>{value}</div>
  </div>
);
