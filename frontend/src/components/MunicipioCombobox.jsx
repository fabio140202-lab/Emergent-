import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Search, X, MapPin } from "lucide-react";

/**
 * MunicipioCombobox — autocomplete de municípios brasileiros via IBGE.
 * Ao selecionar, retorna o código IBGE do município.
 */
export default function MunicipioCombobox({ label, value, uf, onChange, onUfChange, testid }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [selectedName, setSelectedName] = useState("");
  const ref = useRef(null);

  // Ao mudar UF, limpa input e items
  useEffect(() => {
    setItems([]);
    setQ("");
    setSelectedName("");
  }, [uf]);

  // Se receber value (código) mas não temos nome, busca
  useEffect(() => {
    if (value && !q && uf) {
      api.get(`/municipios`, { params: { uf, codigo: value } })
        .then((r) => {
          if (r.data && r.data[0]) {
            setSelectedName(r.data[0].nome);
            setQ(r.data[0].nome);
          }
        })
        .catch(() => {});
    }
  }, [value, uf]);

  useEffect(() => {
    if (!uf) return;
    const t = setTimeout(() => {
      api.get(`/municipios`, { params: { uf, q } })
        .then((r) => setItems(r.data || []))
        .catch(() => setItems([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, uf]);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const pick = (it) => {
    setSelectedName(it.nome);
    setQ(it.nome);
    onChange(String(it.codigo));
    setOpen(false);
  };

  const clear = () => {
    setSelectedName("");
    setQ("");
    onChange("");
  };

  return (
    <div ref={ref} className="relative col-span-2">
      <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">
        {label} <span className="normal-case tracking-normal font-normal text-neutral-400">— autocomplete IBGE</span>
      </label>
      <div className="flex gap-2">
        <select
          value={uf || ""}
          onChange={(e) => onUfChange && onUfChange(e.target.value)}
          data-testid={`${testid}-uf`}
          className="w-24 px-2 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
        >
          <option value="">UF</option>
          {["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"].map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>
        <div className="relative flex-1">
          <input
            data-testid={testid}
            disabled={!uf}
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            placeholder={uf ? "Digite o nome do município..." : "Selecione a UF primeiro"}
            className="w-full px-3 py-2.5 pr-16 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7] disabled:bg-neutral-50 disabled:text-neutral-400"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {q && (
              <button type="button" onClick={clear} className="p-1 text-neutral-400 hover:text-black" data-testid={`${testid}-clear`}>
                <X size={14} />
              </button>
            )}
            <MapPin size={14} className="text-neutral-400" />
          </div>
        </div>
      </div>
      {value && !open && selectedName && (
        <div className="mt-1 text-xs text-neutral-500 leading-snug font-mono">Código IBGE: {value}</div>
      )}
      {open && items.length > 0 && (
        <div className="absolute z-20 top-full left-0 right-0 mt-1 max-h-64 overflow-y-auto border border-neutral-300 bg-white shadow-[4px_4px_0_rgba(0,0,0,1)]" data-testid={`${testid}-dropdown`}>
          {items.map((it) => (
            <button
              key={it.codigo}
              type="button"
              onClick={() => pick(it)}
              data-testid={`${testid}-opt-${it.codigo}`}
              className="w-full text-left px-3 py-2 hover:bg-[#EFF6FF] border-b border-neutral-100 last:border-b-0 transition-colors duration-150"
            >
              <div className="text-sm">{it.nome}</div>
              <div className="text-xs font-mono text-neutral-500 mt-0.5">IBGE {it.codigo}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
