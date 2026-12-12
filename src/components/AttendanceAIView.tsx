import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  FileAudio,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Save,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ClinicalRecord,
  NewClinicalRecordInput,
  NewSessionInput,
  Patient,
  Session,
  UpdateSessionInput,
} from "../types/clinic";
import { supabase } from "../lib/supabase";
import { formatCurrencyBRL, formatDateBR, getTodayDateInput } from "../utils/formatters";

interface AttendanceAIViewProps {
  patients: Patient[];
  sessions: Session[];
  initialPatientId: string | null;
  initialSessionId: string | null;
  onCreateSession: (input: NewSessionInput) => Promise<Session>;
  onUpdateSession: (id: string, input: UpdateSessionInput) => Promise<void>;
  onSaveClinicalRecord: (input: NewClinicalRecordInput) => Promise<ClinicalRecord>;
  onOpenPatientChart: (patientId: string) => void;
}

type RecordingState = "idle" | "recording" | "paused";

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function inferAudioMimeType(file: File): string | null {
  const allowedMimeTypes = ["audio/mpeg", "audio/mp3", "audio/wav", "audio/mp4", "audio/webm", "audio/ogg"];
  const suppliedMime = file.type.toLowerCase().split(";")[0];
  if (allowedMimeTypes.includes(suppliedMime)) return suppliedMime;
  const ext = file.name.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "mp3":
      return "audio/mp3";
    case "wav":
      return "audio/wav";
    case "m4a":
      return "audio/mp4";
    case "webm":
      return "audio/webm";
    case "ogg":
      return "audio/ogg";
    default:
      return null;
  }
}

export function AttendanceAIView({
  patients,
  sessions,
  initialPatientId,
  initialSessionId,
  onCreateSession,
  onUpdateSession,
  onSaveClinicalRecord,
  onOpenPatientChart,
}: AttendanceAIViewProps) {
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialPatientId || patients[0]?.id || ""
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string>(initialSessionId || "");

  // Avulsa inline creation state
  const [isCreatingAdHoc, setIsCreatingAdHoc] = useState(false);
  const [adHocValue, setAdHocValue] = useState("250");

  // Audio recorder state
  const [recordingState, setRecordingState] = useState<RecordingState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);

  // AI processing & form fields
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [structuredEvolution, setStructuredEvolution] = useState("");
  const [cleanTranscript, setCleanTranscript] = useState("");
  const [privateNotes, setPrivateNotes] = useState("");

  // Save state
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessPatientId, setSaveSuccessPatientId] = useState<string | null>(null);

  // Refs for microphone stream, recorder, chunks and analyser
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAudioBlobRef = useRef<Blob | null>(null);
  const audioPreviewUrlRef = useRef<string | null>(null);
  const processingAbortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (initialPatientId) {
      setSelectedPatientId(initialPatientId);
    }
  }, [initialPatientId]);

  useEffect(() => {
    if (initialSessionId) {
      setSelectedSessionId(initialSessionId);
    }
  }, [initialSessionId]);

  const patientSessions = useMemo(() => {
    return sessions
      .filter((s) => s.patientId === selectedPatientId)
      .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  }, [sessions, selectedPatientId]);

  useEffect(() => {
    if (!selectedPatientId && patients.length > 0) {
      setSelectedPatientId(patients[0].id);
    }
  }, [patients, selectedPatientId]);

  // Auto-select most relevant session when patient changes if none explicitly matched
  useEffect(() => {
    if (
      selectedSessionId &&
      patientSessions.some((s) => s.id === selectedSessionId)
    ) {
      return;
    }
    const today = getTodayDateInput();
    const todayOrUpcoming = patientSessions.find(
      (s) => s.date >= today && s.status === "Agendada"
    );
    setSelectedSessionId(todayOrUpcoming?.id ?? "");
  }, [selectedPatientId, patientSessions, selectedSessionId]);

  const clearAudioResources = () => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    pendingAudioBlobRef.current = null;
    const previewUrl = audioPreviewUrlRef.current ?? audioPreviewUrl;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    audioPreviewUrlRef.current = null;
    setAudioPreviewUrl(null);
    setAudioFileName(null);
    setAudioLevel(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  useEffect(() => {
    return () => {
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
      }
      if (levelRafRef.current !== null) {
        window.cancelAnimationFrame(levelRafRef.current);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => undefined);
      }
      processingAbortControllerRef.current?.abort();
      processingAbortControllerRef.current = null;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.stop();
      }
      audioChunksRef.current = [];
      pendingAudioBlobRef.current = null;
      if (audioPreviewUrlRef.current) {
        URL.revokeObjectURL(audioPreviewUrlRef.current);
        audioPreviewUrlRef.current = null;
      }
    };
  }, []);

  const startLevelMonitoring = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      audioContextRef.current = ctx;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        levelRafRef.current = window.requestAnimationFrame(updateLevel);
      };
      levelRafRef.current = window.requestAnimationFrame(updateLevel);
    } catch {
      // Ignora caso Web Audio API não esteja disponível
    }
  };

  const processAudioBlobWithAI = async (blob: Blob, mimeType: string, label: string) => {
    if (blob.size > 50 * 1024 * 1024) {
      setAiError("O áudio excede o limite de 50 MB. Comprima o ficheiro ou divida a gravação em partes menores.");
      return;
    }
    setIsProcessingAI(true);
    setAiError(null);
    setSaveSuccessPatientId(null);
    const controller = new AbortController();
    processingAbortControllerRef.current?.abort();
    processingAbortControllerRef.current = controller;

    try {
      const {
        data: { session: authSession },
      } = await supabase.auth.getSession();

      if (!authSession?.access_token || !authSession.user?.id) {
        throw new Error("Sessão expirada. Faça login novamente para processar o áudio.");
      }

      const normalizedMimeType = mimeType.split(";")[0].trim().toLowerCase();
      const authorizeResponse = await fetch("/api/clinical/authorize-audio-upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authSession.access_token}`,
        },
        body: JSON.stringify({ fileSizeBytes: blob.size, mimeType: normalizedMimeType }),
        signal: controller.signal,
      });
      const authorization = await authorizeResponse.json().catch(() => null) as
        | { jobId?: string; storagePath?: string; token?: string; error?: string }
        | null;
      if (!authorizeResponse.ok || !authorization?.jobId || !authorization.storagePath || !authorization.token) {
        throw new Error(authorization?.error || "Não foi possível autorizar o envio do áudio.");
      }

      const { error: uploadError } = await supabase.storage
        .from("clinical-audio")
        .uploadToSignedUrl(authorization.storagePath, authorization.token, blob, {
          contentType: normalizedMimeType,
          cacheControl: "60",
        });
      if (uploadError) {
        throw new Error(`Não foi possível enviar o áudio para processamento: ${uploadError.message}`);
      }

      const response = await fetch("/api/clinical/process-audio", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authSession.access_token}`,
        },
        body: JSON.stringify({
          jobId: authorization.jobId,
          storagePath: authorization.storagePath,
          mimeType: normalizedMimeType,
        }),
        signal: controller.signal,
      });

      const responseText = await response.text();
      const dataLines = responseText
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim());
      const finalData = dataLines[dataLines.length - 1];
      let payload: {
        evolucaoClinica?: string;
        transcricaoLimpa?: string;
        error?: string;
      };
      try {
        payload = JSON.parse(finalData || responseText);
      } catch {
        throw new Error("O servidor terminou a ligação sem devolver um resultado válido. Tente novamente.");
      }

      if (!response.ok || payload.error) {
        throw new Error(payload.error || "Não foi possível processar o áudio com a IA.");
      }

      setStructuredEvolution(payload.evolucaoClinica || "");
      setCleanTranscript(payload.transcricaoLimpa || "");
      setAudioFileName(label);
    } catch (err) {
      if (controller.signal.aborted) return;
      const message =
        err instanceof Error ? err.message : "Erro ao processar o áudio.";
      setAiError(message);
    } finally {
      if (processingAbortControllerRef.current === controller) {
        processingAbortControllerRef.current = null;
      }
      if (!controller.signal.aborted) setIsProcessingAI(false);
    }
  };

  const handleStartRecording = async () => {
    setAiError(null);
    setSaveSuccessPatientId(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAiError(
        "Seu navegador não oferece suporte à captura de microfone. Utilize o envio de arquivo de áudio."
      );
      return;
    }

    try {
      clearAudioResources();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg",
      ];
      const supportedType = preferredTypes.find((type) =>
        MediaRecorder.isTypeSupported(type)
      );
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setElapsedSeconds(0);
      setRecordingState("recording");

      startLevelMonitoring(stream);

      timerIntervalRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setAiError(
        "Não foi possível acessar o microfone. Verifique as permissões do navegador."
      );
    }
  };

  const handlePauseOrResume = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    if (recordingState === "recording" && recorder.state === "recording") {
      recorder.pause();
      setRecordingState("paused");
      setAudioLevel(0);
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    } else if (recordingState === "paused" && recorder.state === "paused") {
      recorder.resume();
      setRecordingState("recording");
      timerIntervalRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    }
  };

  const handleFinishRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    setAudioLevel(0);
    setRecordingState("idle");

    const mimeType = recorder.mimeType || "audio/webm";

    recorder.onstop = () => {
      const blob = new Blob(audioChunksRef.current, { type: mimeType });
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => undefined);
        audioContextRef.current = null;
      }
      analyserRef.current = null;

      if (blob.size < 100) {
        setAiError("A gravação ficou vazia ou muito curta. Tente gravar novamente.");
        return;
      }

      const objectUrl = URL.createObjectURL(blob);
      audioPreviewUrlRef.current = objectUrl;
      setAudioPreviewUrl(objectUrl);
      pendingAudioBlobRef.current = blob;

      void processAudioBlobWithAI(
        blob,
        mimeType,
        `Gravação da sessão (${formatTimer(elapsedSeconds)})`
      );
    };

    if (recorder.state !== "inactive") {
      recorder.stop();
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setAiError(null);
    setSaveSuccessPatientId(null);

    if (file.size > 50 * 1024 * 1024) {
      setAiError("O ficheiro selecionado ultrapassa o limite de 50 MB. Comprima-o ou divida-o em partes menores.");
      event.target.value = "";
      return;
    }

    const mimeType = inferAudioMimeType(file);
    if (!mimeType) {
      setAiError("Formato não suportado. Envie um ficheiro MP3, WAV, M4A, WEBM ou OGG.");
      event.target.value = "";
      return;
    }
    clearAudioResources();

    const objectUrl = URL.createObjectURL(file);
    audioPreviewUrlRef.current = objectUrl;
    setAudioPreviewUrl(objectUrl);
    pendingAudioBlobRef.current = file;

    await processAudioBlobWithAI(file, mimeType, file.name);
  };

  const handleCreateAdHocSession = async () => {
    if (!selectedPatientId) {
      setAiError("Selecione um paciente antes de criar uma sessão avulsa.");
      return;
    }
    const parsedVal = Number(adHocValue.replace(",", "."));
    if (Number.isNaN(parsedVal) || parsedVal < 0) {
      setAiError("Informe um valor válido para a sessão avulsa.");
      return;
    }

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    const newSession = await onCreateSession({
      patientId: selectedPatientId,
      date: getTodayDateInput(),
      time: timeStr,
      value: parsedVal,
      status: "Realizada",
      paymentStatus: "Pendente",
    });

    setSelectedSessionId(newSession.id);
    setIsCreatingAdHoc(false);
    setAiError(null);
  };

  const handleSaveToPatientChart = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError(null);

    if (!selectedPatientId) {
      setAiError("Selecione o paciente para salvar no prontuário.");
      return;
    }

    if (!structuredEvolution.trim() && !cleanTranscript.trim() && !privateNotes.trim()) {
      setAiError(
        "Preencha ou gere ao menos a evolução clínica, transcrição ou anotações privadas antes de salvar."
      );
      return;
    }

    setIsSaving(true);
    try {
      const targetSessionId = selectedSessionId || null;

      if (targetSessionId) {
        const linked = sessions.find((s) => s.id === targetSessionId);
        if (linked && linked.status === "Agendada") {
          await onUpdateSession(linked.id, { status: "Realizada" });
        }
      }

      await onSaveClinicalRecord({
        patientId: selectedPatientId,
        sessionId: targetSessionId,
        structuredEvolution: structuredEvolution.trim(),
        cleanTranscript: cleanTranscript.trim(),
        privateNotes: privateNotes.trim(),
      });

      // Descartar completamente o áudio da memória após salvar no prontuário
      clearAudioResources();
      setStructuredEvolution("");
      setCleanTranscript("");
      setPrivateNotes("");
      setElapsedSeconds(0);
      setSaveSuccessPatientId(selectedPatientId);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Não foi possível salvar no prontuário. Tente novamente.";
      setAiError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#E2DED5]">
        <p className="text-sm text-[#68716B]">Registro clínico assistido por inteligência artificial</p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#26332D]">
          Atendimento &amp; IA (Prontuário)
        </h1>
      </header>

      {saveSuccessPatientId && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#EDF2EE] border border-[#C6D6CB] text-[#2E664A]"
        >
          <div className="flex items-center gap-2.5 text-sm font-medium">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>
              Evolução salva no prontuário do paciente e arquivo de áudio descartado da memória.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenPatientChart(saveSuccessPatientId)}
            className="text-xs font-semibold underline hover:text-[#1F4A35] self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            Ver ficha do paciente &rarr;
          </button>
        </div>
      )}

      {/* Passo 1: Selecionar Paciente e Sessão */}
      <section className="bg-white border border-[#E2DED5] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-medium text-[#26332D]">
            1. Paciente e Sessão
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="attendance-patient"
              className="block text-xs font-medium text-[#59635D] mb-1.5"
            >
              Paciente
            </label>
            <select
              id="attendance-patient"
              value={selectedPatientId}
              onChange={(e) => {
                setSelectedPatientId(e.target.value);
                setSelectedSessionId("");
                setSaveSuccessPatientId(null);
              }}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] focus:outline-none focus:border-[#5A7265]"
            >
              {patients.length === 0 ? (
                <option value="">Nenhum paciente cadastrado</option>
              ) : (
                patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="attendance-session"
                className="block text-xs font-medium text-[#59635D]"
              >
                Sessão vinculada
              </label>
              <button
                type="button"
                onClick={() => setIsCreatingAdHoc((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5A7265] hover:text-[#1F3A32] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Criar sessão avulsa na hora</span>
              </button>
            </div>

            {!isCreatingAdHoc ? (
              <select
                id="attendance-session"
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] focus:outline-none focus:border-[#5A7265]"
              >
                <option value="">Sem vínculo com sessão específica</option>
                {patientSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatDateBR(s.date)} às {s.time} · {s.status} ({formatCurrencyBRL(s.value)})
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={adHocValue}
                  onChange={(e) => setAdHocValue(e.target.value)}
                  aria-label="Valor da sessão avulsa em reais"
                  placeholder="Valor (R$)"
                  className="w-32 px-3 py-2 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] tabular-nums focus:outline-none focus:border-[#5A7265]"
                />
                <button
                  type="button"
                  onClick={handleCreateAdHocSession}
                  className="px-3.5 py-2 rounded-lg bg-[#5A7265] text-white text-xs font-medium hover:bg-[#1F3A32] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Confirmar sessão agora
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreatingAdHoc(false)}
                  className="px-3 py-2 rounded-lg border border-[#E2DED5] text-xs font-medium text-[#59635D] hover:bg-[#EFECE4] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Passo 2: Gravação ou Upload de Áudio */}
      <section className="bg-white border border-[#E2DED5] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-medium text-[#26332D]">
              2. Captura ou Envio de Áudio
            </h2>
            <p className="mt-0.5 text-xs text-[#68716B]">
              Grave o atendimento ou um resumo falado após a sessão, ou envie um arquivo de áudio.
            </p>
          </div>
          <span className="text-xs text-[#68716B]">
            Formatos aceitos: .mp3, .wav, .m4a, .webm
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Gravador de Microfone */}
          <div className="p-5 rounded-xl bg-[#F9F7F3] border border-[#E2DED5] flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {recordingState === "recording" ? (
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-[#9E4747]"
                    aria-label="Gravando áudio"
                  />
                ) : (
                  <Mic className="w-4 h-4 text-[#5A7265]" aria-hidden="true" />
                )}
                <span className="text-sm font-medium text-[#26332D]">
                  {recordingState === "recording"
                    ? "Gravando microfone..."
                    : recordingState === "paused"
                    ? "Gravação pausada"
                    : "Gravador do navegador"}
                </span>
              </div>
              <span className="font-mono text-base font-medium text-[#26332D] tabular-nums">
                {formatTimer(elapsedSeconds)}
              </span>
            </div>

            {/* Medidor simples de nível de áudio */}
            <div className="h-2 w-full rounded-full bg-[#E2DED5] overflow-hidden" aria-hidden="true">
              <div
                className="h-full bg-[#5A7265] transition-all duration-100"
                style={{ width: `${recordingState === "recording" ? Math.max(6, audioLevel) : 0}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {recordingState === "idle" ? (
                <button
                  type="button"
                  onClick={handleStartRecording}
                  disabled={isProcessingAI}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#5A7265] text-white text-sm font-medium hover:bg-[#1F3A32] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>Iniciar Gravação</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handlePauseOrResume}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D8D2C8] bg-white text-[#26332D] text-sm font-medium hover:bg-[#EFECE4] transition-colors cursor-pointer"
                  >
                    {recordingState === "paused" ? (
                      <>
                        <Play className="w-4 h-4 text-[#5A7265]" aria-hidden="true" />
                        <span>Retomar</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-4 h-4 text-[#9A6324]" aria-hidden="true" />
                        <span>Pausar</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleFinishRecording}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#26332D] text-white text-sm font-medium hover:bg-[#1E2120] transition-colors cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Finalizar</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Upload de Arquivo */}
          <div className="p-5 rounded-xl bg-[#F9F7F3] border border-[#E2DED5] flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileAudio className="w-5 h-5 text-[#5A7265] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-[#26332D]">
                  Enviar arquivo de áudio gravado
                </p>
                <p className="mt-0.5 text-xs text-[#68716B]">
                  Selecione um ficheiro .mp3, .wav, .m4a ou .webm (máximo 50 MB) para gerar a
                  evolução e transcrição. Áudios longos podem demorar alguns minutos.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.wav,.m4a,.webm,.ogg,audio/*"
                onChange={handleFileUpload}
                disabled={recordingState !== "idle" || isProcessingAI}
                className="sr-only"
                id="audio-file-upload"
              />
              <label
                htmlFor="audio-file-upload"
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D4DDD7] bg-white text-[#1F3A32] text-sm font-medium hover:bg-[#EDF2EE] transition-colors cursor-pointer ${
                  recordingState !== "idle" || isProcessingAI
                    ? "opacity-50 pointer-events-none"
                    : ""
                }`}
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Selecionar arquivo de áudio</span>
              </label>

              {audioFileName && !isProcessingAI && (
                <button
                  type="button"
                  onClick={clearAudioResources}
                  className="inline-flex items-center gap-1.5 text-xs text-[#9E4747] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Descartar áudio</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Preview & Status de Processamento */}
        {audioPreviewUrl && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-medium text-[#59635D] truncate">
                Áudio temporário: {audioFileName ?? "Gravação pronta"}
              </span>
            </div>
            <audio controls src={audioPreviewUrl} className="h-9 max-w-full" />
          </div>
        )}

        {isProcessingAI && (
          <div className="flex items-center gap-3 p-4 rounded-lg bg-[#EDF2EE] border border-[#D4DDD7] text-[#1F3A32]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            <span className="text-sm font-medium">
              A enviar e a analisar o áudio com Gemini 3.5 Flash Lite. Áudios longos podem demorar alguns minutos; mantenha esta página aberta até terminar...
            </span>
          </div>
        )}

        {aiError && (
          <div
            role="alert"
            className="p-4 rounded-lg bg-[#F9ECEC] border border-[#EBCACA] text-[#9E4747] text-sm"
          >
            {aiError}
          </div>
        )}
      </section>

      {/* Passo 3: Revisão, Edição e Salvamento no Prontuário */}
      <form
        onSubmit={handleSaveToPatientChart}
        className="bg-white border border-[#E2DED5] rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E2DED5]">
          <div>
            <h2 className="font-display text-lg font-medium text-[#26332D]">
              3. Revisão Clínica e Prontuário
            </h2>
            <p className="mt-0.5 text-xs text-[#68716B]">
              Revise e edite livremente os textos gerados antes de salvar. O áudio é descartado da
              memória após o salvamento.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <label
              htmlFor="structured-evolution"
              className="block text-xs font-semibold text-[#5A7265] mb-2"
            >
              Evolução Clínica Estruturada
            </label>
            <textarea
              id="structured-evolution"
              rows={13}
              value={structuredEvolution}
              onChange={(e) => setStructuredEvolution(e.target.value)}
              placeholder={`1. Queixas e Temas Centrais\n...\n\n2. Estado Emocional Observado\n...\n\n3. Intervenções Realizadas\n...\n\n4. Encaminhamentos / Tarefas\n...`}
              className="w-full px-3.5 py-3 rounded-lg border border-[#D8D2C8] bg-[#F9F7F3]/60 text-sm text-[#26332D] leading-relaxed focus:outline-none focus:border-[#5A7265] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="clean-transcript"
              className="block text-xs font-semibold text-[#59635D] mb-2"
            >
              Transcrição Limpa
            </label>
            <textarea
              id="clean-transcript"
              rows={13}
              value={cleanTranscript}
              onChange={(e) => setCleanTranscript(e.target.value)}
              placeholder="O diálogo ou relato organizado aparecerá aqui após o processamento do áudio..."
              className="w-full px-3.5 py-3 rounded-lg border border-[#D8D2C8] bg-[#F9F7F3]/60 text-sm text-[#26332D] leading-relaxed focus:outline-none focus:border-[#5A7265] focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="private-notes"
            className="block text-xs font-semibold text-[#59635D] mb-2"
          >
            Anotações Privadas da Psicóloga (opcional)
          </label>
          <textarea
            id="private-notes"
            rows={3}
            value={privateNotes}
            onChange={(e) => setPrivateNotes(e.target.value)}
            placeholder="Hipóteses clínicas, lembretes para a próxima sessão ou observações pessoais..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#D8D2C8] bg-white text-sm text-[#26332D] leading-relaxed focus:outline-none focus:border-[#5A7265]"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[#E2DED5]">
          <p className="text-xs text-[#68716B]">
            Ao salvar, o arquivo de áudio temporário será removido da memória do navegador.
          </p>
          <button
            type="submit"
            disabled={isSaving || isProcessingAI || !selectedPatientId}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#5A7265] text-white text-sm font-medium hover:bg-[#1F3A32] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>{isSaving ? "Salvando..." : "Salvar no Prontuário do Paciente"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
