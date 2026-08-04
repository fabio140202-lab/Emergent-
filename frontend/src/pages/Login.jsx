import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { FileText, ArrowRight } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, senha);
      toast.success("Bem-vindo!");
      nav("/dashboard");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Falha no login");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F9FA] grid-line flex">
      <div className="hidden md:flex flex-1 flex-col justify-between p-12 border-r border-[#E5E5E5] bg-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#002FA7] flex items-center justify-center">
            <FileText size={22} className="text-white" strokeWidth={2} />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Emissor</div>
            <div className="text-sm font-medium tracking-tight">NFS-e Nacional</div>
          </div>
        </div>

        <div className="max-w-lg">
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-6">
            EMISSÃO EM LOTE / PORTAL NACIONAL / gov.br
          </div>
          <h1 className="text-5xl lg:text-6xl font-medium tracking-tighter leading-[1.02]">
            Emita NFS-e da sua Shopee em <span className="text-[#002FA7]">lote</span>, direto pelo Portal Nacional.
          </h1>
          <p className="mt-6 text-neutral-600 text-base leading-relaxed">
            Faça upload da planilha de repasses, mapeie os campos e emita centenas de notas
            assinadas digitalmente com seu certificado A1 — em um clique.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-6 border-t border-[#E5E5E5] pt-6">
            <Stat n="+500" label="Notas por lote" />
            <Stat n="A1" label="ICP-Brasil" />
            <Stat n="XMLDSig" label="Assinatura" />
          </div>
        </div>

        <div className="text-xs font-mono text-neutral-400">© 2026 — Shopee CSV → Portal Nacional NFS-e</div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500 mb-2">Entrar</div>
          <h2 className="text-3xl font-medium tracking-tight mb-8">Acesse sua conta</h2>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">E-mail</label>
              <input
                type="email"
                data-testid="login-email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500 block mb-2">Senha</label>
              <input
                type="password"
                data-testid="login-senha"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full px-3 py-2.5 border border-neutral-300 bg-white text-sm focus:border-[#002FA7] focus:outline-none focus:ring-1 focus:ring-[#002FA7]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              data-testid="login-submit"
              className="w-full px-4 py-3 bg-[#002FA7] hover:bg-[#00247D] text-white text-sm font-medium tracking-tight flex items-center justify-center gap-2 transition-colors duration-200 disabled:opacity-60"
            >
              {loading ? "Entrando..." : "Entrar"} <ArrowRight size={16} />
            </button>
          </form>

          <div className="mt-6 text-sm text-neutral-600">
            Não tem conta?{" "}
            <Link to="/cadastro" data-testid="link-cadastro" className="text-[#002FA7] font-medium underline underline-offset-2">
              Cadastre sua empresa
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

const Stat = ({ n, label }) => (
  <div>
    <div className="text-2xl font-medium tracking-tight font-mono">{n}</div>
    <div className="text-xs uppercase tracking-[0.15em] text-neutral-500 mt-1">{label}</div>
  </div>
);
