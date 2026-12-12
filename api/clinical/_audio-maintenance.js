import { GoogleGenAI } from "@google/genai";

/**
 * Opportunistic, user-scoped cleanup. It never uses service_role and can only
 * see jobs belonging to the authenticated user that invoked the API.
 */
export async function maintainClinicalAudio(supabase, providedAi = null) {
  const { data: jobs, error } = await supabase.rpc("list_stale_clinical_audio_jobs");
  if (error || !Array.isArray(jobs) || jobs.length === 0) return;

  let ai = providedAi;
  if (!ai && process.env.GEMINI_API_KEY) ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  for (const job of jobs) {
    let storageDeleted = Boolean(job.storage_deleted_at);
    let geminiDeleted = Boolean(job.gemini_deleted_at) || !job.gemini_file_name;

    if (!storageDeleted) {
      const { error: removeError } = await supabase.storage.from("clinical-audio").remove([job.storage_path]);
      storageDeleted = !removeError;
    }
    if (!geminiDeleted && ai) {
      try {
        await ai.files.delete({ name: job.gemini_file_name });
        geminiDeleted = true;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (/not found|404/i.test(message)) geminiDeleted = true;
      }
    }
    await supabase.rpc("mark_clinical_audio_cleanup", {
      p_job_id: job.job_id,
      p_storage_deleted: storageDeleted,
      p_gemini_deleted: geminiDeleted,
    });
  }
}
