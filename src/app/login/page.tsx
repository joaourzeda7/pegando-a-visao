"use client";

import { Lock, ArrowRight, AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Não foi possível entrar.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Erro de conexão ao validar a senha.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md sticker-card p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-44 h-44 rounded-2xl overflow-hidden border-2 border-[#14181F] bg-[#FAF6EE] shadow-[3px_3px_0px_#14181F] mb-4">
            <img
              src="/brand/logo.jpg"
              alt="Logo Pegando a visão"
              className="w-full h-full object-cover"
            />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF2CC] border-2 border-[#14181F] text-xs font-bold uppercase tracking-wide mb-2">
            Acesso Privado
          </span>
          <h1
            className="text-2xl sm:text-3xl font-extrabold tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Bora garimpar?
          </h1>
          <p className="text-sm text-[#4B5563] mt-1">
            Digite sua senha para acessar o radar de comércios e o CRM.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="password"
              className="block text-sm font-bold mb-1.5 text-[#14181F]"
            >
              Senha de acesso
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="sticker-input w-full pl-10 pr-4 py-3 text-sm font-medium"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FFE4DA] border-2 border-[#14181F] text-sm font-semibold text-[#14181F]">
              <AlertCircle className="w-4 h-4 text-[#FF5A26] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !password}
            className="sticker-btn w-full py-3 px-4 rounded-xl bg-[#FFB800] hover:bg-[#FFC933] text-[#14181F] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? "Entrando..." : "Entrar no Pegando a visão"}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </main>
  );
}
