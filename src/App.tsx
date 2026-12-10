import { useCallback, useEffect, useState } from "react";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { AppTab, Sidebar } from "./components/Sidebar";
import { LoginView } from "./components/LoginView";
import { AgendaView } from "./components/AgendaView";
import { DashboardOverviewView } from "./components/DashboardOverviewView";
import { PatientsView } from "./components/PatientsView";
import { AttendanceAIView } from "./components/AttendanceAIView";
import { FinanceView } from "./components/FinanceView";
import { ClinicalAuditView } from "./components/ClinicalAuditView";
import { supabase } from "./lib/supabase";
import { clinicRepository } from "./services/clinicRepository";
import {
  ClinicalRecord,
  ClinicalAuditEntry,
  NewClinicalRecordInput,
  NewPatientInput,
  NewSessionInput,
  Patient,
  Session,
  UpdatePatientInput,
  UpdateSessionInput,
} from "./types/clinic";

export default function App() {
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [patients, setPatients] = useState<Patient[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [clinicalRecords, setClinicalRecords] = useState<ClinicalRecord[]>([]);
  const [auditEntries, setAuditEntries] = useState<ClinicalAuditEntry[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Navigation context states
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [attendancePatientId, setAttendancePatientId] = useState<string | null>(null);
  const [attendanceSessionId, setAttendanceSessionId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setAuthSession(data.session ?? null);
        setAuthChecking(false);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthSession(null);
        setAuthChecking(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setAuthSession(nextSession ?? null);
      setAuthChecking(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const fetchClinicData = useCallback(async () => {
    setLoadError(null);
    setIsLoaded(false);
    try {
      const snapshot = await clinicRepository.loadAll();
      setPatients(snapshot.patients);
      setSessions(snapshot.sessions);
      setClinicalRecords(snapshot.clinicalRecords);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Não foi possível carregar os dados do consultório.";
      setLoadError(message);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!authSession) {
      setPatients([]);
      setSessions([]);
      setClinicalRecords([]);
      setAuditEntries([]);
      setIsLoaded(false);
      setLoadError(null);
      return;
    }

    void fetchClinicData();
  }, [authSession, fetchClinicData]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setPatients([]);
    setSessions([]);
    setClinicalRecords([]);
    setAuditEntries([]);
    setSelectedPatientId(null);
    setAttendancePatientId(null);
    setAttendanceSessionId(null);
    setActiveTab("dashboard");
  };

  const handleCreatePatient = async (input: NewPatientInput): Promise<Patient> => {
    const created = await clinicRepository.createPatient(input);
    setPatients((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdatePatient = async (
    id: string,
    input: UpdatePatientInput
  ): Promise<void> => {
    const updated = await clinicRepository.updatePatient(id, input);
    setPatients((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleCreateSession = async (input: NewSessionInput): Promise<Session> => {
    const created = await clinicRepository.createSession(input);
    setSessions((prev) => [...prev, created]);
    return created;
  };

  const handleUpdateSession = async (
    id: string,
    input: UpdateSessionInput
  ): Promise<void> => {
    const updated = await clinicRepository.updateSession(id, input);
    setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const handleSaveClinicalRecord = async (
    input: NewClinicalRecordInput
  ): Promise<ClinicalRecord> => {
    const created = await clinicRepository.createClinicalRecord(input);
    setClinicalRecords((prev) => [created, ...prev]);
    return created;
  };

  const handleLoadAuditLog = async () => {
    try {
      setLoadError(null);
      const entries = await clinicRepository.loadClinicalAuditLog();
      setAuditEntries(entries);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Não foi possível carregar o histórico clínico.");
    }
  };

  const handleStartAttendance = (patientId: string, sessionId?: string) => {
    setAttendancePatientId(patientId);
    setAttendanceSessionId(sessionId ?? null);
    setActiveTab("atendimento");
  };

  const handleOpenPatientChart = (patientId: string) => {
    setSelectedPatientId(patientId);
    setActiveTab("pacientes");
  };

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab === "historico") void handleLoadAuditLog();
    if (tab !== "pacientes") {
      setSelectedPatientId(null);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] text-[#636965] text-sm">
        Verificando sessão...
      </div>
    );
  }

  if (!authSession) {
    return <LoginView />;
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#FAF8F5] text-[#2C302E]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        mobileOpen={mobileMenuOpen}
        onToggleMobile={setMobileMenuOpen}
        userEmail={authSession.user.email}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 min-w-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 sm:py-10">
          {loadError && (
            <div
              role="alert"
              className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F9ECEC] border border-[#EBCACA] text-[#9E4747] text-sm"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void fetchClinicData()}
                className="text-xs font-semibold underline self-start sm:self-auto cursor-pointer whitespace-nowrap"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {!isLoaded ? (
            <div className="space-y-4">
              <div className="h-8 w-56 rounded-lg bg-[#EAE5DC]" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="h-28 rounded-xl bg-[#F2EFE9]" />
                <div className="h-28 rounded-xl bg-[#F2EFE9]" />
                <div className="h-28 rounded-xl bg-[#F2EFE9]" />
              </div>
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && (
                <DashboardOverviewView
                  patients={patients}
                  sessions={sessions}
                  onNavigate={handleSelectTab}
                />
              )}

              {activeTab === "agenda" && (
                <AgendaView
                  patients={patients}
                  sessions={sessions}
                  onCreateSession={async (input) => {
                    await handleCreateSession(input);
                  }}
                  onUpdateSession={handleUpdateSession}
                  onStartAttendance={handleStartAttendance}
                  onOpenPatient={handleOpenPatientChart}
                  onNavigateToPatients={() => handleSelectTab("pacientes")}
                />
              )}

              {activeTab === "pacientes" && (
                <PatientsView
                  patients={patients}
                  sessions={sessions}
                  clinicalRecords={clinicalRecords}
                  selectedPatientId={selectedPatientId}
                  onSelectPatient={setSelectedPatientId}
                  onCreatePatient={handleCreatePatient}
                  onUpdatePatient={handleUpdatePatient}
                  onStartAttendance={handleStartAttendance}
                />
              )}

              {activeTab === "atendimento" && (
                <AttendanceAIView
                  patients={patients}
                  sessions={sessions}
                  initialPatientId={attendancePatientId}
                  initialSessionId={attendanceSessionId}
                  onCreateSession={handleCreateSession}
                  onUpdateSession={handleUpdateSession}
                  onSaveClinicalRecord={handleSaveClinicalRecord}
                  onOpenPatientChart={handleOpenPatientChart}
                />
              )}

              {activeTab === "historico" && (
                <ClinicalAuditView
                  entries={auditEntries}
                  patients={patients}
                  onRefresh={() => void handleLoadAuditLog()}
                />
              )}

              {activeTab === "financeiro" && (
                <FinanceView
                  patients={patients}
                  sessions={sessions}
                  onUpdateSession={handleUpdateSession}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
