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
    <div className="min-h-screen flex items-center justify-center bg-[#F9F7F3] px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#E2DED5] rounded-xl p-8 sm:p-10">
        <div className="text-center mb-8">
          <img
            src="https://ciceraalvespsicologa.com/wp-content/uploads/2026/11/psicologa-cicera-alves-da-silva-tcc.webp"
            alt="Retrato profissional de Cícera Alves da Silva"
            width="100"
            height="100"
            loading="eager"
            decoding="async"
            className="mx-auto mb-4 h-20 w-20 rounded-full border-4 border-[#EDF2EE] object-cover"
          />
          <img
            src="https://ciceraalvespsicologa.com/wp-content/uploads/2026/09/logo-cicera-alves-silva.webp"
            alt="Cícera Alves da Silva — Psicóloga"
            width="492"
            height="89"
            loading="eager"
            decoding="async"
            className="mx-auto h-auto w-full max-w-[250px] object-contain"
          />
          <p className="mt-2 text-sm text-[#68716B]">Consultório de Psicologia</p>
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
              className="block text-xs font-medium text-[#59635D] mb-1.5"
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
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] placeholder:text-[#9BA19D] focus:outline-none focus:border-[#5A7265]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-[#59635D] mb-1.5"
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
                className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] placeholder:text-[#9BA19D] focus:outline-none focus:border-[#5A7265]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#6D7470] hover:text-[#26332D] transition-colors cursor-pointer"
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
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#5A7265] text-white text-sm font-medium hover:bg-[#1F3A32] disabled:opacity-60 transition-colors cursor-pointer"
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

        <p className="mt-6 text-center text-xs text-[#68716B]">
          Acesso exclusivo para atendimento clínico e prontuários.
        </p>
      </div>
    </div>
  );
}
