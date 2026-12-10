import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  FileText,
  Mic,
  Pencil,
  Plus,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import {
  ClinicalRecord,
  NewPatientInput,
  Patient,
  Session,
  UpdatePatientInput,
} from "../types/clinic";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatDateTimeISO,
  getPaymentStatusStyle,
  getSessionStatusStyle,
} from "../utils/formatters";

interface PatientsViewProps {
  patients: Patient[];
  sessions: Session[];
  clinicalRecords: ClinicalRecord[];
  selectedPatientId: string | null;
  onSelectPatient: (id: string | null) => void;
  onCreatePatient: (input: NewPatientInput) => Promise<Patient>;
  onUpdatePatient: (id: string, input: UpdatePatientInput) => Promise<void>;
  onStartAttendance: (patientId: string, sessionId?: string) => void;
}

export function PatientsView({
  patients,
  sessions,
  clinicalRecords,
  selectedPatientId,
  onSelectPatient,
  onCreatePatient,
  onUpdatePatient,
  onStartAttendance,
}: PatientsViewProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [expandedTranscripts, setExpandedTranscripts] = useState<Record<string, boolean>>({});

  // Form states
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [anamnesis, setAnamnesis] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const filteredPatients = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(query) ||
        p.phone.toLowerCase().includes(query) ||
        p.email.toLowerCase().includes(query)
    );
  }, [patients, searchTerm]);

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) ?? null,
    [patients, selectedPatientId]
  );

  const patientSessions = useMemo(() => {
    if (!selectedPatient) return [];
    return sessions
      .filter((s) => s.patientId === selectedPatient.id)
      .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  }, [sessions, selectedPatient]);

  const patientRecords = useMemo(() => {
    if (!selectedPatient) return [];
    const sessionLookup = new Map(sessions.map((s) => [s.id, s]));
    return clinicalRecords
      .filter((r) => r.patientId === selectedPatient.id)
      .sort((a, b) => {
        const sesA = a.sessionId ? sessionLookup.get(a.sessionId) : undefined;
        const sesB = b.sessionId ? sessionLookup.get(b.sessionId) : undefined;
        const keyA = sesA ? `${sesA.date}T${sesA.time}` : a.createdAt;
        const keyB = sesB ? `${sesB.date}T${sesB.time}` : b.createdAt;
        return keyB.localeCompare(keyA);
      });
  }, [clinicalRecords, sessions, selectedPatient]);

  const openNewPatientModal = () => {
    setEditingPatient(null);
    setFullName("");
    setPhone("");
    setEmail("");
    setEmergencyContact("");
    setAnamnesis("");
    setFormError("");
    setIsModalOpen(true);
  };

  const openEditPatientModal = (patient: Patient) => {
    setEditingPatient(patient);
    setFullName(patient.fullName);
    setPhone(patient.phone);
    setEmail(patient.email);
    setEmergencyContact(patient.emergencyContact);
    setAnamnesis(patient.anamnesis);
    setFormError("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!fullName.trim()) {
      setFormError("Informe o nome completo do paciente.");
      return;
    }

    setSaving(true);
    try {
      if (editingPatient) {
        await onUpdatePatient(editingPatient.id, {
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          emergencyContact: emergencyContact.trim(),
          anamnesis: anamnesis.trim(),
        });
      } else {
        const created = await onCreatePatient({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          emergencyContact: emergencyContact.trim(),
          anamnesis: anamnesis.trim(),
        });
        onSelectPatient(created.id);
      }
      setIsModalOpen(false);
    } catch {
      setFormError("Não foi possível salvar os dados do paciente.");
    } finally {
      setSaving(false);
    }
  };

  const toggleTranscript = (recordId: string) => {
    setExpandedTranscripts((prev) => ({
      ...prev,
      [recordId]: !prev[recordId],
    }));
  };

  const modalNode = isModalOpen ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2C302E]/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-patient-title"
    >
      <div className="w-full max-w-xl bg-white border border-[#E5E0D8] rounded-xl shadow-lg overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E0D8] shrink-0">
          <h2 id="modal-patient-title" className="font-display text-lg font-medium text-[#2C302E]">
            {editingPatient ? "Editar Ficha do Paciente" : "Cadastrar Novo Paciente"}
          </h2>
          <button
            type="button"
            onClick={() => setIsModalOpen(false)}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-[#636965] hover:bg-[#F2EFE9] hover:text-[#2C302E] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {formError && (
            <div className="p-3 rounded-lg bg-[#F9ECEC] text-[#9E4747] text-xs font-medium">
              {formError}
            </div>
          )}

          <div>
            <label
              htmlFor="patient-name"
              className="block text-xs font-medium text-[#575E5A] mb-1.5"
            >
              Nome completo
            </label>
            <input
              id="patient-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ex.: Mariana Ferreira Lima"
              className="w-full px-3 py-2 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] focus:outline-none focus:border-[#4E6E5D]"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="patient-phone"
                className="block text-xs font-medium text-[#575E5A] mb-1.5"
              >
                Telefone / WhatsApp
              </label>
              <input
                id="patient-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full px-3 py-2 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] focus:outline-none focus:border-[#4E6E5D]"
              />
            </div>

            <div>
              <label
                htmlFor="patient-email"
                className="block text-xs font-medium text-[#575E5A] mb-1.5"
              >
                E-mail
              </label>
              <input
                id="patient-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="paciente@exemplo.com"
                className="w-full px-3 py-2 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] focus:outline-none focus:border-[#4E6E5D]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="patient-emergency"
              className="block text-xs font-medium text-[#575E5A] mb-1.5"
            >
              Contato de emergência (nome, vínculo e telefone)
            </label>
            <input
              id="patient-emergency"
              type="text"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              placeholder="Ex.: Carlos Lima (cônjuge) · (11) 98888-7777"
              className="w-full px-3 py-2 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] focus:outline-none focus:border-[#4E6E5D]"
            />
          </div>

          <div>
            <label
              htmlFor="patient-anamnesis"
              className="block text-xs font-medium text-[#575E5A] mb-1.5"
            >
              Anamnese / Observações iniciais
            </label>
            <textarea
              id="patient-anamnesis"
              rows={5}
              value={anamnesis}
              onChange={(e) => setAnamnesis(e.target.value)}
              placeholder="Queixa inicial, histórico relevante, medicações em uso, rede de apoio..."
              className="w-full px-3 py-2.5 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] leading-relaxed focus:outline-none focus:border-[#4E6E5D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E5E0D8]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E5E0D8] text-sm font-medium text-[#575E5A] hover:bg-[#F2EFE9] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#4E6E5D] text-white text-sm font-medium hover:bg-[#3D584A] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? "Salvando..." : editingPatient ? "Salvar ficha" : "Cadastrar paciente"}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  // Ficha Individual do Paciente
  if (selectedPatient) {
    const sessionMap = new Map(sessions.map((s) => [s.id, s]));

    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E0D8]">
          <div>
            <button
              type="button"
              onClick={() => onSelectPatient(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575E5A] hover:text-[#2C302E] transition-colors mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Voltar para lista de pacientes</span>
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#2C302E]">
              {selectedPatient.fullName}
            </h1>
            <p className="mt-1 text-sm text-[#636965]">
              {selectedPatient.phone || "Sem telefone"} · {selectedPatient.email || "Sem e-mail"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openEditPatientModal(selectedPatient)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E0D8] bg-white text-sm font-medium text-[#2C302E] hover:bg-[#F2EFE9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Editar ficha</span>
            </button>
            <button
              type="button"
              onClick={() => onStartAttendance(selectedPatient.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4E6E5D] text-white text-sm font-medium hover:bg-[#3D584A] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              <span>Novo Atendimento &amp; IA</span>
            </button>
          </div>
        </div>

        {/* Dados Cadastrais & Anamnese */}
        <section className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-5 border-b border-[#E5E0D8]">
            <div>
              <h2 className="text-xs font-medium text-[#636965]">Contato de emergência</h2>
              <p className="mt-1 text-sm text-[#2C302E]">
                {selectedPatient.emergencyContact || "Não informado"}
              </p>
            </div>
            <div>
              <h2 className="text-xs font-medium text-[#636965]">Resumo de acompanhamento</h2>
              <p className="mt-1 text-sm text-[#2C302E] tabular-nums">
                {patientSessions.length} sessões registradas · {patientRecords.length} evoluções no
                prontuário
              </p>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-medium text-[#636965]">
              Anamnese e Observações Iniciais
            </h2>
            <p className="mt-2 text-sm text-[#2C302E] leading-relaxed whitespace-pre-line">
              {selectedPatient.anamnesis || "Nenhuma observação inicial registrada."}
            </p>
          </div>
        </section>

        {/* Histórico de Prontuários / Evoluções */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-medium text-[#2C302E]">
              Prontuário e Evoluções Clínicas
            </h2>
            <span className="text-xs text-[#636965] tabular-nums">
              Ordem cronológica (mais recente primeiro)
            </span>
          </div>

          {patientRecords.length === 0 ? (
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-8 text-center">
              <FileText className="w-8 h-8 text-[#9BA19D] mx-auto mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-[#2C302E]">
                Nenhuma evolução clínica salva para este paciente.
              </p>
              <p className="mt-1 text-xs text-[#636965]">
                Inicie um atendimento na aba &ldquo;Atendimento &amp; IA&rdquo; para gravar ou enviar
                o áudio da sessão.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {patientRecords.map((record) => {
                const linkedSession = record.sessionId
                  ? sessionMap.get(record.sessionId)
                  : undefined;
                const isExpanded = !!expandedTranscripts[record.id];

                return (
                  <article
                    key={record.id}
                    className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 bg-[#FAF8F5] border-b border-[#E5E0D8]">
                      <div className="text-sm font-medium text-[#2C302E]">
                        {linkedSession
                          ? `Sessão de ${formatDateBR(linkedSession.date)} às ${linkedSession.time}`
                          : `Registro de ${formatDateTimeISO(record.createdAt)}`}
                      </div>
                      <div className="text-xs text-[#636965] tabular-nums">
                        Salvo em {formatDateTimeISO(record.createdAt)}
                      </div>
                    </div>

                    <div className="p-6 space-y-5">
                      <div>
                        <h3 className="text-xs font-semibold text-[#4E6E5D] mb-2">
                          Evolução Clínica Estruturada
                        </h3>
                        <div className="text-sm text-[#2C302E] leading-relaxed whitespace-pre-line">
                          {record.structuredEvolution}
                        </div>
                      </div>

                      {record.privateNotes && (
                        <div className="pt-4 border-t border-[#E5E0D8]">
                          <h3 className="text-xs font-semibold text-[#636965] mb-1.5">
                            Anotações Privadas da Psicóloga
                          </h3>
                          <p className="text-sm text-[#3F4542] leading-relaxed whitespace-pre-line">
                            {record.privateNotes}
                          </p>
                        </div>
                      )}

                      {record.cleanTranscript && (
                        <div className="pt-4 border-t border-[#E5E0D8]">
                          <button
                            type="button"
                            onClick={() => toggleTranscript(record.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4E6E5D] hover:text-[#3D584A] cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Ocultar transcrição limpa</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Ver transcrição limpa da sessão</span>
                              </>
                            )}
                          </button>

                          {isExpanded && (
                            <div className="mt-3 p-4 rounded-lg bg-[#FAF8F5] border border-[#E5E0D8] text-xs text-[#3F4542] leading-relaxed whitespace-pre-line">
                              {record.cleanTranscript}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Histórico de Sessões */}
        <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E0D8]">
            <h2 className="font-display text-lg font-medium text-[#2C302E]">
              Histórico de Sessões
            </h2>
          </div>
          {patientSessions.length === 0 ? (
            <p className="px-6 py-8 text-sm text-[#636965] text-center">
              Nenhuma sessão cadastrada para este paciente.
            </p>
          ) : (
            <div className="divide-y divide-[#E5E0D8]">
              {patientSessions.map((ses) => (
                <div
                  key={ses.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-[#2C302E] tabular-nums">
                      {formatDateBR(ses.date)}
                    </span>
                    <span className="text-[#636965] tabular-nums">{ses.time}</span>
                    <span className="text-[#636965]" aria-hidden="true">
                      ·
                    </span>
                    <span className={`font-medium ${getSessionStatusStyle(ses.status)}`}>
                      {ses.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-[#2C302E] tabular-nums">
                      {formatCurrencyBRL(ses.value)}
                    </span>
                    <span
                      className={`text-xs font-medium ${getPaymentStatusStyle(ses.paymentStatus)}`}
                    >
                      {ses.paymentStatus}
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartAttendance(selectedPatient.id, ses.id)}
                      className="text-xs font-medium text-[#4E6E5D] hover:underline cursor-pointer"
                    >
                      Abrir no Atendimento
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {modalNode}
      </div>
    );
  }

  // Lista Geral de Pacientes
  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E5E0D8]">
        <div>
          <p className="text-sm text-[#636965] tabular-nums">
            {patients.length} {patients.length === 1 ? "paciente ativo" : "pacientes ativos"}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#2C302E]">
            Pacientes
          </h1>
        </div>

        <button
          type="button"
          onClick={openNewPatientModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#4E6E5D] text-white text-sm font-medium hover:bg-[#3D584A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Novo Paciente</span>
        </button>
      </header>

      {/* Search */}
      <div className="relative max-w-md">
        <Search
          className="w-4 h-4 text-[#6D7470] absolute left-3.5 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Buscar por nome, telefone ou e-mail..."
          className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#DCD6CC] bg-white text-sm text-[#2C302E] placeholder:text-[#8A918D] focus:outline-none focus:border-[#4E6E5D]"
        />
      </div>

      {/* Patient Directory */}
      {filteredPatients.length === 0 ? (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-12 text-center">
          <UserPlus className="w-8 h-8 text-[#9BA19D] mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-medium text-[#2C302E]">Nenhum paciente encontrado.</p>
          <p className="mt-1 text-xs text-[#636965]">
            {searchTerm
              ? "Tente buscar por outro termo ou limpe o filtro."
              : "Cadastre seu primeiro paciente para iniciar os prontuários."}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E0D8] rounded-xl divide-y divide-[#E5E0D8] overflow-hidden">
          {filteredPatients.map((patient) => {
            const countRecords = clinicalRecords.filter((r) => r.patientId === patient.id).length;
            const countSessions = sessions.filter((s) => s.patientId === patient.id).length;

            return (
              <div
                key={patient.id}
                onClick={() => onSelectPatient(patient.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectPatient(patient.id);
                  }
                }}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 hover:bg-[#FAF8F5] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#4E6E5D]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#2C302E] truncate">
                    {patient.fullName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#636965] truncate">
                    {patient.phone || "Sem telefone"} · {patient.email || "Sem e-mail"}
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs text-[#636965] shrink-0 tabular-nums">
                  <span>{countSessions} sessões</span>
                  <span aria-hidden="true">·</span>
                  <span>{countRecords} evoluções</span>
                  <span className="text-[#4E6E5D] font-medium ml-2">Abrir ficha &rarr;</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalNode}
    </div>
  );
}
