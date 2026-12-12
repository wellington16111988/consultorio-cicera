import { useMemo } from "react";
import { History, RefreshCw, FileText, Trash2, Plus } from "lucide-react";
import type { ClinicalAuditEntry, Patient } from "../types/clinic";

interface ClinicalAuditViewProps {
  entries: ClinicalAuditEntry[];
  patients: Patient[];
  onRefresh: () => void;
}

const FIELD_LABELS: Record<string, string> = {
  raw_transcription: "Transcrição",
  structured_summary: "Evolução clínica",
  private_notes: "Notas privadas",
  patient_id: "Paciente",
  session_id: "Sessão",
  user_id: "Utilizador",
  updated_at: "Data de atualização",
};

export function ClinicalAuditView({ entries, patients, onRefresh }: ClinicalAuditViewProps) {
  const patientNames = useMemo(() => new Map(patients.map((patient) => [patient.id, patient.fullName])), [patients]);

  return (
    <section className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#5A7265]">
            <History className="w-5 h-5" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-[0.16em]">Rastreabilidade</span>
          </div>
          <h1 className="mt-2 text-2xl font-display text-[#26332D]">Histórico clínico</h1>
          <p className="mt-1 text-sm text-[#68716B]">Registo de criação, alterações e eliminações de prontuários.</p>
        </div>
        <button type="button" onClick={onRefresh} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E2DED5] bg-white px-3 py-2 text-sm text-[#59635D] hover:bg-[#EFECE4]">
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Atualizar
        </button>
      </header>

      <div className="rounded-xl border border-[#E2DED5] bg-white p-4 text-xs leading-relaxed text-[#68716B]">
        O histórico guarda apenas metadados de auditoria e os nomes dos campos alterados. Não apresenta nem duplica conteúdo clínico.
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D8D2C8] bg-white px-6 py-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-[#8B948E]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#26332D]">Ainda não existem alterações registadas.</p>
          <p className="mt-1 text-xs text-[#737B76]">As próximas criações, edições ou eliminações aparecerão aqui.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const patientId = entry.changedFields.includes("patient_id") ? null : null;
            const patientName = patientId ? patientNames.get(patientId) : null;
            const isDelete = entry.eventType === "DELETE";
            const isInsert = entry.eventType === "INSERT";
            return (
              <article key={entry.id} className="rounded-xl border border-[#E2DED5] bg-white p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 rounded-lg p-2 ${isDelete ? "bg-[#F9ECEC] text-[#9E4747]" : "bg-[#EAF0EB] text-[#5A7265]"}`}>
                      {isDelete ? <Trash2 className="h-4 w-4" /> : isInsert ? <Plus className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#26332D]">{isDelete ? "Prontuário eliminado" : isInsert ? "Prontuário criado" : "Prontuário alterado"}</p>
                      <p className="mt-0.5 text-xs text-[#68716B]">{patientName ?? "Registo clínico"} · {entry.clinicalNoteId}</p>
                    </div>
                  </div>
                  <time className="text-xs text-[#737B76]" dateTime={entry.changedAt}>{new Date(entry.changedAt).toLocaleString("pt-PT")}</time>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#68716B]">
                  <span className="rounded-full bg-[#EFECE4] px-2.5 py-1">{entry.eventType}</span>
                  <span className="rounded-full bg-[#EFECE4] px-2.5 py-1">{entry.changedFields.length} campo(s)</span>
                  <span className="rounded-full bg-[#EFECE4] px-2.5 py-1">Utilizador: {entry.actorUserId ?? "Sistema"}</span>
                </div>
                <details className="mt-4 border-t border-[#EEEAE4] pt-3">
                  <summary className="cursor-pointer text-xs font-semibold text-[#5A7265]">Ver campos envolvidos</summary>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {entry.changedFields.map((field) => (
                      <li key={field} className="rounded-md bg-[#F1F5F1] px-3 py-2 text-xs text-[#424944]">{FIELD_LABELS[field] ?? field}</li>
                    ))}
                    {entry.changedFields.length === 0 && <li className="text-xs text-[#737B76]">Sem campos discriminados.</li>}
                  </ul>
                </details>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
