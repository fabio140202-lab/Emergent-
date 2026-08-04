import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Upload, FileSpreadsheet, ArrowRight, X } from "lucide-react";

export default function UploadLote() {
  const nav = useNavigate();
  const [empresa, setEmpresa] = useState(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [emitindo, setEmitindo] = useState(false);
  const drag = useRef(false);
  const inputRef = useRef(null);

  useEffect(() => { api.get("/empresa").then((r) => setEmpresa(r.data)); }, []);

  const handleFile = async (f) => {
    if (!f) return;
    setFile(f); setPreview(null); setLoading(true);
    const fd = new FormData();
    fd.append("arquivo", f);
    try {
      const r = await api.post("/csv/preview", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setPreview(r.data);
      if (r.data.avisos?.length) r.data.avisos.forEach((a) => toast.warning(a));
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Falha ao processar o arquivo");
    } finally { setLoading(false); }
  };

  const emitir = async () => {
    if (!preview?.linhas?.length) return toast.error("Nenhuma linha para emitir");
    if (!empresa) return toast.error("Empresa não cadastrada");
    if (!empresa.certificado_uploaded) return toast.error("Envie o certificado A1 antes");
    setEmitindo(true);
    try {
      const r = await api.post("/lotes", {
        empresa_id: empresa.id,
        nome_arquivo: preview.nome_arquivo,
        notas: preview.linhas,
      });
      toast.success(`Lote criado: ${r.data.total} notas em processamento`);
      nav(`/lotes/${r.data.lote_id}`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Falha ao criar lote");
    } finally { setEmitindo(false); }
  };

  const brl = (v) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <div className="space-y-8" data-testid="upload-page">
      <header>
        <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-2">Novo lote</div>
        <h1 className="text-4xl sm:text-5xl font-medium tracking-tighter leading-tight">Emitir NFS-e em lote</h1>
        <p className="text-neutral-600 mt-3 max-w-2xl">Faça upload da planilha de <b>repasses financeiros da Shopee</b>. O sistema detecta as colunas de pedido, valor, comprador e data automaticamente.</p>
      </header>

      {!preview && (
        <div
          onDragOver={(e) => { e.preventDefault(); drag.current = true; }}
          onDragLeave={() => (drag.current = false)}
          onDrop={(e) => { e.preventDefault(); handleFile(e.dataTransfer.files?.[0]); }}
          onClick={() => inputRef.current?.click()}
          data-testid="dropzone"
          className="border-2 border-dashed border-[#002FA7]/40 hover:border-[#002FA7] bg-white p-16 flex flex-col items-center justify-center cursor-pointer transition-colors duration-200"
        >
          <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls" hidden onChange={(e) => handleFile(e.target.files?.[0])} data-testid="file-input" />
          <Upload size={48} className="text-[#002FA7]" strokeWidth={1.25} />
          <div className="mt-4 text-lg font-medium tracking-tight">Arraste sua planilha aqui ou clique para selecionar</div>
          <div className="mt-2 text-sm text-neutral-500 font-mono">.csv .xlsx .xls · Relatório de repasses financeiros</div>
          {loading && <div className="mt-6 text-xs font-mono tracking-widest text-neutral-500">PROCESSANDO...</div>}
        </div>
      )}

      {preview && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-0 border border-[#E5E5E5] bg-white">
            <Box label="Arquivo" value={preview.nome_arquivo} mono />
            <Box label="Linhas" value={preview.total} borderL />
            <Box label="Valor total" value={brl(preview.valor_total)} borderL />
            <div className="p-6 border-l border-[#E5E5E5] flex items-center gap-2">
              <button onClick={() => { setFile(null); setPreview(null); }} data-testid="cancelar-preview"
                className="flex-1 px-3 py-2.5 border border-neutral-300 text-sm hover:bg-neutral-50 flex items-center justify-center gap-2">
                <X size={14} /> Cancelar
              </button>
              <button onClick={emitir} disabled={emitindo} data-testid="emitir-lote"
                className="flex-1 px-3 py-2.5 bg-[#002FA7] hover:bg-[#00247D] text-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60">
                {emitindo ? "Enviando..." : "Emitir"} <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <div className="border border-[#E5E5E5] bg-white">
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center gap-2">
              <FileSpreadsheet size={16} className="text-neutral-500" />
              <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">Pré-visualização — primeiras {Math.min(preview.linhas.length, 100)} linhas</div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-neutral-50 border-b border-[#E5E5E5]">
                    <th className="px-4 py-2 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Pedido Shopee</th>
                    <th className="px-4 py-2 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Comprador</th>
                    <th className="px-4 py-2 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Doc.</th>
                    <th className="px-4 py-2 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">Competência</th>
                    <th className="px-4 py-2 text-right text-xs font-bold uppercase tracking-wider text-neutral-500">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.linhas.slice(0, 100).map((r, i) => (
                    <tr key={i} className="border-b border-[#F0F0F0] hover:bg-neutral-50" data-testid={`preview-row-${i}`}>
                      <td className="px-4 py-2 font-mono text-xs">{r.referencia_shopee}</td>
                      <td className="px-4 py-2">{r.tomador_nome}</td>
                      <td className="px-4 py-2 font-mono text-xs text-neutral-500">{r.tomador_documento || "—"}</td>
                      <td className="px-4 py-2 font-mono text-xs text-neutral-500">{r.data_competencia}</td>
                      <td className="px-4 py-2 text-right font-mono">{brl(r.valor_servico)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const Box = ({ label, value, mono, borderL }) => (
  <div className={`p-6 ${borderL ? "border-l border-[#E5E5E5]" : ""}`}>
    <div className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">{label}</div>
    <div className={`mt-2 text-lg tracking-tight ${mono ? "font-mono text-sm truncate" : "font-medium"}`}>{value}</div>
  </div>
);
