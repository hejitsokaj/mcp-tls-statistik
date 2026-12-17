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
      "Durchsucht das Tabellenregister des Thüringer Landesamts für Statistik (TLS) nach Thema. Es können MEHRERE Suchbegriffe leerzeichengetrennt übergeben werden — die Begriffe sind ODER-verknüpft (jeder Begriff matcht unabhängig in Titel, Thema oder Tags; der Suchraum wird erweitert, du wählst daraus die zur Frage passendsten Treffer). Treffer sind nach Anzahl übereinstimmender Begriffe sortiert und auf 100 begrenzt; Groß-/Kleinschreibung ist egal, Wortbestandteile reichen. Optional filtert eine Region (Regionsschlüssel oder Regionsname). Wichtig bei zeitlichen Fragen: Das TLS bietet dasselbe Thema oft als parallele Tabellenvarianten mit unterschiedlicher zeitlicher Auflösung — das ID-Präfix zeigt sie (mr/km = monatlich, vr/kv = vierteljährlich, zr/kr = jährlich); je Treffer nennt das Feld zeitmodus die zulässige Zeitwahl (jahr, jahr_monat, jahr_vierteljahr, keine). Wähle genau die Variante, die zur gefragten zeitlichen Auflösung passt, statt Varianten zu mischen. Jeder Treffer nennt tabelle_id, Titel, verfügbare Regionen (verfuegbare_regionen), Regionalansicht-Verfügbarkeit (hat_regional), deren Jahreswahl (regional_jahrwahl) und das URL-Muster.",
    inputSchema: {
      thema: z
        .string()
        .describe(
          "Suchbegriffe, leerzeichengetrennt bei mehreren (ODER-verknüpft — erweitert den Suchraum), z. B. „Schule Absolventen Gotha“",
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
      "Ruft eine Datentabelle des TLS live von statistik.thueringen.de ab. Jede Antwort nennt verbindlich typ (zeitreihe, querschnitt, blocktabelle, matrix, unbekannt) und status (ok, nicht_unterstuetzt, fehler); konfektionierte Typen liefern zeilen mit dimensionen (zeitraum, region, block), matrix/unbekannt werden ehrlich mit status nicht_unterstuetzt und einem bereinigten Markdown-Extrakt geliefert — nie geraten, nie still verflacht. WICHTIG — Zeiträume: Ohne Zeitwahl-Parameter liefert die sachliche Ansicht (ohne region) immer nur den Standard-Zeitraum der Seite, meist das neueste Jahr bzw. den neuesten Monat — das Feld zeitraum weist ihn aus. Für ältere oder andere Zeiträume MUSS jahr übergeben werden (bei monatlichen Tabellen jahr+monat, bei vierteljährlichen jahr+vierteljahr); die hinweise der Antwort nennen die verfügbaren Jahre und Parameter. Mit region wird die Regionalansicht (Zeitreihe je Region) geliefert — nur wenn tabellen_suchen hat_regional=true meldet; ohne jahr zeigt sie nur ein rollierendes Standard-Fenster der Seite, mit jahr (nur bei regional_jahrwahl=true, validiert gegen die verfügbaren Jahre) die Reihe genau dieses Jahres. Ungültige Werte sind sprechende Fehler mit den verfügbaren Werten — nie ein stiller Rückfall auf den Default. startjahr/endjahr filtern nur die zeitraum-Dimension. Jede Antwort enthält quelle, abrufdatum und hinweise, damit die Herkunft zitierbar ist.",
    inputSchema: {
      tabelle_id: z.string().describe("Tabellen-ID aus dem Register, z. B. „kr001302“"),
      region: z.string().optional().describe("Regionsschlüssel oder Regionsname — wählt die Regionalansicht (nur bei Tabellen mit hat_regional=true; verfuegbare_regionen aus tabellen_suchen)"),
      jahr: z.number().int().optional().describe("Optional: Jahr — sachliche Ansicht (Zeitmodus jahr, oder mit monat/vierteljahr) oder Regionalansicht (bei regional_jahrwahl=true: Zeitreihe des Jahres, statt des rollierenden Standard-Fensters)"),
      monat: z.number().int().optional().describe("Optional: Monat 1–12 (nur Zeitmodus jahr_monat, zusammen mit jahr)"),
      vierteljahr: z.number().int().optional().describe("Optional: Vierteljahr 1–4 (nur Zeitmodus jahr_vierteljahr, zusammen mit jahr)"),
      startjahr: z.number().int().optional().describe("Optional: ältestes Jahr des Zeitraums (Schuljahr zählt nach Startjahr; filtert nur die zeitraum-Dimension)"),
      endjahr: z.number().int().optional().describe("Optional: jüngstes Jahr des Zeitraums"),
      nur_regionen: z.array(z.string()).optional().describe("Optional (nur sachliche Ansicht, ohne region): Zeilen auf diese Regionen begrenzen (Schlüssel oder Namen, z. B. [\"67\", \"63\"]) — drastisch kleinere Antworten bei Querschnittstabellen"),
      raw: z.boolean().optional().describe("Optional (Standard false): zusätzlich vollständigen Seitenextrakt (roh) liefern — teuer, nur für Debugging"),
    },
  },
  async ({ tabelle_id, region, jahr, monat, vierteljahr, startjahr, endjahr, nur_regionen: nurRegionen, raw }) => {
    const result = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id,
      region,
      nurRegionen,
      jahr,
      monat,
      vierteljahr,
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
