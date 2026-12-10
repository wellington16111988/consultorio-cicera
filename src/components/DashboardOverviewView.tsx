import { useMemo } from "react";
import { Activity, ArrowRight, CalendarDays, CheckCircle2, Clock3, Sparkles, Users, Wallet } from "lucide-react";
import type { Patient, Session } from "../types/clinic";
import { formatCurrencyBRL } from "../utils/formatters";

interface DashboardOverviewViewProps {
  patients: Patient[];
  sessions: Session[];
  onNavigate: (tab: "agenda" | "pacientes" | "financeiro" | "atendimento") => void;
}

function dateKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function DashboardOverviewView({ patients, sessions, onNavigate }: DashboardOverviewViewProps) {
  const today = dateKey();
  const monthKey = today.slice(0, 7);
  const stats = useMemo(() => {
    const month = sessions.filter((s) => s.date.startsWith(monthKey));
    const upcoming = sessions.filter((s) => s.date >= today && s.status === "Agendada").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 5);
    const completed = month.filter((s) => s.status === "Realizada").length;
    const received = month.filter((s) => s.status !== "Cancelada" && s.paymentStatus === "Pago").reduce((n, s) => n + s.value, 0);
    const pending = month.filter((s) => s.status !== "Cancelada" && s.paymentStatus === "Pendente").reduce((n, s) => n + s.value, 0);
    return { month, upcoming, completed, received, pending };
  }, [sessions, monthKey, today]);
  const names = useMemo(() => new Map(patients.map((p) => [p.id, p.fullName])), [patients]);
  const rate = stats.month.length ? Math.round(stats.completed / stats.month.length * 100) : 0;
  const dateLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(new Date());

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-[28px] bg-[#101D2B] px-6 py-8 text-white shadow-xl shadow-slate-900/10 sm:px-9">
        <div className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="absolute right-1/4 -bottom-28 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide text-cyan-100"><Sparkles className="h-3.5 w-3.5" /> PAINEL DE GESTÃO INTELIGENTE</div>
            <p className="text-sm text-slate-300">Consultório de Psicologia · Cícera Alves da Silva</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Uma visão clara do seu consultório.</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">Acompanhe a atividade, organize os próximos atendimentos e mantenha a gestão do consultório sob controlo.</p>
          </div>
          <div className="shrink-0 rounded-2xl border border-white/15 bg-white/[0.08] px-5 py-4 backdrop-blur">
            <p className="text-xs uppercase tracking-[0.16em] text-slate-300">Hoje</p>
            <p className="mt-1 text-lg font-semibold capitalize">{dateLabel}</p>
            <button onClick={() => onNavigate("agenda")} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-cyan-200 hover:text-white">Abrir agenda <ArrowRight className="h-4 w-4" /></button>
          </div>
        </div>
      </section>

      <section aria-label="Indicadores do consultório" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Pacientes</span><span className="rounded-xl bg-cyan-50 p-2.5 text-cyan-700"><Users className="h-5 w-5" /></span></div><p className="mt-4 text-3xl font-semibold text-slate-900">{patients.length}</p><p className="mt-1 text-xs text-slate-500">Registos na base de dados</p></article>
        <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Sessões este mês</span><span className="rounded-xl bg-violet-50 p-2.5 text-violet-700"><CalendarDays className="h-5 w-5" /></span></div><p className="mt-4 text-3xl font-semibold text-slate-900">{stats.month.length}</p><p className="mt-1 text-xs text-slate-500">{stats.completed} realizadas</p></article>
        <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Recebido este mês</span><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700"><Wallet className="h-5 w-5" /></span></div><p className="mt-4 text-2xl font-semibold text-slate-900">{formatCurrencyBRL(stats.received)}</p><p className="mt-1 text-xs text-slate-500">Pagamentos confirmados</p></article>
        <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Pagamentos pendentes</span><span className="rounded-xl bg-amber-50 p-2.5 text-amber-700"><Clock3 className="h-5 w-5" /></span></div><p className="mt-4 text-2xl font-semibold text-slate-900">{formatCurrencyBRL(stats.pending)}</p><p className="mt-1 text-xs text-slate-500">Valores por regularizar</p></article>
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.4fr_0.9fr]">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-cyan-700">Planeamento</p><h2 className="mt-1 text-xl font-semibold text-slate-900">Próximas sessões</h2></div><button onClick={() => onNavigate("agenda")} className="inline-flex items-center gap-1 text-sm font-semibold text-cyan-700">Ver agenda <ArrowRight className="h-4 w-4" /></button></div>
          {stats.upcoming.length ? <div className="mt-5 divide-y divide-slate-100">{stats.upcoming.map((s) => <div key={s.id} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0"><div className="flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-50 text-slate-700"><span className="text-sm font-bold tabular-nums">{s.time}</span><span className="text-[10px] uppercase text-slate-400">{s.date.slice(8, 10)}/{s.date.slice(5, 7)}</span></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{names.get(s.patientId) ?? "Paciente"}</p><p className="mt-0.5 text-xs text-slate-500">{s.date === today ? "Hoje" : new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).format(new Date(s.date + "T12:00:00"))}</p></div><span className="rounded-full bg-cyan-50 px-2.5 py-1 text-[11px] font-semibold text-cyan-800">Agendada</span></div>)}</div> : <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-9 text-center"><CalendarDays className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-700">Ainda não existem sessões futuras.</p><p className="mt-1 text-xs text-slate-500">Quando houver agendamentos, serão apresentados aqui.</p><button onClick={() => onNavigate("agenda")} className="mt-4 text-sm font-semibold text-cyan-700 hover:underline">Ir para a agenda</button></div>}
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-3"><span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700"><Activity className="h-5 w-5" /></span><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-indigo-700">Ritmo do consultório</p><h2 className="mt-1 text-xl font-semibold text-slate-900">Atividade mensal</h2></div></div>
          <div className="mt-7"><div className="flex items-end justify-between"><p className="text-4xl font-semibold text-slate-900">{rate}%</p><p className="text-xs text-slate-500">{stats.completed} de {stats.month.length} sessões</p></div><div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-violet-500 transition-all" style={{ width: rate + "%" }} /></div><p className="mt-3 text-xs leading-5 text-slate-500">Percentagem de sessões do mês marcadas como realizadas, calculada a partir dos registos da sua conta.</p></div>
          <div className="mt-7 grid grid-cols-2 gap-3"><button onClick={() => onNavigate("pacientes")} className="rounded-xl border border-slate-200 px-3 py-3 text-left transition hover:border-cyan-300 hover:bg-cyan-50/50"><Users className="h-4 w-4 text-cyan-700" /><span className="mt-2 block text-sm font-semibold text-slate-800">Pacientes</span><span className="mt-0.5 block text-xs text-slate-500">Gerir registos</span></button><button onClick={() => onNavigate("financeiro")} className="rounded-xl border border-slate-200 px-3 py-3 text-left transition hover:border-violet-300 hover:bg-violet-50/50"><Wallet className="h-4 w-4 text-violet-700" /><span className="mt-2 block text-sm font-semibold text-slate-800">Financeiro</span><span className="mt-0.5 block text-xs text-slate-500">Ver movimentos</span></button></div>
          <div className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" /> Dados privados associados à conta autenticada.</div>
        </div>
      </section>
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-gradient-to-r from-slate-50 to-cyan-50/60 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold text-slate-800">Pronto para organizar o próximo atendimento?</p><p className="mt-1 text-xs text-slate-500">Aceda à agenda para criar ou atualizar uma sessão.</p></div><button onClick={() => onNavigate("agenda")} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#142B3A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#20465A]"><CalendarDays className="h-4 w-4" /> Abrir agenda</button></div>
    </div>
  );
}
