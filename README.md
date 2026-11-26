# fivem-parking

A vehicle garage system for FiveM, allowing players to store and retrieve owned vehicles from any location.

## Building

Requires [bun](https://bun.sh/).

```bash
bun install
bun run build
```

Use `bun run watch` to rebuild whenever a file is modified.

## Setup

This resource won't work without [oxmysql](https://github.com/overextended/oxmysql) and [ox_lib](https://github.com/overextended/ox_lib).

1. Download or clone the repository with `git clone https://github.com/dmitripetrovich/fivem-parking`.
2. Copy `fivem-parking` into the `resources/` directory.
3. Import `schema.sql` into your database.
4. Add `ensure fivem-parking` to where resources are being loaded (after oxmysql/ox_lib resource).

## Usage

### Commands

#### Server

##### Player

- `/list` _(alias: `/vg`)_ – Lists owned vehicles along with status.
- `/park` _(alias: `/vp`)_ – Store a vehicle in your vehicle garage.

##### Admin

- `/addveh [model] [playerId]` – Adds a vehicle to the database and the target player's garage.
- `/deleteveh [plate]` _(alias: `/delveh`)_ – Removes a vehicle from the database and the owner's garage.
- `/admincar [model]` _(alias: `/acar`)_ – Spawns a vehicle, saves it to the database, and sets it as owned.
- `/alist [playerId]` _(alias: `/avg`)_ – Lists a target player's owned vehicles.

### Exports

#### Server

- `impoundVehicle(plate: string): Promise<boolean>` - Sets a vehicle to the `impound` state by plate and removes it from the world if it is spawned.

```lua
local success = exports['fivem-parking']:impoundVehicle(plate)
```

- `getVehicleByPlate(plate: string): Promise<Vehicle | null>` - Returns the full vehicle record for a given plate.

```lua
local vehicle = exports['fivem-parking']:getVehicleByPlate(plate)
```

- `getPlayerVehicles(target: number | string): Promise<Vehicle[]>` - Returns all vehicles owned by the target, given as a player's server ID or a `license2` identifier.

```lua
local vehicles = exports['fivem-parking']:getPlayerVehicles(source)
```

- `setVehicleStatus(plate: string, status: 'stored' | 'outside' | 'impound', entity?: number): Promise<boolean>` - Sets the status of a vehicle by plate. Any value other than `stored`, `outside`, or `impound` is rejected and resolves to `false`. Setting `stored` or `impound` also removes the vehicle from the world if it is spawned. When another resource spawns the vehicle itself, pass its `entity` with `outside` so the vehicle can be parked.

```lua
local success = exports['fivem-parking']:setVehicleStatus(plate, 'stored')
```

- `isVehicleOutside(plate: string): Promise<boolean>` - Returns `true` if the vehicle is currently spawned in the world.

```lua
local outside = exports['fivem-parking']:isVehicleOutside(plate)
```

- `addVehicle(target: number | string, model: string, type?: string): Promise<{ id: number, plate: string } | null>` - Adds a vehicle to the target's garage and returns its id and generated plate. The target is a player's server ID or a `license2` identifier, and `type` defaults to `automobile`. Resolves to `null` if the target, model or type is invalid, or the owner has reached `MaxVehicles`.

```lua
local vehicle = exports['fivem-parking']:addVehicle(source, 'sultan')
```

- `removeVehicle(plate: string): Promise<boolean>` - Deletes a vehicle by plate and removes it from the world if it is spawned.

```lua
local success = exports['fivem-parking']:removeVehicle(plate)
```

- `setVehicleOwner(plate: string, target: number | string): Promise<boolean>` - Transfers a vehicle to the target, given as a player's server ID or a `license2` identifier. Resolves to `false` if the vehicle or target does not exist, or the new owner has reached `MaxVehicles`.

```lua
local success = exports['fivem-parking']:setVehicleOwner(plate, source)
```

## Credits

- [BerkieB](https://github.com/BerkieBb) originally made this resource. I wanted it publicly available, so here it is.
