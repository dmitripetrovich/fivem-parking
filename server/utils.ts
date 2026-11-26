import type Raw from "../static/config.json";

export type Config = typeof Raw;

export const Config = JSON.parse(LoadResourceFile(GetCurrentResourceName(), "static/config.json")) as Config;

export const VEHICLE_TYPES = ["automobile", "bike", "boat", "heli", "plane", "submarine", "trailer", "train"];

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function getPlayerLicense(source: number): string | null {
        return GetPlayerIdentifierByType(String(source), "license2") || null;
}

export function getPlayerDisplayName(source: number): string {
        return GetPlayerName(String(source)) || String(source);
}

export function notify(source: number, description: string, type: "error" | "success" | "info" | "warning" = "info") {
        TriggerClientEvent("ox_lib:notify", source, { description, type });
}

export function describe(err: unknown): string {
        return err instanceof Error ? err.message : String(err);
}

export function formatCoords(entity: number): string {
        const coords = GetEntityCoords(entity, true);
        return `${coords[0].toFixed(2)} ${coords[1].toFixed(2)} ${coords[2].toFixed(2)}`;
}

export async function guard(source: number, action: () => Promise<unknown>) {
        try {
                await action();
        } catch (err) {
                console.error(`[fivem-parking] ${describe(err)}`);
                notify(source, "Something went wrong, please try again.", "error");
        }
}

export function isValidPlate(plate: string): boolean {
        return (typeof plate === "string" && plate.length >= 1 && plate.length <= 8 && /^[A-Z0-9]+$/.test(plate));
}

export function isValidModelName(model: string): boolean {
        return (typeof model === "string" && model.length >= 1 && model.length <= 30 && /^[a-zA-Z0-9_]+$/.test(model));
}

export function isValidVehicleType(type: string): boolean {
        return VEHICLE_TYPES.includes(type);
}

const PREFIX = "https://discord.com/api/webhooks/";
const WEBHOOK_TIMEOUT_MS = 5000;

export async function sendLog(message: string) {
        if (!Config.Webhook || !Config.Webhook.startsWith(PREFIX)) return;
        const date = new Date();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);
        try {
                await fetch(Config.Webhook, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                                username: GetCurrentResourceName(),
                                allowed_mentions: { parse: [] },
                                content: `**[${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}]** ${message}`,
                        }),
                        signal: controller.signal,
                });
        } catch {
                // ignore
        } finally {
                clearTimeout(timeout);
        }
}
