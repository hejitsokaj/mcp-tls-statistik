#!/usr/bin/env node
// MCP-Server „tls-statistik" — stdio-Transport, beide Werkzeuge.
// Vollständig deterministisch: kein LLM-Aufruf, kein Embedding, kein Datenbankserver.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { config } from "./config.js";
import { loadRegister } from "./register.js";
import { TableCache } from "./cache.js";
import { tabellenSuchen, tabelleAbrufen } from "./tools.js";

const entries = loadRegister();
const cache = new TableCache();

const server = new McpServer({ name: "tls-statistik", version: "0.1.0" });

server.registerTool(
  "tabellen_suchen",
  {
    description:
      "Durchsucht das Tabellenregister des Thüringer Landesamts für Statistik (TLS) nach Thema. Es können MEHRERE Suchbegriffe leerzeichengetrennt übergeben werden — die Begriffe sind ODER-verknüpft (der Suchraum wird erweitert; wähle daraus die zur Frage passendsten Treffer). Treffer sind nach Anzahl übereinstimmender Begriffe sortiert und auf 100 begrenzt. Gesucht werden Titel, Thema und Tags, Groß-/Kleinschreibung ist egal, Wortbestandteile reichen. Optional filtert eine Region (Regionsschlüssel oder Regionsname). Liefert Treffer mit tabelle_id, Titel, verfügbaren Regionen und URL-Muster.",
    inputSchema: {
      thema: z
        .string()
        .describe(
          "Suchbegriffe, leerzeichengetrennt bei mehreren (UND-verknüpft), z. B. „Schule Absolventen Gotha“",
        ),
      region: z.string().optional().describe("Optional: Regionsschlüssel (z. B. „67“ = Landkreis Gotha, „90“ = Thüringen) oder Regionsname aus dem Register"),
    },
  },
  async ({ thema, region }) => {
    const result = tabellenSuchen(entries, thema, region);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.registerTool(
  "tabelle_abrufen",
  {
    description:
      "Ruft eine Datentabelle des TLS live von statistik.thueringen.de ab. Jede Antwort nennt verbindlich typ (zeitreihe, querschnitt, blocktabelle, matrix, unbekannt) und status (ok, nicht_unterstuetzt, fehler). Konfektionierte Typen liefern zeilen mit dimensionen (zeitraum, region, block); matrix/unbekannt werden ehrlich mit status nicht_unterstuetzt und einem bereinigten Markdown-Extrakt geliefert — nie geraten, nie still verflacht. Für Gebietstabellen ist eine Region anzugeben; optional filtern startjahr/endjahr die zeitraum-Dimension. Jede Antwort enthält quelle, abrufdatum und hinweise, damit die Herkunft zitierbar ist.",
    inputSchema: {
      tabelle_id: z.string().describe("Tabellen-ID aus dem Register, z. B. „kr001302“"),
      region: z.string().optional().describe("Regionsschlüssel oder Regionsname — Pflicht für Gebietstabellen, unzulässig für landesweite Tabellen"),
      startjahr: z.number().int().optional().describe("Optional: ältestes Jahr des Zeitraums (Schuljahr zählt nach Startjahr; filtert nur die zeitraum-Dimension)"),
      endjahr: z.number().int().optional().describe("Optional: jüngstes Jahr des Zeitraums"),
      raw: z.boolean().optional().describe("Optional (Standard false): zusätzlich vollständigen Seitenextrakt (roh) liefern — teuer, nur für Debugging"),
    },
  },
  async ({ tabelle_id, region, startjahr, endjahr, raw }) => {
    const result = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id,
      region,
      startjahr,
      endjahr,
      raw,
      userContext: config.userContext,
    });
    if (!result.ok) {
      // Sprechende MCP-Fehler (@guarantee SpeakingErrors).
      return { content: [{ type: "text", text: result.fehler }], isError: true };
    }
    return { content: [{ type: "text", text: JSON.stringify(result.daten, null, 2) }] };
  },
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("MCP-Server konnte nicht gestartet werden:", err);
  process.exit(1);
});
