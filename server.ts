import "dotenv/config";
import express, { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_AUDIO_BYTES = 30 * 1024 * 1024;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_AUDIO_REQUESTS_PER_WINDOW = 5;
const MAX_AUDIO_RATE_LIMIT_ENTRIES = 5000;
// In-memory limit for a single server instance; use a shared store for multiple replicas.
const audioRequestWindows = new Map<string, { startedAt: number; count: number }>();
const isProduction = process.env.NODE_ENV === "production";

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  "https://suzbxmdnxefyvcmddbrw.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "sb_publishable_ldNUYEAwbrrcntrpGUYJTw_aEIBLN7L";

const supabaseAuthVerifier = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_AUDIO_MIME_MAP: Record<string, string> = {
  "audio/webm": "audio/webm",
  "audio/mpeg": "audio/mp3",
  "audio/mp3": "audio/mp3",
  "audio/wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/mp4": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/aac": "audio/aac",
  "audio/ogg": "audio/ogg",
};

function normalizeAudioMimeType(rawMime: string): string | null {
  const baseMime = rawMime.split(";")[0].trim().toLowerCase();
  return ALLOWED_AUDIO_MIME_MAP[baseMime] ?? null;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "41mb", strict: true }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post("/api/clinical/process-audio", async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization;
      const token =
        typeof authHeader === "string" && authHeader.startsWith("Bearer ")
          ? authHeader.slice(7).trim()
          : "";

      if (!token) {
        res.status(401).json({
          error: "Sessão não autenticada. Faça login novamente para processar o áudio.",
        });
        return;
      }

      const { data: userData, error: authError } =
        await supabaseAuthVerifier.auth.getUser(token);

      if (authError || !userData?.user) {
        res.status(401).json({
          error: "Sessão expirada ou inválida. Faça login novamente.",
        });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error:
            "Chave da API do Gemini não configurada no servidor. Verifique as configurações de segredos do ambiente.",
        });
        return;
      }

      const { audioBase64, mimeType } = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof audioBase64 !== "string" || audioBase64.trim().length < 16) {
        res.status(400).json({
          error: "Áudio inválido ou vazio. Grave ou envie um arquivo de áudio válido.",
        });
        return;
      }

      if (typeof mimeType !== "string") {
        res.status(400).json({
          error: "Tipo de arquivo de áudio não informado.",
        });
        return;
      }

      const normalizedMime = normalizeAudioMimeType(mimeType);
      if (!normalizedMime) {
        res.status(400).json({
          error:
            "Formato de áudio não suportado. Utilize .mp3, .wav, .m4a, .ogg ou .webm.",
        });
        return;
      }

      const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, "");
      if (
        cleanBase64.length === 0 ||
        cleanBase64.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(cleanBase64)
      ) {
        res.status(400).json({ error: "O conteúdo do áudio não está num formato Base64 válido." });
        return;
      }

      const audioBytes = Math.floor((cleanBase64.length * 3) / 4) -
        (cleanBase64.endsWith("==") ? 2 : cleanBase64.endsWith("=") ? 1 : 0);
      if (audioBytes > MAX_AUDIO_BYTES) {
        res.status(413).json({ error: "O áudio excede o limite permitido de 30 MB." });
        return;
      }

      const userId = userData.user.id;
      const now = Date.now();
      // Bound memory use if many distinct authenticated accounts hit this endpoint.
      if (audioRequestWindows.size >= MAX_AUDIO_RATE_LIMIT_ENTRIES && !audioRequestWindows.has(userId)) {
        for (const [storedUserId, storedUsage] of audioRequestWindows) {
          if (now - storedUsage.startedAt >= RATE_LIMIT_WINDOW_MS) {
            audioRequestWindows.delete(storedUserId);
          }
        }
        while (audioRequestWindows.size >= MAX_AUDIO_RATE_LIMIT_ENTRIES) {
          const oldestUserId = audioRequestWindows.keys().next().value;
          if (!oldestUserId) break;
          audioRequestWindows.delete(oldestUserId);
        }
      }

      let usage = audioRequestWindows.get(userId);
      if (!usage || now - usage.startedAt >= RATE_LIMIT_WINDOW_MS) {
        usage = { startedAt: now, count: 0 };
        audioRequestWindows.set(userId, usage);
      }
      if (usage.count >= MAX_AUDIO_REQUESTS_PER_WINDOW) {
        res.setHeader("Retry-After", String(Math.ceil((RATE_LIMIT_WINDOW_MS - (now - usage.startedAt)) / 1000)));
        res.status(429).json({ error: "Limite de 5 processamentos de áudio por 15 minutos atingido." });
        return;
      }
      usage.count += 1;

      const systemInstruction = `Você é uma assistente técnica especializada em documentação clínica psicológica no Brasil (padrão CFP).
Sua tarefa é analisar o áudio de uma sessão de psicoterapia (ou resumo ditado pela psicóloga após a sessão) e gerar dois documentos em português do Brasil:

1. "evolucaoClinica": Evolução clínica estruturada exatamente nestas 4 seções numeradas:
1. Queixas e Temas Centrais
2. Estado Emocional Observado
3. Intervenções Realizadas
4. Encaminhamentos / Tarefas

Regras estritas para a Evolução Clínica:
- Utilize linguagem técnica da psicologia clínica, formal, clara e impessoal (ex.: "O(a) paciente relata...", "Observou-se...", "Realizou-se escuta ativa e psicoeducação sobre...").
- Seja estritamente fiel ao conteúdo presente no áudio. Não invente, extrapole ou presuma sintomas, diagnósticos ou eventos não mencionados.
- Caso alguma das 4 seções não tenha informações explícitas no áudio, registre de forma objetiva (ex.: "Não houve menção explícita a tarefas ou novos encaminhamentos nesta sessão.").

2. "transcricaoLimpa": Transcrição organizada e limpa do diálogo ou relato presente no áudio, corrigindo hesitações excessivas sem alterar o sentido clínico, identificando os interlocutores quando distinguíveis (ex.: "Psicóloga:" e "Paciente:", ou "Relato Clínico:" se for um resumo em voz única).`;

      const promptText =
        "Processe este áudio clínico e gere a evolução clínica estruturada e a transcrição limpa. Não infira dados de identificação.";

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: cleanBase64,
              },
            },
            {
              text: promptText,
            },
          ],
        },
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              evolucaoClinica: {
                type: Type.STRING,
                description:
                  "Texto estruturado com as 4 seções numeradas: 1. Queixas e Temas Centrais, 2. Estado Emocional Observado, 3. Intervenções Realizadas, 4. Encaminhamentos / Tarefas.",
              },
              transcricaoLimpa: {
                type: Type.STRING,
                description: "Diálogo ou relato organizado em texto limpo.",
              },
            },
            required: ["evolucaoClinica", "transcricaoLimpa"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({
          error:
            "O modelo não retornou conteúdo para este áudio. Tente gravar novamente com áudio mais nítido.",
        });
        return;
      }

      let parsed: { evolucaoClinica?: unknown; transcricaoLimpa?: unknown };
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: "Não foi possível estruturar a resposta da IA. Tente processar o áudio novamente." });
        return;
      }

      if (
        typeof parsed.evolucaoClinica !== "string" ||
        typeof parsed.transcricaoLimpa !== "string" ||
        parsed.evolucaoClinica.length > 100_000 ||
        parsed.transcricaoLimpa.length > 500_000
      ) {
        res.status(502).json({ error: "A resposta da IA não passou na validação de formato." });
        return;
      }

      res.setHeader("Cache-Control", "no-store");
      res.json({
        evolucaoClinica: parsed.evolucaoClinica,
        transcricaoLimpa: parsed.transcricaoLimpa,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Erro desconhecido ao processar áudio.";
      // Never log patient data, audio, transcript content, or provider request payloads.
      console.error("Falha no processamento clínico com Gemini.");

      if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")) {
        res.status(403).json({
          error:
            "Chave da API do Gemini inválida ou sem permissão. Verifique o painel Settings > Secrets.",
        });
        return;
      }

      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error:
            "Limite de requisições da API atingido no momento. Aguarde alguns instantes e tente novamente.",
        });
        return;
      }

      res.status(500).json({
        error: "Falha ao processar o áudio com a IA. Tente novamente em instantes.",
      });
    }
  });

  // Normalize malformed/oversized JSON errors without returning parser internals.
  app.use((error: unknown, _req: Request, res: Response, _next: (err?: unknown) => void) => {
    const parserError = error as { type?: string; status?: number };
    if (parserError?.type === "entity.too.large" || parserError?.status === 413) {
      res.status(413).json({ error: "O pedido excede o tamanho máximo permitido." });
      return;
    }
    if (parserError?.type === "entity.parse.failed") {
      res.status(400).json({ error: "O corpo do pedido não contém JSON válido." });
      return;
    }
    res.status(400).json({ error: "Não foi possível processar o pedido." });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Consultório Cícera Alves da Silva rodando na porta ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Falha ao iniciar servidor:", err);
  process.exit(1);
});
