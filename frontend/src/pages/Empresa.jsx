import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { CheckCircle2, Upload, Building2, ShieldCheck, Loader2 } from "lucide-react";
import CodeCombobox from "@/components/CodeCombobox";
import MunicipioCombobox from "@/components/MunicipioCombobox";

const initial = {
  razao_social: "", nome_fantasia: "", cnpj: "", inscricao_municipal: "",
  codigo_municipio: "", endereco_logradouro: "", endereco_numero: "",
  endereco_bairro: "", endereco_cep: "", endereco_uf: "",
  codigo_nbs: "1.0201.10.00", codigo_lc116: "01.05",
  descricao_servico_padrao: "Intermediação de venda de produtos - Marketplace Shopee",
  aliquota_iss: 2.0, regime_tributario: "SIMPLES_NACIONAL",
  ambiente: "HOMOLOGACAO", serie_dps: "00001", proximo_numero_dps: 1,
};

export default function Empresa() {
  const [form, setForm] = useState(initial);
  const [empresa, setEmpresa] = useState(null);
  const [cert, setCert] = useState({ file: null, senha: "" });
  const [saving, setSaving] = useState(false);
  const [cnpjLoading, setCnpjLoading] = useState(false);

  const consultarCNPJ = async () => {
    const doc = (form.cnpj || "").replace(/\D/g, "");
    if (doc.length !== 14) return;
    setCnpjLoading(true);
    try {
      const r = await api.get(`/consulta/cnpj/${doc}`);
      const d = r.data;
      setForm((f) => ({
        ...f,
        cnpj: d.cnpj,
        razao_social: d.razao_social || f.razao_social,
        nome_fantasia: d.nome_fantasia || f.nome_fantasia,
        endereco_logradouro: d.endereco_logradouro || f.endereco_logradouro,
        endereco_numero: d.endereco_numero || f.endereco_numero,
        endereco_bairro: d.endereco_bairro || f.endereco_bairro,
        endereco_cep: d.endereco_cep || f.endereco_cep,
        endereco_uf: d.endereco_uf || f.endereco_uf,
        codigo_municipio: d.codigo_municipio || f.codigo_municipio,
        regime_tributario: d.regime_tributario || f.regime_tributario,
      }));
      toast.success(`Dados carregados da Receita: ${d.razao_social}`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Não foi possível consultar o CNPJ");
    } finally {
      setCnpjLoading(false);
    }
  };

  useEffect(() => {
    api.get("/empresa").then((r) => {
      if (r.data) { setEmpresa(r.data); setForm({ ...initial, ...r.data }); }
    });
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const method = empresa ? "put" : "post";
      const r = await api[method]("/empresa", form);
      setEmpresa(r.data);
      toast.success(empresa ? "Empresa atualizada" : "Empresa cadastrada");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Erro ao salvar");
    } finally { setSaving(false); }
  };

  const uploadCert = async (e) => {
    e.preventDefault();
    if (!cert.file || !cert.senha) return toast.error("Selecione o arquivo e informe a senha");
    const fd = new FormData();
    fd.append("arquivo", cert.file);
    fd.append("senha", cert.senha);
    try {
      const r = await api.post("/empresa/certificado", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(`Certificado válido até ${new Date(r.data.validade).toLocaleDateString("pt-BR")}`);
      const e2 = await api.get("/empresa");
      setEmpresa(e2.data);
      setCert({ file: null, senha: "" });
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Certificado inválido");
    }
  };

  const set = (k, v) => setForm({ ...form, [k]: v });

  return (
    <div className="space-y-8" data-testid="empresa-page">
      <header>
        <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-2">Configurações</div>
        <h1 className="text-4xl sm:text-5xl font-medium tracking-tighter leading-tight">Empresa emissora</h1>
        <p className="text-neutral-600 mt-3 max-w-2xl">Estes dados serão usados na composição das DPS enviadas ao Portal Nacional NFS-e.</p>
      </header>

      <form onSubmit={save} className="grid grid-cols-1 lg:grid-cols-3 gap-0 border border-[#E5E5E5] bg-white">
        <div className="col-span-2 border-r border-[#E5E5E5]">
          <SectionTitle icon={Building2} title="Dados fiscais" />
          <div className="p-6 grid grid-cols-2 gap-4">
            <Field label="Razão social" value={form.razao_social} onChange={(v) => set("razao_social", v)} testid="e-razao" full />
            <Field label="Nome fantasia" value={form.nome_fantasia} onChange={(v) => set("nome_fantasia", v)} testid="e-fantasia" />
            <div className="col-span-2">
              <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">
                CNPJ <span className="text-[#E60000]">*</span>
                <span className="ml-2 normal-case tracking-normal font-normal text-neutral-400">— preenchimento automático via Receita</span>
              </label>
              <div className="flex gap-2">
                <input
                  data-testid="e-cnpj"
                  required
                  value={form.cnpj ?? ""}
                  onChange={(e) => set("cnpj", e.target.value)}
                  onBlur={consultarCNPJ}
                  placeholder="00.000.000/0000-00"
                  className="flex-1 px-3 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
                />
                <button
                  type="button"
                  onClick={consultarCNPJ}
                  disabled={cnpjLoading}
                  data-testid="cnpj-consultar"
                  className="px-4 py-2.5 bg-black hover:bg-neutral-800 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 disabled:opacity-60 transition-colors duration-200"
                >
                  {cnpjLoading ? <Loader2 size={14} className="animate-spin" /> : "Consultar"}
                </button>
              </div>
            </div>
            <Field label="Inscrição municipal" value={form.inscricao_municipal} onChange={(v) => set("inscricao_municipal", v)} testid="e-im" />
            <MunicipioCombobox
              label="Município"
              value={form.codigo_municipio}
              uf={form.endereco_uf}
              onChange={(v) => set("codigo_municipio", v)}
              onUfChange={(v) => set("endereco_uf", v)}
              testid="e-municipio"
            />
            <Field label="Logradouro" value={form.endereco_logradouro} onChange={(v) => set("endereco_logradouro", v)} testid="e-log" full />
            <Field label="Número" value={form.endereco_numero} onChange={(v) => set("endereco_numero", v)} testid="e-num" />
            <Field label="Bairro" value={form.endereco_bairro} onChange={(v) => set("endereco_bairro", v)} testid="e-bairro" />
            <Field label="CEP" value={form.endereco_cep} onChange={(v) => set("endereco_cep", v)} testid="e-cep" />
          </div>

          <div className="border-t border-[#E5E5E5]" />
          <SectionTitle title="Configuração fiscal do serviço" />
          <div className="p-6 grid grid-cols-2 gap-4">
            <CodeCombobox label="Código NBS" value={form.codigo_nbs} onChange={(v) => set("codigo_nbs", v)} endpoint="nbs" testid="e-nbs" />
            <CodeCombobox label="Código LC 116 (cTribNac)" value={form.codigo_lc116} onChange={(v) => set("codigo_lc116", v)} endpoint="lc116" testid="e-lc116" />
            <Field label="Descrição padrão do serviço" value={form.descricao_servico_padrao} onChange={(v) => set("descricao_servico_padrao", v)} testid="e-desc" full />
            <Field label="Alíquota ISS (%)" value={form.aliquota_iss} onChange={(v) => set("aliquota_iss", parseFloat(v) || 0)} testid="e-aliq" type="number" step="0.01" />
            <SelectField label="Regime tributário" value={form.regime_tributario} onChange={(v) => set("regime_tributario", v)} testid="e-reg"
              options={[["SIMPLES_NACIONAL", "Simples Nacional"], ["MEI", "MEI"], ["LUCRO_PRESUMIDO", "Lucro Presumido"], ["LUCRO_REAL", "Lucro Real"]]} />
            <SelectField label="Ambiente" value={form.ambiente} onChange={(v) => set("ambiente", v)} testid="e-amb"
              options={[["HOMOLOGACAO", "Homologação (Produção Restrita)"], ["PRODUCAO", "Produção"]]} />
            <Field label="Série DPS" value={form.serie_dps} onChange={(v) => set("serie_dps", v)} testid="e-serie" />
            <Field label="Próximo número DPS" value={form.proximo_numero_dps} onChange={(v) => set("proximo_numero_dps", parseInt(v) || 1)} testid="e-num-dps" type="number" />
          </div>

          <div className="border-t border-[#E5E5E5] p-6 flex justify-end">
            <button type="submit" disabled={saving} data-testid="empresa-salvar"
              className="px-6 py-3 bg-[#002FA7] hover:bg-[#00247D] text-white text-sm font-medium tracking-tight transition-colors duration-200 disabled:opacity-60">
              {saving ? "Salvando..." : (empresa ? "Atualizar empresa" : "Salvar empresa")}
            </button>
          </div>
        </div>

        <div>
          <SectionTitle icon={ShieldCheck} title="Certificado A1" />
          <div className="p-6 space-y-4">
            {empresa?.certificado_uploaded ? (
              <div className="border border-[#008A00]/30 bg-[#F0FDF4] p-4">
                <div className="flex items-center gap-2 text-[#008A00] text-sm font-medium">
                  <CheckCircle2 size={16} /> Certificado carregado
                </div>
                <div className="mt-2 text-xs font-mono text-neutral-600">
                  Válido até {empresa.certificado_validade ? new Date(empresa.certificado_validade).toLocaleDateString("pt-BR") : "—"}
                </div>
              </div>
            ) : (
              <div className="text-xs text-neutral-500">Nenhum certificado enviado. Envie o arquivo .pfx e informe a senha.</div>
            )}

            <div className="pt-4 border-t border-[#E5E5E5]" />
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">Enviar / substituir</div>

            <input
              type="file"
              accept=".pfx,.p12"
              data-testid="cert-arquivo"
              onChange={(e) => setCert({ ...cert, file: e.target.files?.[0] || null })}
              className="w-full text-sm file:mr-3 file:py-2 file:px-3 file:border file:border-neutral-300 file:bg-white file:text-sm hover:file:bg-neutral-50"
            />
            <input
              type="password"
              placeholder="Senha do certificado"
              data-testid="cert-senha"
              value={cert.senha}
              onChange={(e) => setCert({ ...cert, senha: e.target.value })}
              className="w-full px-3 py-2.5 border border-neutral-300 text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
            />
            <button onClick={uploadCert} type="button" data-testid="cert-upload"
              className="w-full px-4 py-3 bg-black hover:bg-neutral-800 text-white text-sm font-medium tracking-tight flex items-center justify-center gap-2 transition-colors duration-200">
              <Upload size={16} /> Enviar certificado
            </button>
            <div className="text-xs text-neutral-500 leading-relaxed">
              O arquivo é armazenado com criptografia. Necessário para assinar as DPS enviadas ao Portal Nacional.
            </div>
          </div>
        </div>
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

const Field = ({ label, value, onChange, testid, type = "text", step, required, full }) => (
  <div className={full ? "col-span-2" : ""}>
    <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">{label}{required && <span className="text-[#E60000]"> *</span>}</label>
    <input
      type={type} step={step} required={required} data-testid={testid}
      value={value ?? ""} onChange={(e) => onChange(e.target.value)}
      className="w-full px-3 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
    />
  </div>
);

const SelectField = ({ label, value, onChange, options, testid }) => (
  <div>
    <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">{label}</label>
    <select data-testid={testid} value={value} onChange={(e) => onChange(e.target.value)}
      className="w-full px-3 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]">
      {options.map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
    </select>
  </div>
);

