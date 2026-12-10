import React, { useState } from "react";
import { Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { supabase } from "../lib/supabase";

export function LoginView() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage("Informe seu e-mail e senha para acessar.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (
          error.message.toLowerCase().includes("invalid login credentials") ||
          error.status === 400
        ) {
          setErrorMessage(
            "E-mail ou senha incorretos. Verifique seus dados e tente novamente."
          );
        } else {
          setErrorMessage(
            "Não foi possível iniciar sessão no momento. Tente novamente em instantes."
          );
        }
      }
    } catch {
      setErrorMessage("Erro de conexão ao tentar entrar. Verifique sua internet.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#E5E0D8] rounded-xl p-8 sm:p-10">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#EDF2EE] text-[#4E6E5D] mb-4">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 21C12 21 5 16.5 5 10.5C5 6.5 8 3 12 3C16 3 19 6.5 19 10.5C19 16.5 12 21 12 21Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12 21V9M12 13L15.5 10.5M12 15.5L8.5 13"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h1 className="font-display text-2xl font-medium tracking-tight text-[#2C302E] text-balance">
            Cícera Alves da Silva
          </h1>
          <p className="mt-1.5 text-sm text-[#636965]">Consultório de Psicologia</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[#F9ECEC] border border-[#EBCACA] text-[#9E4747] text-xs font-medium leading-relaxed"
            >
              {errorMessage}
            </div>
          )}

          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-[#575E5A] mb-1.5"
            >
              E-mail profissional
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seuemail@consultorio.com.br"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] placeholder:text-[#9BA19D] focus:outline-none focus:border-[#4E6E5D]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-[#575E5A] mb-1.5"
            >
              Senha
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] placeholder:text-[#9BA19D] focus:outline-none focus:border-[#4E6E5D]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#6D7470] hover:text-[#2C302E] transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#4E6E5D] text-white text-sm font-medium hover:bg-[#3D584A] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Entrando...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Entrar</span>
              </>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#636965]">
          Acesso exclusivo para atendimento clínico e prontuários.
        </p>
      </div>
    </div>
  );
}
