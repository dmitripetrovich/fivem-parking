import type { VehicleProperties } from "@overextended/ox_lib/server";

export type VehicleStatus = "stored" | "outside" | "impound";

export type Vehicle = {
        id: number;
        plate: string;
        owner: string;
        model: string;
        type: string;
        stored: VehicleStatus;
};

const execute = <T>(method: "query" | "single" | "insert" | "update", sql: string, params: unknown[] = []): Promise<T> => new Promise((resolve, reject) => exports.oxmysql[method](sql, params, (result: T, error?: string) => error ? reject(new Error(error)) : resolve(result), GetCurrentResourceName(), true));

const count = async (sql: string, params: unknown[] = []) => (await execute<{ count: number } | null>("single", sql, params))?.count ?? 0;

const changed = async (sql: string, params: unknown[] = []) => (await execute<number>("update", sql, params)) > 0;

export const getVehicle = (id: number) => execute<Vehicle | null>("single", `SELECT id, plate, owner, model, type, stored FROM parking_vehicles WHERE id = ? LIMIT 1`, [id]);

export const getVehicleByPlate = (plate: string) => execute<Vehicle | null>("single", `SELECT id, plate, owner, model, type, stored FROM parking_vehicles WHERE plate = ? LIMIT 1`, [plate]);

export const getOwnedVehicles = (owner: string) => execute<Vehicle[]>("query", `SELECT id, plate, owner, model, type, stored FROM parking_vehicles WHERE owner = ? ORDER BY id ASC`, [owner]);

export const plateExists = async (plate: string) => (await count("SELECT COUNT(*) as count FROM parking_vehicles WHERE plate = ?", [plate])) > 0;

export const countAllVehicles = () => count("SELECT COUNT(*) as count FROM parking_vehicles");

export const countOwnedVehicles = (owner: string) => count("SELECT COUNT(*) as count FROM parking_vehicles WHERE owner = ?", [owner]);

export const setVehicleStatus = (id: number, status: VehicleStatus) => changed("UPDATE parking_vehicles SET stored = ? WHERE id = ?", [status, id]);

export const setVehicleStatusAtomic = (id: number, newStatus: VehicleStatus, expectedStatus: VehicleStatus) => changed("UPDATE parking_vehicles SET stored = ? WHERE id = ? AND stored = ?", [newStatus, id, expectedStatus]);

export const setVehicleOwner = (id: number, owner: string) => changed("UPDATE parking_vehicles SET owner = ? WHERE id = ?", [owner, id]);

export const storeParkedVehicle = (id: number, type: string, properties: string | null) => properties === null ? changed("UPDATE parking_vehicles SET stored = 'stored', type = ? WHERE id = ? AND stored = 'outside'", [type, id]) : changed("UPDATE parking_vehicles SET stored = 'stored', type = ?, properties = ? WHERE id = ? AND stored = 'outside'", [type, properties, id]);

export const resetOutsideVehicles = () => execute<number>("update", "UPDATE parking_vehicles SET stored = 'stored' WHERE stored = 'outside'");

export const insertVehicle = (plate: string, owner: string, model: string, type: string = "automobile", stored: VehicleStatus = "stored") => execute<number>("insert", "INSERT INTO parking_vehicles (plate, owner, model, type, stored) VALUES (?, ?, ?, ?, ?)", [plate, owner, model, type, stored]);

export const getVehicleProperties = async (id: number): Promise<VehicleProperties | null> => {
        const properties = (await execute<{ properties: string | VehicleProperties | null } | null>("single", "SELECT properties FROM parking_vehicles WHERE id = ?", [id]))?.properties ?? null;
        return typeof properties === "string" ? JSON.parse(properties) : properties;
};

export const deleteVehicle = (plate: string) => changed("DELETE FROM parking_vehicles WHERE plate = ?", [plate]);
