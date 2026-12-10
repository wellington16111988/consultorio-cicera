import { useMemo, useState } from "react";
import { Check, Clock, Wallet } from "lucide-react";
import { Patient, PaymentStatus, Session, UpdateSessionInput } from "../types/clinic";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatMonthLabelBR,
  getCurrentMonthKey,
  getPaymentStatusStyle,
  getSessionStatusStyle,
} from "../utils/formatters";

interface FinanceViewProps {
  patients: Patient[];
  sessions: Session[];
  onUpdateSession: (id: string, input: UpdateSessionInput) => Promise<void>;
}

export function FinanceView({
  patients,
  sessions,
  onUpdateSession,
}: FinanceViewProps) {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const [paymentFilter, setPaymentFilter] = useState<"Todos" | PaymentStatus>("Todos");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of patients) {
      map.set(p.id, p);
    }
    return map;
  }, [patients]);

  const monthSessions = useMemo(() => {
    return sessions
      .filter((s) => s.date.startsWith(selectedMonth))
      .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  }, [sessions, selectedMonth]);

  const filteredSessions = useMemo(() => {
    if (paymentFilter === "Todos") return monthSessions;
    return monthSessions.filter((s) => s.paymentStatus === paymentFilter);
  }, [monthSessions, paymentFilter]);

  const totals = useMemo(() => {
    let totalReceived = 0;
    let totalPending = 0;
    let activeCount = 0;

    for (const s of monthSessions) {
      if (s.status === "Cancelada") continue;
      activeCount += 1;
      if (s.paymentStatus === "Pago") {
        totalReceived += s.value;
      } else {
        totalPending += s.value;
      }
    }

    return {
      totalReceived,
      totalPending,
      totalProjected: totalReceived + totalPending,
      activeCount,
    };
  }, [monthSessions]);

  const handleTogglePayment = async (session: Session) => {
    const nextStatus: PaymentStatus =
      session.paymentStatus === "Pago" ? "Pendente" : "Pago";
    setUpdatingId(session.id);
    try {
      await onUpdateSession(session.id, { paymentStatus: nextStatus });
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E5E0D8]">
        <div>
          <p className="text-sm text-[#636965]">{formatMonthLabelBR(selectedMonth)}</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#2C302E]">
            Financeiro
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="finance-month-filter" className="sr-only">
              Filtrar por mês
            </label>
            <input
              id="finance-month-filter"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] tabular-nums focus:outline-none focus:border-[#4E6E5D]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg">
            {(["Todos", "Pendente", "Pago"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPaymentFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  paymentFilter === tab
                    ? "bg-white text-[#2C302E] shadow-xs"
                    : "text-[#636965] hover:text-[#2C302E]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Resumo Financeiro do Mês */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#636965]">Recebido no mês</p>
          <p className="mt-2 font-display text-3xl font-medium text-[#2E664A] tabular-nums">
            {formatCurrencyBRL(totals.totalReceived)}
          </p>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#636965]">A receber no mês</p>
          <p className="mt-2 font-display text-3xl font-medium text-[#9A6324] tabular-nums">
            {formatCurrencyBRL(totals.totalPending)}
          </p>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#636965]">Previsão total ({totals.activeCount} sessões)</p>
          <p className="mt-2 font-display text-3xl font-medium text-[#2C302E] tabular-nums">
            {formatCurrencyBRL(totals.totalProjected)}
          </p>
        </div>
      </section>

      {/* Tabela Financeira */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
        {filteredSessions.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Wallet className="w-8 h-8 text-[#9BA19D] mx-auto mb-3" aria-hidden="true" />
            <p className="text-sm font-medium text-[#2C302E]">
              Nenhuma sessão encontrada para {formatMonthLabelBR(selectedMonth)}.
            </p>
            <p className="mt-1 text-xs text-[#636965]">
              Selecione outro mês ou ajuste o filtro de pagamento acima.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E5E0D8] text-xs font-medium text-[#636965]">
                  <th className="py-3 px-6">Data e Hora</th>
                  <th className="py-3 px-4">Paciente</th>
                  <th className="py-3 px-4">Sessão</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-4">Pagamento</th>
                  <th className="py-3 px-6 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D8] text-sm">
                {filteredSessions.map((session) => {
                  const patient = patientMap.get(session.patientId);
                  const isPaid = session.paymentStatus === "Pago";

                  return (
                    <tr key={session.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-3.5 px-6 tabular-nums whitespace-nowrap text-[#2C302E]">
                        {formatDateBR(session.date)}{" "}
                        <span className="text-[#636965] ml-1">{session.time}</span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#2C302E]">
                        {patient?.fullName ?? "Paciente não encontrado"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`text-xs font-medium ${getSessionStatusStyle(session.status)}`}>
                          {session.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-medium text-[#2C302E] tabular-nums whitespace-nowrap">
                        {formatCurrencyBRL(session.value)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-medium ${getPaymentStatusStyle(
                            session.paymentStatus
                          )}`}
                        >
                          {session.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={updatingId === session.id}
                          onClick={() => handleTogglePayment(session)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                            isPaid
                              ? "border-[#E5E0D8] bg-white text-[#575E5A] hover:bg-[#F2EFE9]"
                              : "border-[#C6D6CB] bg-[#EDF2EE] text-[#2E664A] hover:bg-[#E1EAE4]"
                          }`}
                        >
                          {isPaid ? (
                            <>
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Marcar Pendente</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Marcar como Pago</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
