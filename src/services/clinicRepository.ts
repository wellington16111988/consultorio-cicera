import { supabase } from "../lib/supabase";
import type { Tables, TablesUpdate } from "../types/database";
import {
  ClinicDataSnapshot,
  ClinicalRecord,
  NewClinicalRecordInput,
  NewPatientInput,
  NewSessionInput,
  Patient,
  PaymentStatus,
  Session,
  SessionStatus,
  UpdatePatientInput,
  UpdateSessionInput,
} from "../types/clinic";

export interface ClinicRepository {
  loadAll(): Promise<ClinicDataSnapshot>;
  createPatient(input: NewPatientInput): Promise<Patient>;
  updatePatient(id: string, input: UpdatePatientInput): Promise<Patient>;
  createSession(input: NewSessionInput): Promise<Session>;
  updateSession(id: string, input: UpdateSessionInput): Promise<Session>;
  deleteSession(id: string): Promise<void>;
  createClinicalRecord(input: NewClinicalRecordInput): Promise<ClinicalRecord>;
  updateClinicalRecord(
    id: string,
    input: Partial<NewClinicalRecordInput>
  ): Promise<ClinicalRecord>;
  loadClinicalAuditLog(): Promise<import("../types/clinic").ClinicalAuditEntry[]>;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function parseSessionDateToLocalParts(sessionDateStr: string): {
  date: string;
  time: string;
} {
  if (!sessionDateStr) {
    return { date: "", time: "00:00" };
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(sessionDateStr)) {
    return { date: sessionDateStr, time: "00:00" };
  }

  const parsed = new Date(sessionDateStr);
  if (Number.isNaN(parsed.getTime())) {
    return {
      date: sessionDateStr.slice(0, 10),
      time: sessionDateStr.slice(11, 16) || "00:00",
    };
  }

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  const hours = String(parsed.getHours()).padStart(2, "0");
  const minutes = String(parsed.getMinutes()).padStart(2, "0");

  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${minutes}`,
  };
}

function combineLocalDateAndTimeToISO(dateStr: string, timeStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute] = (timeStr || "00:00").split(":").map(Number);

  if (!year || !month || !day) {
    return new Date().toISOString();
  }

  const localDate = new Date(
    year,
    month - 1,
    day,
    Number.isFinite(hour) ? hour : 0,
    Number.isFinite(minute) ? minute : 0,
    0,
    0
  );
  return localDate.toISOString();
}

function mapPatientRow(row: Tables<"patients">): Patient {
  const createdAt = asString(row.created_at, new Date().toISOString());
  return {
    id: asString(row.id),
    fullName: asString(row.full_name),
    phone: asString(row.phone),
    email: asString(row.email),
    emergencyContact: asString(row.emergency_contact),
    anamnesis: asString(row.anamnesis),
    createdAt,
    updatedAt: asString(row.updated_at, createdAt),
  };
}

function mapSessionRow(row: Tables<"sessions">): Session {
  const createdAt = asString(row.created_at, new Date().toISOString());
  const { date, time } = parseSessionDateToLocalParts(asString(row.session_date));

  return {
    id: asString(row.id),
    patientId: asString(row.patient_id),
    date,
    time,
    value: Number(row.price ?? 0),
    status: (asString(row.status, "Agendada") as SessionStatus) || "Agendada",
    paymentStatus:
      (asString(row.payment_status, "Pendente") as PaymentStatus) || "Pendente",
    createdAt,
    updatedAt: asString(row.updated_at, createdAt),
  };
}

function mapClinicalNoteRow(row: Tables<"clinical_notes">): ClinicalRecord {
  const createdAt = asString(row.created_at, new Date().toISOString());
  return {
    id: asString(row.id),
    patientId: asString(row.patient_id),
    sessionId: typeof row.session_id === "string" ? row.session_id : null,
    structuredEvolution: asString(row.structured_summary),
    cleanTranscript: asString(row.raw_transcription),
    privateNotes: asString(row.private_notes),
    createdAt,
    updatedAt: asString(row.updated_at, createdAt),
  };
}

async function getAuthenticatedUserId(): Promise<string> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.user?.id) {
    throw new Error("Sessão expirada. Faça login novamente.");
  }

  return session.user.id;
}

class SupabaseClinicRepository implements ClinicRepository {
  async loadAll(): Promise<ClinicDataSnapshot> {
    const [patientsRes, sessionsRes, notesRes] = await Promise.all([
      supabase
        .from("patients")
        .select(
          "id, user_id, full_name, phone, email, emergency_contact, anamnesis, status, created_at, updated_at"
        )
        .order("created_at, updated_at", { ascending: false }),
      supabase
        .from("sessions")
        .select(
          "id, user_id, patient_id, session_date, status, price, payment_status, created_at, updated_at"
        )
        .order("session_date", { ascending: true }),
      supabase
        .from("clinical_notes")
        .select(
          "id, user_id, session_id, patient_id, raw_transcription, structured_summary, private_notes, created_at, updated_at"
        )
        .order("created_at, updated_at", { ascending: false }),
    ]);

    if (patientsRes.error) {
      throw new Error(`Erro ao carregar pacientes: ${patientsRes.error.message}`);
    }
    if (sessionsRes.error) {
      throw new Error(`Erro ao carregar sessões: ${sessionsRes.error.message}`);
    }
    if (notesRes.error) {
      throw new Error(`Erro ao carregar prontuários: ${notesRes.error.message}`);
    }

    return {
      patients: (patientsRes.data ?? []).map((row) =>
        mapPatientRow(row)
      ),
      sessions: (sessionsRes.data ?? []).map((row) =>
        mapSessionRow(row)
      ),
      clinicalRecords: (notesRes.data ?? []).map((row) =>
        mapClinicalNoteRow(row)
      ),
    };
  }

  async createPatient(input: NewPatientInput): Promise<Patient> {
    const userId = await getAuthenticatedUserId();

    const { data, error } = await supabase
      .from("patients")
      .insert({
        user_id: userId,
        full_name: input.fullName,
        phone: input.phone,
        email: input.email,
        emergency_contact: input.emergencyContact,
        anamnesis: input.anamnesis,
        status: "Ativo",
      })
      .select(
        "id, user_id, full_name, phone, email, emergency_contact, anamnesis, status, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Não foi possível cadastrar o paciente.");
    }

    return mapPatientRow(data);
  }

  async updatePatient(id: string, input: UpdatePatientInput): Promise<Patient> {
    const payload: TablesUpdate<"patients"> = {};
    if (input.fullName !== undefined) payload.full_name = input.fullName;
    if (input.phone !== undefined) payload.phone = input.phone;
    if (input.email !== undefined) payload.email = input.email;
    if (input.emergencyContact !== undefined) {
      payload.emergency_contact = input.emergencyContact;
    }
    if (input.anamnesis !== undefined) payload.anamnesis = input.anamnesis;
    if (Object.keys(payload).length === 0) {
      throw new Error("Nenhuma alteração foi informada para o paciente.");
    }

    const { data, error } = await supabase
      .from("patients")
      .update(payload)
      .eq("id", id)
      .select(
        "id, user_id, full_name, phone, email, emergency_contact, anamnesis, status, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Não foi possível atualizar o paciente.");
    }

    return mapPatientRow(data);
  }

  async createSession(input: NewSessionInput): Promise<Session> {
    const userId = await getAuthenticatedUserId();
    const sessionDate = combineLocalDateAndTimeToISO(input.date, input.time);

    const { data, error } = await supabase
      .from("sessions")
      .insert({
        user_id: userId,
        patient_id: input.patientId,
        session_date: sessionDate,
        status: input.status,
        price: input.value,
        payment_status: input.paymentStatus,
      })
      .select(
        "id, user_id, patient_id, session_date, status, price, payment_status, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Não foi possível agendar a sessão.");
    }

    return mapSessionRow(data);
  }

  async updateSession(id: string, input: UpdateSessionInput): Promise<Session> {
    const payload: TablesUpdate<"sessions"> = {};
    if (input.patientId !== undefined) payload.patient_id = input.patientId;
    if (input.date !== undefined || input.time !== undefined) {
      payload.session_date = combineLocalDateAndTimeToISO(
        input.date ?? new Date().toISOString().slice(0, 10),
        input.time ?? "00:00"
      );
    }
    if (input.status !== undefined) payload.status = input.status;
    if (input.value !== undefined) payload.price = input.value;
    if (input.paymentStatus !== undefined) {
      payload.payment_status = input.paymentStatus;
    }
    if (Object.keys(payload).length === 0) {
      throw new Error("Nenhuma alteração foi informada para a sessão.");
    }

    const { data, error } = await supabase
      .from("sessions")
      .update(payload)
      .eq("id", id)
      .select(
        "id, user_id, patient_id, session_date, status, price, payment_status, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Não foi possível atualizar a sessão.");
    }

    return mapSessionRow(data);
  }

  async deleteSession(id: string): Promise<void> {
    const { error } = await supabase.from("sessions").delete().eq("id", id);
    if (error) {
      throw new Error(error.message || "Não foi possível remover a sessão.");
    }
  }

  async loadClinicalAuditLog(): Promise<import("../types/clinic").ClinicalAuditEntry[]> {
    const { data, error } = await supabase
      .from("clinical_note_audit_log")
      .select("id, clinical_note_id, owner_user_id, actor_user_id, event_type, old_record, new_record, changed_at")
      .order("changed_at", { ascending: false })
      .limit(200);

    if (error) {
      throw new Error(error.message || "Não foi possível carregar o histórico clínico.");
    }

    return (data ?? []).map((row) => ({
      id: row.id,
      clinicalNoteId: row.clinical_note_id,
      ownerUserId: row.owner_user_id,
      actorUserId: row.actor_user_id,
      eventType: row.event_type as "UPDATE" | "DELETE",
      oldRecord: (row.old_record ?? {}) as Record<string, unknown>,
      newRecord: row.new_record as Record<string, unknown> | null,
      changedAt: row.changed_at,
    }));
  }

  async createClinicalRecord(input: NewClinicalRecordInput): Promise<ClinicalRecord> {
    const userId = await getAuthenticatedUserId();

    const { data, error } = await supabase
      .from("clinical_notes")
      .insert({
        user_id: userId,
        patient_id: input.patientId,
        session_id: input.sessionId || null,
        raw_transcription: input.cleanTranscript,
        structured_summary: input.structuredEvolution,
        private_notes: input.privateNotes,
      })
      .select(
        "id, user_id, session_id, patient_id, raw_transcription, structured_summary, private_notes, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      throw new Error(
        error?.message || "Não foi possível salvar a evolução clínica no prontuário."
      );
    }

    return mapClinicalNoteRow(data);
  }

  async updateClinicalRecord(
    id: string,
    input: Partial<NewClinicalRecordInput>
  ): Promise<ClinicalRecord> {
    const payload: TablesUpdate<"clinical_notes"> = {};
    if (input.patientId !== undefined) payload.patient_id = input.patientId;
    if (input.sessionId !== undefined) payload.session_id = input.sessionId || null;
    if (input.cleanTranscript !== undefined) {
      payload.raw_transcription = input.cleanTranscript;
    }
    if (input.structuredEvolution !== undefined) {
      payload.structured_summary = input.structuredEvolution;
    }
    if (input.privateNotes !== undefined) {
      payload.private_notes = input.privateNotes;
    }
    if (Object.keys(payload).length === 0) {
      throw new Error("Nenhuma alteração foi informada para a evolução clínica.");
    }

    const { data, error } = await supabase
      .from("clinical_notes")
      .update(payload)
      .eq("id", id)
      .select(
        "id, user_id, session_id, patient_id, raw_transcription, structured_summary, private_notes, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Não foi possível atualizar a evolução clínica.");
    }

    return mapClinicalNoteRow(data);
  }
}

export const clinicRepository: ClinicRepository = new SupabaseClinicRepository();
