import "./commands";
import { countAllVehicles, countOwnedVehicles, deleteVehicle, getOwnedVehicles, getVehicleByPlate, insertVehicle, resetOutsideVehicles, setVehicleOwner, setVehicleStatus, type Vehicle, type VehicleStatus } from "./db";
import { garage } from "./garage/class";
import { Config, describe, getPlayerLicense, guard, isValidModelName, isValidVehicleType } from "./utils";

const findByPlate = async (plate: unknown): Promise<Vehicle | null> => typeof plate === "string" && plate ? getVehicleByPlate(plate.trim()) : null;

on("onResourceStart", async (resourceName: string) => {
        if (resourceName !== GetCurrentResourceName()) return;
        try {
                const [reset, total] = await Promise.all([resetOutsideVehicles(), countAllVehicles()]);
                console.log(`Loaded ${total} vehicle(s).`);
                if (reset > 0) console.log(`Reset ${reset} ghost vehicle(s) to stored.`);
        } catch (err) {
                console.error(`[fivem-parking] could not read parking_vehicles, has schema.sql been imported? ${describe(err)}`);
        }
});

on("onResourceStop", (resourceName: string) => {
        if (resourceName !== GetCurrentResourceName()) return;
        const entities = [...garage.spawnedEntities.keys()];
        garage.spawnedEntities.clear();
        for (const entity of entities) {
                if (DoesEntityExist(entity)) DeleteEntity(entity);
        }
});

on("playerDropped", () => {
        garage.cooldowns.delete(source);
        garage.lastRequest.delete(source);
});

exports("impoundVehicle", async (plate: string): Promise<boolean> => {
        const vehicle = await findByPlate(plate);
        if (!vehicle) return false;
        await setVehicleStatus(vehicle.id, "impound");
        const entity = garage.findSpawnedEntity(vehicle.id);
        if (entity !== undefined) {
                garage.spawnedEntities.delete(entity);
                if (DoesEntityExist(entity)) DeleteEntity(entity);
        }
        return true;
});

exports("getVehicleByPlate", (plate: string) => findByPlate(plate));

exports("getPlayerVehicles", async (target: number | string) => {
        const license = typeof target === "number" ? getPlayerLicense(target) : typeof target === "string" && target.trim() && target.trim().length <= 50 ? target.trim() : null;
        return license ? getOwnedVehicles(license) : [];
});

exports("setVehicleStatus", async (plate: string, status: string, entity?: number): Promise<boolean> => {
        if (!["stored", "outside", "impound"].includes(status)) return false;
        const vehicle = await findByPlate(plate);
        if (!vehicle) return false;
        await setVehicleStatus(vehicle.id, status as VehicleStatus);
        const registered = status === "outside" && typeof entity === "number" && DoesEntityExist(entity) ? entity : undefined;
        const tracked = garage.findSpawnedEntity(vehicle.id);
        if (tracked !== undefined && tracked !== registered && (status !== "outside" || registered !== undefined)) {
                garage.spawnedEntities.delete(tracked);
                if (DoesEntityExist(tracked)) DeleteEntity(tracked);
        }
        if (registered !== undefined) garage.spawnedEntities.set(registered, vehicle.id);
        return true;
});

exports("isVehicleOutside", async (plate: string): Promise<boolean> => (await findByPlate(plate))?.stored === "outside");

exports("addVehicle", async (target: number | string, model: string, type?: string): Promise<{ id: number; plate: string } | null> => {
        const license = typeof target === "number" ? getPlayerLicense(target) : typeof target === "string" && target.trim() && target.trim().length <= 50 ? target.trim() : null;
        if (!license || !isValidModelName(model) || !isValidVehicleType(type ?? "automobile")) return null;
        if (Config.Garage.MaxVehicles > 0 && (await countOwnedVehicles(license)) >= Config.Garage.MaxVehicles) return null;
        const plate = await garage.generateUniquePlate();
        if (!plate) return null;
        const id = await insertVehicle(plate, license, model, type ?? "automobile");
        return id ? { id, plate } : null;
});

exports("removeVehicle", async (plate: string): Promise<boolean> => {
        const vehicle = await findByPlate(plate);
        if (!vehicle || !(await deleteVehicle(vehicle.plate))) return false;
        const entity = garage.findSpawnedEntity(vehicle.id);
        if (entity !== undefined) {
                garage.spawnedEntities.delete(entity);
                if (DoesEntityExist(entity)) DeleteEntity(entity);
        }
        return true;
});

exports("setVehicleOwner", async (plate: string, target: number | string): Promise<boolean> => {
        const license = typeof target === "number" ? getPlayerLicense(target) : typeof target === "string" && target.trim() && target.trim().length <= 50 ? target.trim() : null;
        const vehicle = license ? await findByPlate(plate) : null;
        if (!license || !vehicle) return false;
        if (vehicle.owner === license) return true;
        if (Config.Garage.MaxVehicles > 0 && (await countOwnedVehicles(license)) >= Config.Garage.MaxVehicles) return false;
        return setVehicleOwner(vehicle.id, license);
});

onNet("fivem-parking:server:returnVehicle", (vehicleId: number) => {
        void guard(source, () => garage.returnVehicle(source, vehicleId));
});

onNet("fivem-parking:server:spawnVehicle", (vehicleId: number) => {
        void guard(source, () => garage.spawnVehicle(source, vehicleId));
});
