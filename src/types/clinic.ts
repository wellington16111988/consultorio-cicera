export type SessionStatus = "Agendada" | "Realizada" | "Faltou" | "Cancelada";

export type PaymentStatus = "Pendente" | "Pago";

export interface Patient {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  emergencyContact: string;
  anamnesis: string;
  createdAt: string;
  updatedAt: string;
}

export interface Session {
  id: string;
  patientId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  value: number; // BRL
  status: SessionStatus;
  paymentStatus: PaymentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicalRecord {
  id: string;
  patientId: string;
  sessionId: string | null;
  structuredEvolution: string;
  cleanTranscript: string;
  privateNotes: string;
  createdAt: string;
  updatedAt: string;
}

export type NewPatientInput = Omit<Patient, "id" | "createdAt" | "updatedAt">;
export type UpdatePatientInput = Partial<NewPatientInput>;

export type NewSessionInput = Omit<Session, "id" | "createdAt" | "updatedAt">;
export type UpdateSessionInput = Partial<NewSessionInput>;

export type NewClinicalRecordInput = Omit<ClinicalRecord, "id" | "createdAt" | "updatedAt">;

export interface ClinicDataSnapshot {
  patients: Patient[];
  sessions: Session[];
  clinicalRecords: ClinicalRecord[];
}


export interface ClinicalAuditEntry {
  id: string;
  clinicalNoteId: string;
  ownerUserId: string;
  actorUserId: string | null;
  eventType: "UPDATE" | "DELETE";
  oldRecord: Record<string, unknown>;
  newRecord: Record<string, unknown> | null;
  changedAt: string;
}
