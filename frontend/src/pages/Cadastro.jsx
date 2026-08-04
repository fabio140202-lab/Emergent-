import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { FileText, ArrowRight } from "lucide-react";

export default function Cadastro() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ nome: "", email: "", senha: "" });
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(form.nome, form.email, form.senha);
      toast.success("Conta criada! Complete os dados da empresa.");
      nav("/empresa");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Falha no cadastro");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F9FA] grid-line flex items-center justify-center p-8">
      <div className="w-full max-w-md bg-white border border-[#E5E5E5] p-8">
        <div className="flex items-center gap-2 mb-8">
          <div className="w-8 h-8 bg-[#002FA7] flex items-center justify-center">
            <FileText size={16} className="text-white" strokeWidth={2} />
          </div>
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">NFS-e Nacional</div>
        </div>

        <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-2">Novo cadastro</div>
        <h2 className="text-3xl font-medium tracking-tight mb-8">Criar sua conta</h2>

        <form onSubmit={submit} className="space-y-5">
          {[
            { k: "nome", label: "Nome completo", type: "text" },
            { k: "email", label: "E-mail", type: "email" },
            { k: "senha", label: "Senha", type: "password" },
          ].map((f) => (
            <div key={f.k}>
              <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">
                {f.label}
              </label>
              <input
                type={f.type}
                required
                data-testid={`cadastro-${f.k}`}
                value={form[f.k]}
                onChange={(e) => setForm({ ...form, [f.k]: e.target.value })}
                className="w-full px-3 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
              />
            </div>
          ))}

          <button
            type="submit"
            disabled={loading}
            data-testid="cadastro-submit"
            className="w-full px-4 py-3 bg-[#002FA7] hover:bg-[#00247D] text-white text-sm font-medium tracking-tight flex items-center justify-center gap-2 transition-colors duration-200 disabled:opacity-60"
          >
            {loading ? "Criando..." : "Criar conta"} <ArrowRight size={16} />
          </button>
        </form>

        <div className="mt-6 text-sm text-neutral-600 text-center">
          Já tem conta?{" "}
          <Link to="/login" className="text-[#002FA7] font-medium underline underline-offset-2">
            Fazer login
          </Link>
        </div>
      </div>
    </div>
  );
}
