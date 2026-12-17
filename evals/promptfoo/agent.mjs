#!/usr/bin/env node
// evals/promptfoo/agent.mjs — PromptFoo-exec-Provider: echter Agenten-Loop
// (Mistral, OpenAI-kompatible API) über den tls-statistik MCP-Server (stdio).
//
// Warum eigener Loop: Der promptfoo-OpenAI-Chat-Provider (0.128) führt je
// Test genau EINE Tool-Runde aus und gibt das rohe Tool-Ergebnis als Antwort
// zurück; der native mistral:-Provider unterstützt config.mcp nicht und
// mistral-large-latest liefert content als Thinking-Blöcke. Dieses Skript
// schließt die Lücke: Frage via stdin (promptfoo-exec-Konvention), Loop mit
// Tool-Calls (max. TLS_PF_MAX_TURNS, Default 12), finale Assistenten-Antwort
// auf stdout. Tool-Trace je Runde auf stderr (Abfrageeffizienz).
//
// Env: OPENAI_API_KEY (Mistral-Key), TLS_PF_MODEL (Default
// mistral-small-latest), TLS_PF_API_BASE (Default https://api.mistral.ai/v1),
// TLS_PF_MAX_TURNS (Default 12).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";

const API_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.TLS_PF_MODEL || "mistral-small-latest";
const API_BASE = process.env.TLS_PF_API_BASE || "https://api.mistral.ai/v1";
const MAX_TURNS = Number(process.env.TLS_PF_MAX_TURNS || 12);

// Der exec-Provider startet das Skript mit cwd = Config-Verzeichnis und
// übergibt den gerenderten Prompt als erstes Argument (daher: Pfade absolut,
// Prompt aus argv mit stdin-Fallback).
const SERVER_PATH = fileURLToPath(new URL("../../dist/server.js", import.meta.url));

function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (data += c));
    process.stdin.on("end", () => resolve(data.trim()));
    // Sofort weiter, wenn stdin leer/geschlossen ist (Windows-Pipe-Edge).
    if (process.stdin.isTTY) resolve("");
  });
}

async function mistralChat(messages, tools) {
  const resp = await fetch(`${API_BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ model: MODEL, messages, tools, temperature: 0 }),
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(`Mistral-API ${resp.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data.choices[0].message;
}

/**
 * Content der API-Nachricht als reinen Text: mistral-small liefert einen
 * String, Reasoning-Modelle (mistral-large-latest) eine Blockliste mit
 * thinking- und text-Blöcken — thinking wird verworfen, text-Blöcke
 * zusammengefügt (keine Thinking-Blöcke in die Bewertung mischen).
 */
function contentToText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((b) => b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("\n")
      .trim();
  }
  return content == null ? "" : JSON.stringify(content);
}

async function main() {
  if (!API_KEY) {
    console.error("OPENAI_API_KEY (Mistral-Key) fehlt.");
    process.exit(1);
  }
  // Prompt: erstes Argument (exec-Konvention), sonst stdin.
  const argvPrompt = process.argv[2] && !process.argv[2].trim().startsWith("{") ? process.argv[2].trim() : "";
  const frage = argvPrompt || (await readStdin());
  if (!frage) {
    console.error("Leere Eingabe (Prompt via argv[2] oder stdin erwartet).");
    process.exit(1);
  }

  const client = new Client({ name: "promptfoo-agent", version: "0.1.0" });
  const transport = new StdioClientTransport({ command: process.execPath, args: [SERVER_PATH] });
  console.error(`[trace] Modell: ${MODEL} (API: ${API_BASE})`);
  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    const apiTools = tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.inputSchema ?? { type: "object" } },
    }));

    const messages = [
      {
        role: "system",
        content:
          "Du bist ein Statistik-Assistent für die Datenbank des Thüringer Landesamts für Statistik (statistik.thueringen.de). " +
          "Antworte auf Deutsch, fachlich präzise, ausschließlich mit Werten aus den MCP-Werkzeugen. " +
          "Zitiere in jeder Antwort die verwendete(n) Tabellen-ID(s) (Feld tabelle_id) und den gelieferten Zeitraum, " +
          "damit die Herkunft nachvollziehbar ist.",
      },
      { role: "user", content: frage },
    ];
    for (let turn = 1; turn <= MAX_TURNS; turn++) {
      const msg = await mistralChat(messages, apiTools);
      const text = contentToText(msg.content);
      messages.push({
        role: "assistant",
        content: text,
        ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}),
      });

      if (!msg.tool_calls || msg.tool_calls.length === 0) {
        // Finale Antwort (Content ist bei mistral-small-latest ein String).
        console.log(text || "(leere Antwort)");
        console.error(`[trace] ${turn} Runde(n), fertig.`);
        return;
      }

      for (const tc of msg.tool_calls) {
        let resultText;
        let argsRaw = tc.function?.arguments || "{}";
        try {
          const args = typeof argsRaw === "string" ? JSON.parse(argsRaw) : argsRaw;
          console.error(`[trace] Runde ${turn}: ${tc.function.name}(${JSON.stringify(args).slice(0, 200)})`);
          const result = await client.callTool({ name: tc.function.name, arguments: args });
          const parts = result.content ?? [];
          resultText = parts.map((p) => (p.type === "text" ? p.text : "")).join("\n");
          if (!resultText) resultText = JSON.stringify(result);
        } catch (e) {
          resultText = `Tool-Fehler (${tc.function?.name}): ${e.message}`;
        }
        messages.push({ role: "tool", tool_call_id: tc.id, name: tc.function?.name, content: String(resultText) });
      }
    }
    // Keine finale Antwort innerhalb der Runden — ehrlich abbrechen.
    console.log(`Der Agent hat die maximale Anzahl an Runden (${MAX_TURNS}) erreicht, ohne eine finale Antwort zu geben.`);
    console.error(`[trace] Abbruch nach ${MAX_TURNS} Runden.`);
  } finally {
    await client.close();
  }
}

main().catch((e) => {
  console.error("Agent-Loop fehlgeschlagen:", e.message);
  process.exit(1);
});
