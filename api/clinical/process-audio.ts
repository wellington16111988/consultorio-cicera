import { GoogleGenAI, Type } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

type RequestLike = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};
type ResponseLike = {
  status(code: number): ResponseLike;
  json(payload: unknown): void;
  setHeader(name: string, value: string): void;
};

const MAX_AUDIO_BYTES = 30 * 1024 * 1024;
const MIME_TYPES = new Set([
  "audio/webm", "audio/mpeg", "audio/mp3", "audio/wav", "audio/mp4", "audio/ogg",
]);

export default async function handler(req: RequestLike, res: ResponseLike) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const authHeader = req.headers.authorization;
  const token = typeof authHeader === "string" && authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return res.status(401).json({ error: "Sessão não autenticada. Faça login novamente." });

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!supabaseUrl || !supabaseKey || !geminiKey) {
    return res.status(500).json({ error: "A configuração do serviço está incompleta no servidor." });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData.user) {
    return res.status(401).json({ error: "Sessão expirada ou inválida." });
  }

  const body = req.body as { storagePath?: unknown; mimeType?: unknown } | undefined;
  const storagePath = typeof body?.storagePath === "string" ? body.storagePath : "";
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType.toLowerCase() : "";
  const userId = userData.user.id;

  if (!storagePath || !storagePath.startsWith(`${userId}/`) ||
      storagePath.includes("..") || storagePath.startsWith("/") ||
      !MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ error: "Ficheiro ou formato de áudio inválido." });
  }

  let downloaded = false;
  try {
    const { data: audioBlob, error: downloadError } = await supabase.storage
      .from("clinical-audio")
      .download(storagePath);
    if (downloadError || !audioBlob) {
      return res.status(404).json({ error: "Não foi possível localizar o áudio enviado." });
    }
    downloaded = true;
    if (audioBlob.size === 0 || audioBlob.size > MAX_AUDIO_BYTES) {
      return res.status(413).json({ error: "O áudio está vazio ou excede o limite de 30 MB." });
    }

    const audioBase64 = Buffer.from(await audioBlob.arrayBuffer()).toString("base64");
    const ai = new GoogleGenAI({ apiKey: geminiKey });
    const systemInstruction = `És uma assistente técnica especializada em documentação clínica psicológica. Analisa apenas o conteúdo fornecido e escreve em português claro e profissional. Não inventes sintomas, diagnósticos, acontecimentos ou dados de identificação.

Gera dois campos:
1. evolucaoClinica: evolução estruturada com quatro secções: 1. Queixas e Temas Centrais; 2. Estado Emocional Observado; 3. Intervenções Realizadas; 4. Encaminhamentos / Tarefas. Se não houver informação explícita, indica-o objetivamente.
2. transcricaoLimpa: transcrição organizada, corrigindo hesitações sem alterar o sentido clínico e identificando interlocutores apenas quando distinguíveis.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: {
        parts: [
          { inlineData: { mimeType, data: audioBase64 } },
          { text: "Processa o áudio e devolve a evolução clínica estruturada e a transcrição limpa." },
        ],
      },
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            evolucaoClinica: { type: Type.STRING },
            transcricaoLimpa: { type: Type.STRING },
          },
          required: ["evolucaoClinica", "transcricaoLimpa"],
        },
      },
    });

    const result = JSON.parse((response.text || "").trim()) as {
      evolucaoClinica?: unknown;
      transcricaoLimpa?: unknown;
    };
    if (typeof result.evolucaoClinica !== "string" ||
        typeof result.transcricaoLimpa !== "string" ||
        result.evolucaoClinica.length > 100_000 ||
        result.transcricaoLimpa.length > 500_000) {
      return res.status(502).json({ error: "A resposta da IA não passou na validação." });
    }

    return res.status(200).json(result);
  } catch {
    // Do not log audio, transcript, patient data, tokens, or provider payloads.
    return res.status(502).json({ error: "Não foi possível processar o áudio. Tente novamente." });
  } finally {
    if (downloaded) {
      await supabase.storage.from("clinical-audio").remove([storagePath]).catch(() => undefined);
    }
  }
}
