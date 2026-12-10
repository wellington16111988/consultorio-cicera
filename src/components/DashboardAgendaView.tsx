import React, { useMemo, useState } from "react";
import { Plus, Calendar as CalendarIcon, Mic, Pencil, X } from "lucide-react";
import {
  NewSessionInput,
  Patient,
  PaymentStatus,
  Session,
  SessionStatus,
  UpdateSessionInput,
} from "../types/clinic";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatMonthLabelBR,
  formatWeekdayBR,
  getCurrentMonthKey,
  getPaymentStatusStyle,
  getSessionStatusStyle,
  getTodayDateInput,
} from "../utils/formatters";

interface DashboardAgendaViewProps {
  patients: Patient[];
  sessions: Session[];
  onCreateSession: (input: NewSessionInput) => Promise<void>;
  onUpdateSession: (id: string, input: UpdateSessionInput) => Promise<void>;
  onStartAttendance: (patientId: string, sessionId: string) => void;
  onOpenPatient: (patientId: string) => void;
  onNavigateToPatients: () => void;
}

const SESSION_STATUS_OPTIONS: SessionStatus[] = [
  "Agendada",
  "Realizada",
  "Faltou",
  "Cancelada",
];

const PAYMENT_STATUS_OPTIONS: PaymentStatus[] = ["Pendente", "Pago"];

export function DashboardAgendaView({
  patients,
  sessions,
  onCreateSession,
  onUpdateSession,
  onStartAttendance,
  onOpenPatient,
  onNavigateToPatients,
}: DashboardAgendaViewProps) {
  const currentMonthKey = getCurrentMonthKey();
  const todayStr = getTodayDateInput();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<Session | null>(null);
  const [agendaFilter, setAgendaFilter] = useState<"proximas" | "mes">("proximas");

  const [patientId, setPatientId] = useState(patients[0]?.id ?? "");
  const [date, setDate] = useState(todayStr);
  const [time, setTime] = useState("14:00");
  const [value, setValue] = useState("250");
  const [status, setStatus] = useState<SessionStatus>("Agendada");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("Pendente");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of patients) {
      map.set(p.id, p);
    }
    return map;
  }, [patients]);

  const currentMonthSessions = useMemo(() => {
    return sessions.filter((s) => s.date.startsWith(currentMonthKey));
  }, [sessions, currentMonthKey]);

  const summary = useMemo(() => {
    let completedCount = 0;
    let totalReceived = 0;
    let totalPending = 0;

    for (const s of currentMonthSessions) {
      if (s.status === "Realizada") {
        completedCount += 1;
      }
      if (s.status !== "Cancelada") {
        if (s.paymentStatus === "Pago") {
          totalReceived += s.value;
        } else if (s.status === "Realizada" || s.status === "Agendada") {
          totalPending += s.value;
        }
      }
    }

    return { completedCount, totalReceived, totalPending };
  }, [currentMonthSessions]);

  const displayedSessions = useMemo(() => {
    const sorted = [...sessions].sort((a, b) => {
      const dateCmp = `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);
      return agendaFilter === "proximas" ? dateCmp : -dateCmp;
    });

    if (agendaFilter === "proximas") {
      return sorted.filter((s) => s.date >= todayStr && s.status === "Agendada");
    }
    return sorted.filter((s) => s.date.startsWith(currentMonthKey));
  }, [sessions, agendaFilter, todayStr, currentMonthKey]);

  const openNewModal = () => {
    setEditingSession(null);
    setPatientId(patients[0]?.id ?? "");
    setDate(todayStr);
    setTime("14:00");
    setValue("250");
    setStatus("Agendada");
    setPaymentStatus("Pendente");
    setFormError("");
    setIsModalOpen(true);
  };

  const openEditModal = (session: Session) => {
    setEditingSession(session);
    setPatientId(session.patientId);
    setDate(session.date);
    setTime(session.time);
    setValue(String(session.value));
    setStatus(session.status);
    setPaymentStatus(session.paymentStatus);
    setFormError("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (patients.length === 0 || !patientId) {
      setFormError("Cadastre primeiro um paciente para poder agendar uma sessão.");
      return;
    }

    const numericValue = Number(value.replace(",", "."));
    if (Number.isNaN(numericValue) || numericValue < 0) {
      setFormError("Informe um valor válido para a sessão.");
      return;
    }

    setSaving(true);
    try {
      if (editingSession) {
        await onUpdateSession(editingSession.id, {
          patientId,
          date,
          time,
          value: numericValue,
          status,
          paymentStatus,
        });
      } else {
        await onCreateSession({
          patientId,
          date,
          time,
          value: numericValue,
          status,
          paymentStatus,
        });
      }
      setIsModalOpen(false);
    } catch {
      setFormError("Não foi possível salvar a sessão. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2DED5]">
        <div>
          <p className="text-sm text-[#68716B]">{formatMonthLabelBR(currentMonthKey)}</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#26332D] text-balance">
            Dashboard e Agenda
          </h1>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          aria-haspopup="dialog"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#5A7265] text-white text-sm font-medium hover:bg-[#1F3A32] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Agendar Sessão</span>
        </button>
      </header>

      {/* Monthly Summary Metrics */}
      <section aria-label="Resumo do mês" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2DED5] rounded-xl p-5">
          <p className="text-xs font-medium text-[#68716B]">Sessões realizadas no mês</p>
          <p className="mt-2 font-display text-3xl font-medium text-[#26332D] tabular-nums">
            {summary.completedCount}
          </p>
          <p className="mt-1 text-xs text-[#68716B]">
            {currentMonthSessions.filter((s) => s.status === "Agendada").length} agendadas neste mês
          </p>
        </div>

        <div className="bg-white border border-[#E2DED5] rounded-xl p-5">
          <p className="text-xs font-medium text-[#68716B]">Total recebido no mês</p>
          <p className="mt-2 font-display text-3xl font-medium text-[#2E664A] tabular-nums">
            {formatCurrencyBRL(summary.totalReceived)}
          </p>
          <p className="mt-1 text-xs text-[#68716B]">Pagamentos confirmados</p>
        </div>

        <div className="bg-white border border-[#E2DED5] rounded-xl p-5">
          <p className="text-xs font-medium text-[#68716B]">Total a receber no mês</p>
          <p className="mt-2 font-display text-3xl font-medium text-[#9A6324] tabular-nums">
            {formatCurrencyBRL(summary.totalPending)}
          </p>
          <p className="mt-1 text-xs text-[#68716B]">Sessões realizadas ou agendadas pendentes</p>
        </div>
      </section>

      {/* Sessions List */}
      <section className="bg-white border border-[#E2DED5] rounded-xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-[#E2DED5]">
          <h2 className="font-display text-lg font-medium text-[#26332D]">
            {agendaFilter === "proximas" ? "Próximas sessões" : "Sessões do mês"}
          </h2>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE4] rounded-lg self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setAgendaFilter("proximas")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                agendaFilter === "proximas"
                  ? "bg-white text-[#26332D] shadow-xs"
                  : "text-[#68716B] hover:text-[#26332D]"
              }`}
            >
              Próximas agendadas
            </button>
            <button
              type="button"
              onClick={() => setAgendaFilter("mes")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                agendaFilter === "mes"
                  ? "bg-white text-[#26332D] shadow-xs"
                  : "text-[#68716B] hover:text-[#26332D]"
              }`}
            >
              Todas do mês
            </button>
          </div>
        </div>

        {displayedSessions.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <CalendarIcon
              className="w-8 h-8 text-[#9BA19D] mx-auto mb-3"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-[#26332D]">
              {agendaFilter === "proximas"
                ? "Nenhuma sessão agendada para os próximos dias."
                : "Nenhuma sessão registrada neste mês."}
            </p>
            <p className="mt-1 text-xs text-[#68716B]">
              Clique em &ldquo;Agendar Sessão&rdquo; para adicionar um novo horário à agenda.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2DED5]">
            {displayedSessions.map((session) => {
              const patient = patientMap.get(session.patientId);
              const isToday = session.date === todayStr;

              return (
                <div
                  key={session.id}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-6 py-4 hover:bg-[#F9F7F3] transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-4 min-w-0">
                    <div className="w-24 shrink-0">
                      <p className="text-sm font-medium text-[#26332D] tabular-nums">
                        {formatDateBR(session.date)}
                      </p>
                      <p className="text-xs text-[#68716B] tabular-nums">
                        {formatWeekdayBR(session.date)} · {session.time}
                        {isToday ? " · Hoje" : ""}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => patient && onOpenPatient(patient.id)}
                        className="text-sm font-semibold text-[#26332D] hover:text-[#5A7265] transition-colors text-left truncate block max-w-full cursor-pointer"
                      >
                        {patient?.fullName ?? "Paciente não encontrado"}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#68716B]">
                        <span className={`font-medium ${getSessionStatusStyle(session.status)}`}>
                          {session.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatCurrencyBRL(session.value)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-medium ${getPaymentStatusStyle(session.paymentStatus)}`}
                        >
                          Pagamento {session.paymentStatus.toLowerCase()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                    <button
                      type="button"
                      onClick={() => onStartAttendance(session.patientId, session.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4DDD7] bg-[#EDF2EE] text-[#1F3A32] text-xs font-medium hover:bg-[#E1EAE4] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Atender / IA</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(session)}
                      aria-label={`Editar sessão de ${patient?.fullName ?? "paciente"}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2DED5] bg-white text-[#59635D] text-xs font-medium hover:bg-[#EFECE4] hover:text-[#26332D] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Agendar / Editar Sessão */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26332D]/35"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-session-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2DED5] rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2DED5]">
              <h2
                id="modal-session-title"
                className="font-display text-lg font-medium text-[#26332D]"
              >
                {editingSession ? "Editar Sessão" : "Agendar Nova Sessão"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fechar janela"
                className="p-1.5 rounded-lg text-[#68716B] hover:bg-[#EFECE4] hover:text-[#26332D] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {patients.length === 0 && !editingSession && (
                <div className="rounded-lg border border-[#E8D8B8] bg-[#FBF5E9] p-4">
                  <p className="text-sm font-semibold text-[#805B24]">Ainda não existem pacientes cadastrados.</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#805B24]">
                    Para agendar uma sessão, primeiro é necessário criar o registo do paciente.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      onNavigateToPatients();
                    }}
                    className="mt-3 inline-flex items-center rounded-lg bg-[#5A7265] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1F3A32] cursor-pointer"
                  >
                    Ir para Pacientes
                  </button>
                </div>
              )}
              {formError && (
                <div className="p-3 rounded-lg bg-[#F9ECEC] text-[#9E4747] text-xs font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="session-patient"
                  className="block text-xs font-medium text-[#59635D] mb-1.5"
                >
                  Paciente
                </label>
                <select
                  id="session-patient"
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] focus:outline-none focus:border-[#5A7265]"
                  required
                  disabled={patients.length === 0}
                >
                  {patients.length === 0 && <option value="">Nenhum paciente cadastrado</option>}
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="session-date"
                    className="block text-xs font-medium text-[#59635D] mb-1.5"
                  >
                    Data
                  </label>
                  <input
                    id="session-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] tabular-nums focus:outline-none focus:border-[#5A7265]"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="session-time"
                    className="block text-xs font-medium text-[#59635D] mb-1.5"
                  >
                    Horário
                  </label>
                  <input
                    id="session-time"
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] tabular-nums focus:outline-none focus:border-[#5A7265]"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="session-value"
                  className="block text-xs font-medium text-[#59635D] mb-1.5"
                >
                  Valor da sessão (R$)
                </label>
                <input
                  id="session-value"
                  type="number"
                  step="0.01"
                  min="0"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] tabular-nums focus:outline-none focus:border-[#5A7265]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="session-status"
                    className="block text-xs font-medium text-[#59635D] mb-1.5"
                  >
                    Status da sessão
                  </label>
                  <select
                    id="session-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as SessionStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] focus:outline-none focus:border-[#5A7265]"
                  >
                    {SESSION_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="session-payment"
                    className="block text-xs font-medium text-[#59635D] mb-1.5"
                  >
                    Pagamento
                  </label>
                  <select
                    id="session-payment"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] focus:outline-none focus:border-[#5A7265]"
                  >
                    {PAYMENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E2DED5]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2DED5] text-sm font-medium text-[#59635D] hover:bg-[#EFECE4] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || patients.length === 0}
                  className="px-4 py-2 rounded-lg bg-[#5A7265] text-white text-sm font-medium hover:bg-[#1F3A32] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {saving ? "Salvando..." : editingSession ? "Salvar alterações" : "Confirmar agendamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
