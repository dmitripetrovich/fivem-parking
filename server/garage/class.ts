import { setVehicleProperties, triggerClientCallback, type VehicleProperties } from "@overextended/ox_lib/server";
import { countOwnedVehicles, deleteVehicle, getOwnedVehicles, getVehicle, getVehicleByPlate, getVehicleProperties, insertVehicle, plateExists, setVehicleStatusAtomic, storeParkedVehicle } from "../db";
import { Config, VEHICLE_TYPES, describe, formatCoords, getPlayerDisplayName, getPlayerLicense, isValidModelName, isValidPlate, isValidVehicleType, notify, sendLog, sleep } from "../utils";

const PLATE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const PROPERTIES_CALLBACK_TIMEOUT_MS = 5000;
const MAX_PROPERTIES_LENGTH = 16384;
const SPAWN_DISTANCE = 5;
const SPAWN_TIMEOUT_MS = 3000;
const SPAWN_POLL_MS = 50;
const REQUEST_INTERVAL_MS = 500;

function withoutPlate(props: VehicleProperties): VehicleProperties {
        const { plate, ...rest } = props;
        return rest;
}

export class Garage {
        public spawnedEntities = new Map<number, number>();
        public cooldowns = new Set<number>();
        public lastRequest = new Map<number, number>();
        private busy = new Set<number>();

        constructor() {
                on("entityRemoved", (entity: number) => {
                        const vehicleId = this.spawnedEntities.get(entity);
                        if (vehicleId === undefined) return;
                        this.spawnedEntities.delete(entity);
                        setVehicleStatusAtomic(vehicleId, "impound", "outside").catch((err) => console.error(`[fivem-parking] failed to impound removed vehicle #${vehicleId}: ${describe(err)}`));
                });
        }

        private checkCooldown(source: number): boolean {
                if (this.cooldowns.has(source)) {
                        notify(source, "Please wait before performing another vehicle action.", "error");
                        return false;
                }
                this.cooldowns.add(source);
                setTimeout(() => this.cooldowns.delete(source), Config.Cooldown);
                return true;
        }

        private isThrottled(source: number): boolean {
                const now = Date.now();
                if (now - (this.lastRequest.get(source) ?? 0) < REQUEST_INTERVAL_MS) return true;
                this.lastRequest.set(source, now);
                return false;
        }

        public findSpawnedEntity(vehicleId: number): number | undefined {
                for (const [entity, id] of this.spawnedEntities) {
                        if (id === vehicleId) return entity;
                }
                return undefined;
        }

        private isAdmin(source: number): boolean {
                if (IsPlayerAceAllowed(String(source), Config.Group)) return true;
                notify(source, "You do not have permission to use this command.", "error");
                return false;
        }

        public async generateUniquePlate(): Promise<string | null> {
                for (let i = 0; i < 20; i++) {
                        const plate = Array.from({ length: 8 }, () => PLATE_CHARS[Math.floor(Math.random() * PLATE_CHARS.length)]).join("");
                        if (!(await plateExists(plate))) return plate;
                }
                return null;
        }

        public async listVehicles(source: number) {
                if (this.isThrottled(source)) return;

                const license = getPlayerLicense(source);
                if (!license) return;

                const vehicles = await getOwnedVehicles(license);
                if (vehicles.length === 0) {
                        notify(source, "You do not own any vehicles!", "error");
                        return;
                }

                emitNet("fivem-parking:client:listVehicles", source, vehicles.map(({ id, plate, model, stored }) => ({ id, plate, model, stored })));
        }

        public async parkVehicle(source: number) {
                if (this.isThrottled(source)) return;

                const license = getPlayerLicense(source);
                if (!license) return;

                const ped = GetPlayerPed(source);
                if (ped === 0) {
                        notify(source, "Could not find your character.", "error");
                        return;
                }

                const entity = GetVehiclePedIsIn(ped, false);
                if (entity === 0) {
                        notify(source, "You are not inside of a vehicle!", "error");
                        return;
                }

                if (GetPedInVehicleSeat(entity, -1) !== ped) {
                        notify(source, "You must be the driver to park!", "error");
                        return;
                }

                const vehicleId = this.spawnedEntities.get(entity);
                const vehicle = vehicleId === undefined ? null : await getVehicle(vehicleId);
                if (!vehicle) {
                        notify(source, "This vehicle is not registered in the system.", "error");
                        return;
                }

                if (vehicle.owner !== license) {
                        notify(source, "You are not the owner of this vehicle!", "error");
                        return;
                }

                if (vehicle.stored !== "outside") {
                        notify(source, "This vehicle cannot be parked.", "error");
                        return;
                }

                if (this.busy.has(vehicle.id)) {
                        notify(source, "Please wait before performing another vehicle action.", "error");
                        return;
                }

                if (!this.checkCooldown(source)) return;

                this.busy.add(vehicle.id);
                try {
                        let properties: string | null = null;
                        let timer: ReturnType<typeof setTimeout> | undefined;
                        try {
                                const timeout = new Promise<never>((_, reject) => {
                                        timer = setTimeout(() => reject(new Error("client did not respond in time")), PROPERTIES_CALLBACK_TIMEOUT_MS);
                                });
                                const props = await Promise.race([triggerClientCallback<VehicleProperties | null>("fivem-parking:client:getVehicleProperties", source), timeout]);
                                if (typeof props === "object" && props !== null && !Array.isArray(props)) {
                                        const json = JSON.stringify(withoutPlate(props));
                                        if (json.length > MAX_PROPERTIES_LENGTH) throw new Error(`properties are ${json.length} characters, the limit is ${MAX_PROPERTIES_LENGTH}`);
                                        properties = json;
                                }
                        } catch (err) {
                                console.warn(`[fivem-parking] failed to fetch vehicle properties for #${vehicle.id}: ${describe(err)}`);
                        } finally {
                                clearTimeout(timer);
                        }

                        if (this.spawnedEntities.get(entity) !== vehicle.id || !DoesEntityExist(entity)) {
                                notify(source, "This vehicle cannot be parked.", "error");
                                return;
                        }

                        // Add your inventory check here before deducting (Config.Garage.StoreCost is the amount).
                        // Add your money deduction here.

                        const parked = await storeParkedVehicle(vehicle.id, GetVehicleType(entity) || vehicle.type, properties);
                        if (!parked) {
                                notify(source, "This vehicle cannot be parked.", "error");
                                return;
                        }

                        this.spawnedEntities.delete(entity);
                        DeleteEntity(entity);
                } finally {
                        this.busy.delete(vehicle.id);
                }

                notify(source, "Successfully parked vehicle.", "success");
                void sendLog(`[VEHICLE] ${getPlayerDisplayName(source)} (${source}) parked vehicle #${vehicle.id} (${vehicle.model}) [${vehicle.plate}] at ${formatCoords(ped)}.`);
        }

        public async spawnVehicle(source: number, vehicleId: number) {
                if (this.isThrottled(source)) return;

                const license = getPlayerLicense(source);
                if (!license) return;

                if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
                        notify(source, "Invalid vehicle ID.", "error");
                        return;
                }

                const vehicle = await getVehicle(vehicleId);
                if (!vehicle || vehicle.owner !== license) {
                        notify(source, "Something went wrong.", "error");
                        return;
                }

                if (vehicle.stored !== "stored") {
                        notify(source, "Vehicle is not in storage!", "error");
                        return;
                }

                const ped = GetPlayerPed(source);
                if (ped === 0) {
                        notify(source, "Could not find your character.", "error");
                        return;
                }

                if (this.busy.has(vehicleId)) {
                        notify(source, "Please wait before performing another vehicle action.", "error");
                        return;
                }

                if (!this.checkCooldown(source)) return;

                // Add your inventory check here before deducting (Config.Garage.RetrieveCost is the amount).
                // Add your money deduction here.

                this.busy.add(vehicleId);
                const reserved = await setVehicleStatusAtomic(vehicleId, "outside", "stored").finally(() => this.busy.delete(vehicleId));
                if (!reserved) {
                        notify(source, "Vehicle is not in storage!", "error");
                        return;
                }

                const coords = GetEntityCoords(ped, true);
                const heading = GetEntityHeading(ped);
                const rad = (heading * Math.PI) / 180;
                const entity = CreateVehicleServerSetter(GetHashKey(vehicle.model), vehicle.type || "automobile", coords[0] + Math.sin(-rad) * SPAWN_DISTANCE, coords[1] + Math.cos(-rad) * SPAWN_DISTANCE, coords[2] + 1, heading);
                if (!entity) {
                        await setVehicleStatusAtomic(vehicleId, "stored", "outside");
                        notify(source, "Failed to spawn the vehicle.", "error");
                        return;
                }

                this.spawnedEntities.set(entity, vehicleId);
                SetVehicleNumberPlateText(entity, vehicle.plate);

                for (let waited = 0; !DoesEntityExist(entity) && waited < SPAWN_TIMEOUT_MS; waited += SPAWN_POLL_MS) {
                        await sleep(SPAWN_POLL_MS);
                }

                if (!DoesEntityExist(entity)) {
                        this.spawnedEntities.delete(entity);
                        DeleteEntity(entity);
                        await setVehicleStatusAtomic(vehicleId, "stored", "outside");
                        notify(source, "Failed to spawn the vehicle.", "error");
                        return;
                }

                try {
                        const properties = await getVehicleProperties(vehicleId);
                        if (properties) setVehicleProperties(entity, withoutPlate(properties));
                } catch (err) {
                        console.warn(`[fivem-parking] failed to restore vehicle properties for #${vehicleId}: ${describe(err)}`);
                }

                notify(source, "Successfully spawned vehicle.", "success");
                void sendLog(`[VEHICLE] ${getPlayerDisplayName(source)} (${source}) spawned vehicle #${vehicleId} (${vehicle.model}) [${vehicle.plate}] at ${formatCoords(ped)}.`);
        }

        public async returnVehicle(source: number, vehicleId: number) {
                if (this.isThrottled(source)) return;

                const license = getPlayerLicense(source);
                if (!license) return;

                if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
                        notify(source, "Invalid vehicle ID.", "error");
                        return;
                }

                const ped = GetPlayerPed(source);
                if (ped === 0) {
                        notify(source, "Could not find your character.", "error");
                        return;
                }

                const coords = GetEntityCoords(ped, true);
                const area = Config.Impound.Location;
                if ((coords[0] - area.x) ** 2 + (coords[1] - area.y) ** 2 + (coords[2] - area.z) ** 2 > area.radius ** 2) {
                        notify(source, "You are not in the impound area!", "error");
                        return;
                }

                const vehicle = await getVehicle(vehicleId);
                if (!vehicle || vehicle.owner !== license) {
                        notify(source, "Something went wrong.", "error");
                        return;
                }

                if (!this.checkCooldown(source)) return;

                // Add your inventory check here before deducting (Config.Impound.Cost is the amount).
                // Add your money deduction here.

                const returned = await setVehicleStatusAtomic(vehicleId, "stored", "impound");
                if (!returned) {
                        notify(source, "Vehicle is not impounded!", "error");
                        return;
                }

                notify(source, "Successfully returned vehicle from impound.", "success");
                void sendLog(`[VEHICLE] ${getPlayerDisplayName(source)} (${source}) returned vehicle #${vehicleId} from impound.`);
        }

        public async adminGiveVehicle(source: number, model: string, playerId: number, type: string) {
                if (!this.isAdmin(source)) return;

                if (!isValidModelName(model)) {
                        notify(source, "Invalid vehicle model name.", "error");
                        return;
                }

                if (!isValidVehicleType(type)) {
                        notify(source, `Invalid vehicle type, use one of: ${VEHICLE_TYPES.join(", ")}.`, "error");
                        return;
                }

                const targetLicense = getPlayerLicense(playerId);
                if (!targetLicense) {
                        notify(source, "No player with the specified ID found.", "error");
                        return;
                }

                if (Config.Garage.MaxVehicles > 0 && (await countOwnedVehicles(targetLicense)) >= Config.Garage.MaxVehicles) {
                        notify(source, "This player has reached the maximum number of vehicles.", "error");
                        return;
                }

                const plate = await this.generateUniquePlate();
                if (!plate) {
                        notify(source, "Failed to generate a unique plate.", "error");
                        return;
                }

                const vehicleId = await insertVehicle(plate, targetLicense, model, type);
                if (!vehicleId) {
                        notify(source, "Failed to give vehicle.", "error");
                        return;
                }

                notify(source, "Successfully gave vehicle.", "success");
        }

        public async adminDeleteVehicle(source: number, plate: string) {
                if (!this.isAdmin(source)) return;

                if (!isValidPlate(plate)) {
                        notify(source, "Invalid plate number.", "error");
                        return;
                }

                const existing = await getVehicleByPlate(plate);
                if (!existing) {
                        notify(source, "Failed to find vehicle.", "error");
                        return;
                }

                const success = await deleteVehicle(plate);
                if (!success) {
                        notify(source, "Failed to delete vehicle with the specified plate number from the database.", "error");
                        return;
                }

                const entity = this.findSpawnedEntity(existing.id);
                if (entity !== undefined) {
                        this.spawnedEntities.delete(entity);
                        if (DoesEntityExist(entity)) DeleteEntity(entity);
                }

                notify(source, "Successfully deleted vehicle with the specified plate number from the database.", "success");
        }

        public async adminSetVehicle(source: number, model: string, type: string) {
                if (!this.isAdmin(source)) return;

                const license = getPlayerLicense(source);
                if (!license) return;

                if (!isValidModelName(model)) {
                        notify(source, "Invalid vehicle model name.", "error");
                        return;
                }

                if (!isValidVehicleType(type)) {
                        notify(source, `Invalid vehicle type, use one of: ${VEHICLE_TYPES.join(", ")}.`, "error");
                        return;
                }

                if (Config.Garage.MaxVehicles > 0 && (await countOwnedVehicles(license)) >= Config.Garage.MaxVehicles) {
                        notify(source, "You have reached the maximum number of vehicles.", "error");
                        return;
                }

                const ped = GetPlayerPed(source);
                if (ped === 0) {
                        notify(source, "Could not find your character.", "error");
                        return;
                }

                const plate = await this.generateUniquePlate();
                if (!plate) {
                        notify(source, "Failed to generate a unique plate.", "error");
                        return;
                }

                const coords = GetEntityCoords(ped, true);
                const heading = GetEntityHeading(ped);
                const rad = (heading * Math.PI) / 180;
                const entity = CreateVehicleServerSetter(GetHashKey(model), type, coords[0] + Math.sin(-rad) * SPAWN_DISTANCE, coords[1] + Math.cos(-rad) * SPAWN_DISTANCE, coords[2] + 1, heading);
                if (!entity) {
                        notify(source, "Failed to spawn the vehicle.", "error");
                        return;
                }

                SetVehicleNumberPlateText(entity, plate);

                for (let waited = 0; !DoesEntityExist(entity) && waited < SPAWN_TIMEOUT_MS; waited += SPAWN_POLL_MS) {
                        await sleep(SPAWN_POLL_MS);
                }

                if (!DoesEntityExist(entity)) {
                        DeleteEntity(entity);
                        notify(source, "Failed to spawn the vehicle.", "error");
                        return;
                }

                let vehicleId = 0;
                try {
                        vehicleId = await insertVehicle(plate, license, model, GetVehicleType(entity) || type, "outside");
                } finally {
                        if (!vehicleId) DeleteEntity(entity);
                }
                if (!vehicleId) {
                        notify(source, "Failed to spawn the vehicle.", "error");
                        return;
                }

                this.spawnedEntities.set(entity, vehicleId);

                notify(source, "Successfully spawned vehicle.", "success");
        }

        public async adminViewVehicles(source: number, playerId: number) {
                if (!this.isAdmin(source)) return;

                const targetLicense = getPlayerLicense(playerId);
                if (!targetLicense) {
                        notify(source, "No player with the specified ID found.", "error");
                        return;
                }

                const vehicles = await getOwnedVehicles(targetLicense);
                if (vehicles.length === 0) {
                        notify(source, "No vehicles found for player with the specified ID.", "error");
                        return;
                }

                const targetName = getPlayerDisplayName(playerId);
                emitNet("fivem-parking:client:listVehicles", source, vehicles.map(({ id, plate, model, stored }) => ({ id, plate, model, stored })), `${targetName}'s Vehicles`, true);
                void sendLog(`${getPlayerDisplayName(source)} (${source}) viewed vehicles for ${targetName} (${playerId}).`);
        }
}

export const garage = new Garage();
