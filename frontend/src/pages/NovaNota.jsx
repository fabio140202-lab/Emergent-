import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Loader2, User, DollarSign, MapPin, Search, Eye, X, FileText, Code } from "lucide-react";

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
  const [preview, setPreview] = useState(null); // {xml, dps_id, prestador, ...}
  const [gerandoPreview, setGerandoPreview] = useState(false);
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

  const gerarPreview = async () => {
    const v = parseFloat(String(form.valor_servico).replace(",", "."));
    if (!v || v <= 0) return toast.error("Valor do serviço inválido");
    if (!form.descricao) return toast.error("Preencha a descrição");
    try {
      setGerandoPreview(true);
      const { data } = await api.post("/notas/preview", {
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
      });
      setPreview({ ...data, form });
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Falha ao gerar prévia");
    } finally {
      setGerandoPreview(false);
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

          <div className="border-t border-[#E5E5E5] p-6 flex items-center justify-between flex-wrap gap-3">
            <div className="text-xs text-neutral-500">
              Alíquota ISS aplicada: <span className="font-mono text-black">{empresa?.aliquota_iss ?? "—"}%</span> · cTribNac: <span className="font-mono text-black">{empresa?.codigo_lc116 ?? "—"}</span>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={gerarPreview} disabled={gerandoPreview} data-testid="nova-nota-preview"
                className="px-5 py-3 border border-neutral-300 hover:bg-neutral-50 text-sm font-medium tracking-tight flex items-center gap-2 disabled:opacity-60">
                {gerandoPreview ? <><Loader2 size={16} className="animate-spin" /> Gerando...</> : <><Eye size={16} /> Ver prévia</>}
              </button>
              <button type="submit" disabled={emitindo || !empresa?.certificado_uploaded} data-testid="nova-nota-emitir"
                className="px-6 py-3 bg-[#002FA7] hover:bg-[#00247D] text-white text-sm font-medium tracking-tight transition-colors duration-200 disabled:opacity-60 flex items-center gap-2">
                {emitindo ? <><Loader2 size={16} className="animate-spin" /> Emitindo...</> : "Emitir NFS-e"}
              </button>
            </div>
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

      {preview && (
        <PreviaNotaModal
          preview={preview}
          empresa={empresa}
          onClose={() => setPreview(null)}
          onEmitir={() => { setPreview(null); document.querySelector('[data-testid="nova-nota-emitir"]')?.click(); }}
        />
      )}
    </div>
  );
}

function PreviaNotaModal({ preview, empresa, onClose, onEmitir }) {
  const [tab, setTab] = useState("visual"); // visual | xml
  const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const f = preview.form || {};
  const p = preview.prestador || {};
  const valor = parseFloat(String(f.valor_servico).replace(",", ".")) || 0;
  const aliq = Number(p.aliquota_sn || 0);
  const iss = (valor * aliq / 100);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" data-testid="modal-previa-nota">
      <div className="bg-white border border-[#E5E5E5] w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-[#E5E5E5]">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Prévia — sem emitir</div>
            <h2 className="text-2xl font-medium tracking-tight mt-1">Como sua NFS-e vai ser gerada</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-neutral-100"><X size={18} /></button>
        </div>

        <div className="flex border-b border-[#E5E5E5]">
          <TabBtn active={tab==='visual'} onClick={() => setTab('visual')} icon={FileText}>Visualização</TabBtn>
          <TabBtn active={tab==='xml'} onClick={() => setTab('xml')} icon={Code}>XML da DPS</TabBtn>
          <div className="ml-auto flex items-center gap-3 pr-4 text-xs font-mono text-neutral-500">
            <span>Ambiente: <span className={preview.ambiente === 'PRODUCAO' ? 'text-[#B45309] font-bold' : 'text-neutral-800'}>{preview.ambiente}</span></span>
            <span>·</span>
            <span>DPS: {preview.dps_id}</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-neutral-50">
          {tab === 'visual' && (
            <div className="max-w-3xl mx-auto bg-white border border-[#E5E5E5] shadow-sm">
              <div className="p-6 border-b border-[#E5E5E5] bg-gradient-to-b from-neutral-50 to-white">
                <div className="flex items-start justify-between gap-6">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-neutral-500">Nota Fiscal de Serviço Eletrônica</div>
                    <div className="text-3xl font-medium tracking-tighter mt-1">NFS-e Nacional</div>
                    <div className="text-xs font-mono text-neutral-500 mt-2">
                      DPS Nº {preview.numero_dps_previsto} · Série {preview.serie_dps}
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-neutral-500 uppercase tracking-widest">Prévia (não emitida)</div>
                    <div className="text-2xl font-medium tracking-tight mt-1">{brl(valor)}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-0 border-b border-[#E5E5E5]">
                <PreviewBlock title="Prestador do serviço">
                  <PreviewLine label="Razão social">{p.razao_social}</PreviewLine>
                  <PreviewLine label="CNPJ" mono>{formatDoc(p.cnpj || "")}</PreviewLine>
                  <PreviewLine label="Inscrição Municipal" mono>{p.inscricao_municipal || "—"}</PreviewLine>
                  <PreviewLine label="Regime tributário">{p.regime_tributario}</PreviewLine>
                </PreviewBlock>
                <PreviewBlock title="Tomador do serviço" borderL>
                  <PreviewLine label="Nome / Razão social">{f.tomador_nome || "—"}</PreviewLine>
                  <PreviewLine label="CPF / CNPJ" mono>{formatDoc(f.tomador_documento || "") || "—"}</PreviewLine>
                  <PreviewLine label="Endereço">
                    {f.tomador_logradouro
                      ? `${f.tomador_logradouro}, ${f.tomador_numero || "s/n"}${f.tomador_complemento ? ", " + f.tomador_complemento : ""} — ${f.tomador_bairro || ""}`
                      : "—"}
                  </PreviewLine>
                  <PreviewLine label="CEP / Município / UF" mono>
                    {(f.tomador_cep || "—")} · {(f.tomador_codigo_municipio || "—")} · {(f.tomador_uf || "—")}
                  </PreviewLine>
                </PreviewBlock>
              </div>

              <div className="p-6 border-b border-[#E5E5E5]">
                <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-500">Descrição do serviço</div>
                <div className="text-sm mt-2 whitespace-pre-wrap">{f.descricao || "—"}</div>
                <div className="grid grid-cols-4 gap-4 mt-4 pt-4 border-t border-[#F0F0F0] text-xs">
                  <div>
                    <div className="text-neutral-500 uppercase tracking-widest">Competência</div>
                    <div className="font-mono mt-1">{f.data_competencia}</div>
                  </div>
                  <div>
                    <div className="text-neutral-500 uppercase tracking-widest">Cód. LC 116</div>
                    <div className="font-mono mt-1">{p.codigo_lc116 || "—"}</div>
                  </div>
                  <div>
                    <div className="text-neutral-500 uppercase tracking-widest">Cód. NBS</div>
                    <div className="font-mono mt-1">{p.codigo_nbs || "—"}</div>
                  </div>
                  <div>
                    <div className="text-neutral-500 uppercase tracking-widest">Alíquota</div>
                    <div className="font-mono mt-1">{aliq}%</div>
                  </div>
                </div>
              </div>

              <div className="p-6 bg-neutral-50">
                <div className="flex items-end justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-500">Valor do serviço</div>
                    <div className="text-3xl font-medium tracking-tight">{brl(valor)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-500">ISS aproximado ({aliq}%)</div>
                    <div className="text-lg font-mono">{brl(iss)}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'xml' && (
            <div className="max-w-4xl mx-auto">
              <div className="text-xs text-neutral-500 mb-2 font-mono">
                Este é exatamente o XML da DPS que será assinado com seu certificado A1 e enviado ao SEFIN Nacional.
              </div>
              <pre className="bg-white border border-[#E5E5E5] p-4 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed" data-testid="previa-xml">
                {formatXml(preview.xml)}
              </pre>
              <button onClick={() => { navigator.clipboard.writeText(preview.xml); toast.success('XML copiado!'); }}
                className="mt-3 px-3 py-1.5 text-xs border border-neutral-300 hover:bg-neutral-50">
                Copiar XML
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between p-5 border-t border-[#E5E5E5]">
          <div className="text-xs text-neutral-500">
            {preview.ambiente === 'PRODUCAO'
              ? <span className="text-[#B45309]">⚠️ Ambiente de PRODUÇÃO — ao emitir, uma NFS-e real será gerada.</span>
              : <span>🧪 Ambiente de HOMOLOGAÇÃO — nenhuma nota fiscal real será emitida.</span>}
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 text-sm font-medium border border-neutral-300 hover:bg-neutral-50">
              Voltar e editar
            </button>
            <button onClick={onEmitir} data-testid="previa-confirmar-emitir"
              className="px-5 py-2 text-sm font-medium bg-[#002FA7] hover:bg-[#00247D] text-white">
              Confirmar e emitir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const TabBtn = ({ active, onClick, icon: Icon, children }) => (
  <button onClick={onClick} className={`px-5 py-3 text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${active ? 'bg-black text-white' : 'text-neutral-500 hover:bg-neutral-50'}`}>
    <Icon size={13} /> {children}
  </button>
);

const PreviewBlock = ({ title, children, borderL }) => (
  <div className={`p-5 ${borderL ? "border-l border-[#E5E5E5]" : ""}`}>
    <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-500 mb-3">{title}</div>
    <div className="space-y-2">{children}</div>
  </div>
);
const PreviewLine = ({ label, children, mono }) => (
  <div>
    <div className="text-[10px] uppercase tracking-widest text-neutral-400">{label}</div>
    <div className={`text-sm ${mono ? "font-mono" : ""} truncate`}>{children}</div>
  </div>
);

function formatXml(xml) {
  if (!xml) return "";
  try {
    // Indenta usando o browser DOMParser + XMLSerializer
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, "application/xml");
    const raw = new XMLSerializer().serializeToString(doc);
    // Simples pretty-print baseado em quebras
    return raw
      .replace(/></g, ">\n<")
      .split("\n")
      .map((line, i, all) => {
        // indenta baseado no nivel
        let depth = 0;
        for (let j = 0; j < i; j++) {
          const l = all[j];
          if (/^<[^!?/][^>]*[^/]>$/.test(l)) depth++;
          else if (/^<\//.test(l)) depth--;
        }
        if (/^<\//.test(line)) depth--;
        return "  ".repeat(Math.max(0, depth)) + line;
      })
      .join("\n");
  } catch {
    return xml;
  }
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
