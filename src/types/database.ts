export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Relationship = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.1" };
  public: {
    Tables: {
      clinical_note_audit_log: {
        Row: {
          id: string;
          clinical_note_id: string;
          owner_user_id: string;
          actor_user_id: string | null;
          event_type: string;
          old_record: Json;
          new_record: Json | null;
          changed_at: string;
        };
        Insert: {
          id?: string;
          clinical_note_id: string;
          owner_user_id: string;
          actor_user_id?: string | null;
          event_type: string;
          old_record: Json;
          new_record?: Json | null;
          changed_at?: string;
        };
        Update: {
          id?: string;
          clinical_note_id?: string;
          owner_user_id?: string;
          actor_user_id?: string | null;
          event_type?: string;
          old_record?: Json;
          new_record?: Json | null;
          changed_at?: string;
        };
        Relationships: Relationship[];
      };
      patients: {
        Row: {
          id: string;
          user_id: string;
          full_name: string;
          phone: string | null;
          email: string | null;
          emergency_contact: string | null;
          anamnesis: string | null;
          status: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          full_name: string;
          phone?: string | null;
          email?: string | null;
          emergency_contact?: string | null;
          anamnesis?: string | null;
          status?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          full_name?: string;
          phone?: string | null;
          email?: string | null;
          emergency_contact?: string | null;
          anamnesis?: string | null;
          status?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: Relationship[];
      };
      sessions: {
        Row: {
          id: string;
          user_id: string;
          patient_id: string;
          session_date: string;
          status: string | null;
          price: number | null;
          payment_status: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          patient_id: string;
          session_date: string;
          status?: string | null;
          price?: number | null;
          payment_status?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          patient_id?: string;
          session_date?: string;
          status?: string | null;
          price?: number | null;
          payment_status?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: Relationship[];
      };
      clinical_notes: {
        Row: {
          id: string;
          user_id: string;
          session_id: string | null;
          patient_id: string;
          raw_transcription: string | null;
          structured_summary: string;
          private_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          session_id?: string | null;
          patient_id: string;
          raw_transcription?: string | null;
          structured_summary: string;
          private_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          session_id?: string | null;
          patient_id?: string;
          raw_transcription?: string | null;
          structured_summary?: string;
          private_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: Relationship[];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];

export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
