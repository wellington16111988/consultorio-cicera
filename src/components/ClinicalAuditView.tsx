import { useMemo } from "react";
import { History, RefreshCw, FileText, Trash2 } from "lucide-react";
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
  patient_id: "Paciente (ID)",
  session_id: "Sessão (ID)",
  user_id: "Utilizador (ID)",
  updated_at: "Atualizado em",
};

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

function changedFields(entry: ClinicalAuditEntry): string[] {
  const before = entry.oldRecord ?? {};
  const after = entry.newRecord ?? {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}

export function ClinicalAuditView({ entries, patients, onRefresh }: ClinicalAuditViewProps) {
  const patientNames = useMemo(
    () => new Map(patients.map((patient) => [patient.id, patient.fullName])),
    [patients]
  );

  return (
    <section className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#4E6E5D]">
            <History className="w-5 h-5" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-[0.16em]">Rastreabilidade</span>
          </div>
          <h1 className="mt-2 text-2xl font-display text-[#2C302E]">Histórico clínico</h1>
          <p className="mt-1 text-sm text-[#636965]">Registo de alterações e eliminações de prontuários.</p>
        </div>
        <button type="button" onClick={onRefresh} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E5E0D8] bg-white px-3 py-2 text-sm text-[#575E5A] hover:bg-[#F2EFE9]">
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Atualizar
        </button>
      </header>

      <div className="rounded-xl border border-[#E5E0D8] bg-white p-4 text-xs leading-relaxed text-[#636965]">
        O histórico é apresentado apenas à conta autenticada autorizada pelo Supabase. Os registos são de auditoria e não substituem o prontuário atual.
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D8D2C8] bg-white px-6 py-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-[#8B948E]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#2C302E]">Ainda não existem alterações registadas.</p>
          <p className="mt-1 text-xs text-[#737B76]">As próximas edições ou eliminações de prontuários aparecerão aqui.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const patientId = String(entry.oldRecord?.patient_id ?? entry.newRecord?.patient_id ?? "");
            const patientName = patientNames.get(patientId) ?? "Paciente";
            const fields = changedFields(entry);
            const isDelete = entry.eventType === "DELETE";
            return (
              <article key={entry.id} className="rounded-xl border border-[#E5E0D8] bg-white p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 rounded-lg p-2 ${isDelete ? "bg-[#F9ECEC] text-[#9E4747]" : "bg-[#EAF0EB] text-[#4E6E5D]"}`}>
                      {isDelete ? <Trash2 className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#2C302E]">{isDelete ? "Prontuário eliminado" : "Prontuário alterado"}</p>
                      <p className="mt-0.5 text-xs text-[#636965]">{patientName}</p>
                    </div>
                  </div>
                  <time className="text-xs text-[#737B76]" dateTime={entry.changedAt}>
                    {new Date(entry.changedAt).toLocaleString("pt-PT")}
                  </time>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#636965]">
                  <span className="rounded-full bg-[#F2EFE9] px-2.5 py-1">{entry.eventType}</span>
                  <span className="rounded-full bg-[#F2EFE9] px-2.5 py-1">{fields.length} campo(s) alterado(s)</span>
                </div>

                <details className="mt-4 border-t border-[#EEEAE4] pt-3">
                  <summary className="cursor-pointer text-xs font-semibold text-[#4E6E5D]">Ver detalhes da alteração</summary>
                  <div className="mt-3 space-y-4">
                    {(fields.length ? fields : Object.keys(entry.oldRecord)).map((field) => (
                      <div key={field} className="space-y-2">
                        <h3 className="text-xs font-semibold text-[#424944]">{FIELD_LABELS[field] ?? field}</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <div className="rounded-lg bg-[#F8F6F2] p-3 min-w-0">
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#737B76]">Anterior</p>
                            <pre className="whitespace-pre-wrap break-words font-sans text-xs text-[#424944]">{displayValue(entry.oldRecord[field])}</pre>
                          </div>
                          <div className="rounded-lg bg-[#F1F5F1] p-3 min-w-0">
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#587260]">Novo</p>
                            <pre className="whitespace-pre-wrap break-words font-sans text-xs text-[#424944]">{displayValue(entry.newRecord?.[field])}</pre>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
                <p className="mt-3 text-[10px] text-[#8A918D]">ID do registo: {entry.clinicalNoteId}</p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
