import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Search, X } from "lucide-react";

/**
 * CodeCombobox — autocomplete for NBS / LC 116 codes.
 * Fetches suggestions from /codigos/{endpoint}?q= as user types.
 */
export default function CodeCombobox({ label, value, onChange, endpoint, testid, required }) {
  const [q, setQ] = useState(value || "");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [descByCode, setDescByCode] = useState({});
  const ref = useRef(null);

  useEffect(() => { setQ(value || ""); }, [value]);

  useEffect(() => {
    const t = setTimeout(() => {
      api.get(`/codigos/${endpoint}`, { params: { q } })
        .then((r) => {
          setItems(r.data);
          setDescByCode((prev) => {
            const nx = { ...prev };
            (r.data || []).forEach((it) => (nx[it.codigo] = it.descricao));
            return nx;
          });
        })
        .catch(() => setItems([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, endpoint]);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const pick = (it) => {
    setSelected(it);
    setQ(it.codigo);
    onChange(it.codigo);
    setOpen(false);
  };

  const clear = () => {
    setSelected(null);
    setQ("");
    onChange("");
  };

  const currentDesc = descByCode[value];

  return (
    <div ref={ref} className="relative">
      <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">
        {label}{required && <span className="text-[#E60000]"> *</span>}
      </label>
      <div className="relative">
        <input
          data-testid={testid}
          value={q}
          onChange={(e) => { setQ(e.target.value); onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Digite código ou descrição..."
          className="w-full px-3 py-2.5 pr-16 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {q && (
            <button type="button" onClick={clear} className="p-1 text-neutral-400 hover:text-black" data-testid={`${testid}-clear`}>
              <X size={14} />
            </button>
          )}
          <Search size={14} className="text-neutral-400" />
        </div>
      </div>
      {currentDesc && !open && (
        <div className="mt-1 text-xs text-neutral-500 leading-snug">{currentDesc}</div>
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
              <div className="font-mono text-xs text-[#002FA7] font-bold">{it.codigo}</div>
              <div className="text-xs text-neutral-600 mt-0.5 leading-snug">{it.descricao}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
