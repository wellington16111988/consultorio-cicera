import { createClient } from "@supabase/supabase-js";
import { maintainClinicalAudio } from "./_audio-maintenance.js";

const MIME_TYPES = new Set(["audio/webm","audio/mpeg","audio/mp3","audio/wav","audio/mp4","audio/ogg"]);
const MAX_BYTES = 50 * 1024 * 1024;

function getClient(token) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase server configuration missing");
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).json({error:"Método não permitido."}); }
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return res.status(401).json({error:"Sessão não autenticada."});
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const fileSize = Number(body.fileSizeBytes);
  const mimeType = typeof body.mimeType === "string" ? body.mimeType.split(";")[0].trim().toLowerCase() : "";
  if (!Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > MAX_BYTES || !MIME_TYPES.has(mimeType)) {
    return res.status(400).json({error:"Tamanho ou formato de áudio inválido."});
  }
  try {
    const supabase = getClient(token);
    const { data: auth, error: authError } = await supabase.auth.getUser(token);
    if (authError || !auth.user) return res.status(401).json({error:"Sessão expirada. Entre novamente."});
    await maintainClinicalAudio(supabase);
    const { data: reservation, error: reserveError } = await supabase.rpc("reserve_clinical_audio_job", {
      p_file_size_bytes: fileSize, p_mime_type: mimeType,
    });
    if (reserveError) {
      const limited = /rate limit|daily limit/i.test(reserveError.message);
      return res.status(limited ? 429 : 400).json({error: limited ? "Limite de utilização de áudio atingido. Tente novamente mais tarde." : "Não foi possível reservar o envio de áudio."});
    }
    const job = reservation?.[0];
    if (!job?.job_id || !job?.storage_path) return res.status(500).json({error:"A reserva não devolveu os dados esperados."});
    const { data: signed, error: signedError } = await supabase.storage.from("clinical-audio").createSignedUploadUrl(job.storage_path);
    if (signedError || !signed?.token) {
      await supabase.rpc("finish_clinical_audio_job", {p_job_id:job.job_id,p_succeeded:false,p_storage_deleted:true,p_gemini_deleted:true});
      return res.status(500).json({error:"Não foi possível criar a autorização de upload."});
    }
    return res.status(200).json({jobId:job.job_id,storagePath:job.storage_path,token:signed.token});
  } catch (error) {
    console.error("Audio upload authorization failed", {message:error instanceof Error ? error.message : "unknown"});
    return res.status(500).json({error:"Não foi possível autorizar o envio do áudio."});
  }
}
