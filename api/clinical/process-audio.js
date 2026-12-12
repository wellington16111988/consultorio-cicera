import { GoogleGenAI, createPartFromUri } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { maintainClinicalAudio } from "./_audio-maintenance.js";
import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const GEMINI_FILE_READY_TIMEOUT_MS = 90_000;
const GEMINI_MODEL = "gemini-3.5-flash-lite";
const MIME_TYPES = new Set(["audio/webm", "audio/mpeg", "audio/mp3", "audio/wav", "audio/mp4", "audio/ogg"]);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function retryCleanup(operation, attempts = 3) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await operation();
      return true;
    } catch (error) {
      if (attempt < attempts - 1) await wait(500 * (attempt + 1));
      else console.error("Falha ao confirmar a limpeza de um ficheiro temporário.", {
        message: error instanceof Error ? error.message : "Erro desconhecido",
      });
    }
  }
  return false;
}

function getProviderError(error) {
  const raw = error instanceof Error ? error.message : String(error || "Erro desconhecido");
  try {
    const parsed = JSON.parse(raw);
    const detail = parsed?.error || parsed;
    return {
      message: String(detail?.message || raw).slice(0, 700),
      code: detail?.status || detail?.code || error?.status || error?.code || null,
      httpStatus: Number(detail?.code || error?.status) || null,
    };
  } catch {
    return {
      message: raw.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[chave ocultada]").slice(0, 700),
      code: error?.status || error?.code || null,
      httpStatus: Number(error?.status) || null,
    };
  }
}

async function waitForGeminiFile(ai, file) {
  const startedAt = Date.now();
  let current = file;
  while (current.state === "PROCESSING" && Date.now() - startedAt < GEMINI_FILE_READY_TIMEOUT_MS) {
    await wait(1500);
    current = await ai.files.get({ name: file.name });
  }
  if (current.state === "FAILED") throw new Error("O Gemini não conseguiu preparar o ficheiro de áudio.");
  if (current.state !== "ACTIVE") throw new Error("O ficheiro de áudio demorou demasiado tempo a ficar disponível no Gemini.");
  return current;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const authHeader = req.headers.authorization;
  const token = typeof authHeader === "string" && authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim() : "";
  if (!token) return res.status(401).json({ error: "Sessão não autenticada. Faça login novamente." });

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: "A configuração do Supabase no servidor está incompleta. Verifique SUPABASE_URL e SUPABASE_ANON_KEY na Vercel." });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData.user) return res.status(401).json({ error: "Sessão expirada ou inválida. Entre novamente." });

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const storagePath = typeof body.storagePath === "string" ? body.storagePath : "";
  const jobId = typeof body.jobId === "string" ? body.jobId : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType.split(";")[0].trim().toLowerCase() : "";
  const userId = userData.user.id;
  if (!jobId || !storagePath || !storagePath.startsWith(`${userId}/`) || storagePath.includes("..") ||
      storagePath.startsWith("/") || !MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ error: "Ficheiro ou formato de áudio inválido." });
  }

  let ai = null;
  let geminiFile = null;
  let tempFilePath = null;
  let result = null;
  let statusCode = 502;
  let cleanupConfirmed = true;
  let storageDeleted = false;
  let geminiDeleted = !geminiFile;
  let claimedJob = null;
  let succeeded = false;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  res.write(": processamento iniciado\n\n");
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(": processamento em curso\n\n");
  }, 15_000);

  try {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) throw new Error("CONFIG_GEMINI_MISSING");
    ai = new GoogleGenAI({ apiKey: geminiKey });
    await maintainClinicalAudio(supabase, ai);
    const { data: claimed, error: claimError } = await supabase.rpc("claim_clinical_audio_job", {
      p_job_id: jobId, p_storage_path: storagePath,
    });
    if (claimError || !claimed?.[0]) throw new Error("A reserva do áudio é inválida, expirou ou já foi utilizada.");
    claimedJob = claimed[0];
    if (claimedJob.file_size_bytes > MAX_AUDIO_BYTES || claimedJob.mime_type !== mimeType) throw new Error("Os metadados do áudio não correspondem à reserva.");

    const { data: signedData, error: signedUrlError } = await supabase.storage
      .from("clinical-audio").createSignedUrl(storagePath, 300);
    if (signedUrlError || !signedData?.signedUrl) throw new Error("Não foi possível preparar o áudio privado para processamento.");

    const downloadResponse = await fetch(signedData.signedUrl);
    if (!downloadResponse.ok || !downloadResponse.body) throw new Error("Não foi possível descarregar o áudio privado para processamento.");
    const declaredLength = Number(downloadResponse.headers.get("content-length") || 0);
    if (declaredLength > MAX_AUDIO_BYTES || (declaredLength && declaredLength !== Number(claimedJob.file_size_bytes))) throw new Error("AUDIO_TOO_LARGE");

    const extensions = { "audio/webm": "webm", "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/mp4": "m4a", "audio/ogg": "ogg" };
    tempFilePath = join(tmpdir(), `clinical-audio-${randomUUID()}.${extensions[mimeType]}`);
    let downloadedBytes = 0;
    const sizeGuard = new Transform({
      transform(chunk, encoding, callback) {
        downloadedBytes += chunk.length;
        if (downloadedBytes > MAX_AUDIO_BYTES) return callback(new Error("AUDIO_TOO_LARGE"));
        callback(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(downloadResponse.body), sizeGuard, createWriteStream(tempFilePath, { flags: "wx" }));
    if (downloadedBytes === 0) throw new Error("O ficheiro de áudio está vazio.");
    if (downloadedBytes !== Number(claimedJob.file_size_bytes)) throw new Error("O tamanho do áudio não corresponde à reserva.");

    // Files API is the recommended path for audio files above 20 MB.
    geminiFile = await ai.files.upload({ file: tempFilePath, config: { mimeType } });
    if (!geminiFile?.name || !geminiFile?.uri) throw new Error("O Gemini não devolveu uma referência válida para o ficheiro.");
    const { data: geminiReferenceSaved, error: geminiReferenceError } = await supabase.rpc("set_clinical_audio_gemini_file", {p_job_id:jobId,p_file_name:geminiFile.name});
    if (geminiReferenceError || geminiReferenceSaved !== true) throw new Error("Não foi possível registar a referência temporária do ficheiro Gemini.");
    geminiFile = await waitForGeminiFile(ai, geminiFile);

    const systemInstruction = `És uma assistente técnica de apoio à documentação clínica psicológica.
Analisa exclusivamente o conteúdo audível fornecido. Não inventes sintomas, diagnósticos, acontecimentos, intervenções, emoções, citações, nomes, datas ou dados de identificação.
Não deduzas sinais não verbais, expressões faciais ou estado mental que não possam ser estabelecidos apenas pelo áudio.
Quando uma palavra ou passagem não for compreensível, assinala [inaudível] na transcrição em vez de adivinhar.
Distingue paciente e psicóloga apenas quando a voz ou o contexto permitirem essa identificação. Caso contrário, usa "Interlocutor não identificado".
Não transformes hipóteses em factos nem atribuas ao paciente informação dita pela psicóloga.

Gera dois campos:
1. evolucaoClinica: texto estruturado com quatro secções: 1. Queixas e Temas Centrais; 2. Estado Emocional Observável no Discurso; 3. Intervenções Realizadas; 4. Encaminhamentos / Tarefas. Inclui apenas informação sustentada pelo áudio. Se uma secção não tiver informação explícita, escreve "Não identificado no áudio".
2. transcricaoLimpa: transcrição fiel e organizada de todo o áudio, preservando o sentido, os detalhes clinicamente relevantes e a sequência da conversa. Corrige apenas hesitações sem significado e repetições acidentais; não resumas nem omitas conteúdo.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{
        role: "user",
        parts: [
          createPartFromUri(geminiFile.uri, geminiFile.mimeType || mimeType),
          { text: "Analisa integralmente o áudio. Devolve a evolução clínica estruturada e a transcrição completa, sem acrescentar informação que não esteja audível." },
        ],
      }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseJsonSchema: {
          type: "object",
          properties: {
            evolucaoClinica: { type: "string" },
            transcricaoLimpa: { type: "string" },
          },
          required: ["evolucaoClinica", "transcricaoLimpa"],
          additionalProperties: false,
        },
        maxOutputTokens: 32768,
      },
    });

    let parsed;
    try { parsed = JSON.parse((response.text || "").trim()); }
    catch { throw new Error("A IA terminou o processamento, mas devolveu uma resposta que não pôde ser validada. Tente novamente."); }

    if (typeof parsed.evolucaoClinica !== "string" || typeof parsed.transcricaoLimpa !== "string" ||
        !parsed.evolucaoClinica.trim() || !parsed.transcricaoLimpa.trim() ||
        parsed.evolucaoClinica.length > 100_000 || parsed.transcricaoLimpa.length > 500_000) {
      throw new Error("A resposta da IA não passou na validação. Tente novamente com o áudio dividido em partes menores.");
    }
    result = { evolucaoClinica: parsed.evolucaoClinica, transcricaoLimpa: parsed.transcricaoLimpa };
    statusCode = 200;
    succeeded = true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "");
    const provider = getProviderError(error);
    if (message === "CONFIG_GEMINI_MISSING") {
      result = { error: "A chave da IA não está configurada no servidor. Adicione GEMINI_API_KEY na Vercel e faça um novo deploy." };
      statusCode = 503;
    } else if (message === "AUDIO_TOO_LARGE") {
      result = { error: "O áudio excede o limite de 50 MB. Comprima o ficheiro e tente novamente." };
      statusCode = 413;
    } else if (/^(Não foi possível|O ficheiro|A IA terminou|A resposta)/.test(message)) {
      result = { error: message };
      statusCode = 422;
    } else {
      const providerCode = provider.code ? ` (${provider.code})` : "";
      const providerMessage = provider.message || "Erro não identificado no serviço Gemini.";
      console.error("Falha no processamento clínico de áudio.", {
        providerCode: provider.code || null,
        httpStatus: provider.httpStatus || null,
        message: providerMessage,
        model: GEMINI_MODEL,
      });
      result = {
        error: `Falha no serviço Gemini${providerCode}: ${providerMessage}`,
      };
      statusCode = provider.httpStatus === 429 ? 429 : 502;
    }
  } finally {
    clearInterval(heartbeat);
    if (geminiFile?.name && ai) {
      geminiDeleted = await retryCleanup(() => ai.files.delete({ name: geminiFile.name }));
      cleanupConfirmed = geminiDeleted && cleanupConfirmed;
    }
    if (tempFilePath) {
      cleanupConfirmed = (await retryCleanup(() => rm(tempFilePath, { force: true }))) && cleanupConfirmed;
    }
    // This also runs when GEMINI_API_KEY is missing or Gemini processing fails.
    if (claimedJob) {
      storageDeleted = await retryCleanup(async () => {
        const { error } = await supabase.storage.from("clinical-audio").remove([storagePath]);
        if (error) throw error;
      });
      cleanupConfirmed = storageDeleted && cleanupConfirmed;
      await supabase.rpc("finish_clinical_audio_job", {
        p_job_id:jobId,p_succeeded:succeeded && cleanupConfirmed,
        p_storage_deleted:storageDeleted,p_gemini_deleted:geminiDeleted,
      });
    }
  }

  if (!cleanupConfirmed) {
    statusCode = 500;
    result = { error: "O processamento terminou, mas não foi possível confirmar a eliminação de todos os ficheiros temporários. Verifique o armazenamento antes de voltar a enviar o áudio." };
  }
  res.statusCode = statusCode;
  res.write(`data: ${JSON.stringify(result || { error: "Não foi possível processar o áudio." })}\n\n`);
  return res.end();
}
