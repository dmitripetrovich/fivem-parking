import { cache, getVehicleProperties, onServerCallback, registerContext, showContext } from "@overextended/ox_lib/client";

type VehicleStatus = "stored" | "outside" | "impound";
type Vehicle = { id: number; plate: string; model: string; stored: VehicleStatus };

const STATUS_LABELS: Record<VehicleStatus, string> = { stored: "In Garage", outside: "Outside", impound: "Impounded" };

onServerCallback("fivem-parking:client:getVehicleProperties", () => {
        if (!cache.vehicle) return null;
        return getVehicleProperties(cache.vehicle);
});

onNet("fivem-parking:client:listVehicles", (vehicles: Vehicle[], title?: string | null, readonly?: boolean) => {
        const options = vehicles.map((vehicle) => {
                const stored = vehicle.stored === "stored";
                const state = !readonly && (stored || vehicle.stored === "impound");
                return {
                        title: `${vehicle.model} (#${vehicle.id})`,
                        description: vehicle.plate,
                        metadata: [
                                {
                                        label: "Status",
                                        value: STATUS_LABELS[vehicle.stored] ?? "Unknown",
                                },
                        ],
                        disabled: !state,
                        onSelect: state ? () => emitNet(stored ? "fivem-parking:server:spawnVehicle" : "fivem-parking:server:returnVehicle", vehicle.id) : undefined,
                };
        });

        registerContext({
                id: "fivem_parking_vehicles",
                title: title ?? "Your Vehicles",
                options,
        });

        showContext("fivem_parking_vehicles");
});
