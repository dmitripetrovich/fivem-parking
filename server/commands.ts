import { Command } from "@nativewrappers/server";
import { garage } from "./garage/class";
import { Config, guard } from "./utils";

const word = (raw: string, index: number) => raw.trim().split(/\s+/)[index] ?? "";

new Command(["list", "vg"], "View a list of your owned vehicles.", ({ source }) => guard(source, () => garage.listVehicles(source)), undefined, false);

new Command(["park", "vp"], "Store a vehicle into your personal garage.", ({ source }) => guard(source, () => garage.parkVehicle(source)), undefined, false);

new Command(["addveh"], "Create a new vehicle and grant it to the target player.", (args) => guard(args.source, () => garage.adminGiveVehicle(args.source, word(args.raw, 1), args.playerId, word(args.raw, 3) || "automobile")), [
        {
                name: "model",
                type: "string",
        },
        {
                name: "playerId",
                type: "number",
        },
        {
                name: "type",
                type: "string",
                optional: true,
        },
] as const, Config.Group);

new Command(["deleteveh", "delveh"], "Delete a vehicle from the database and the owner's personal garage.", (args) => guard(args.source, () => garage.adminDeleteVehicle(args.source, word(args.raw, 1).toUpperCase())), [
        {
                name: "plate",
                type: "string",
        },
] as const, Config.Group);

new Command(["admincar", "acar"], "Create a new vehicle and set it as owned.", (args) => guard(args.source, () => garage.adminSetVehicle(args.source, word(args.raw, 1), word(args.raw, 2) || "automobile")), [
        {
                name: "model",
                type: "string",
        },
        {
                name: "type",
                type: "string",
                optional: true,
        },
] as const, Config.Group);

new Command(["alist", "avg"], "View a list of the target player's owned vehicles.", (args) => guard(args.source, () => garage.adminViewVehicles(args.source, args.playerId)), [
        {
                name: "playerId",
                type: "number",
        },
] as const, Config.Group);
