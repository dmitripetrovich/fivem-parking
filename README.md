# fivem-parking

A vehicle garage system for FiveM, allowing players to store and retrieve owned vehicles from any location.

[![](https://img.shields.io/github/contributors/dmitripetrovich/fivem-parking?logo=github)](https://github.com/dmitripetrovich/fivem-parking/graphs/contributors)
[![](https://img.shields.io/github/last-commit/dmitripetrovich/fivem-parking?logo=github)](https://github.com/dmitripetrovich/fivem-parking/commits/main)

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
2. Copy `fivem-parking` folder into the `resources/` directory.
3. Import `schema.sql` into your database.
4. Add `ensure fivem-parking` to where resources are being loaded (after oxmysql/ox_lib resource).

## Usage

### Commands

#### Player

- `/list` _(alias: `/vg`)_ – Lists owned vehicles along with status.
- `/park` _(alias: `/vp`)_ – Store a vehicle in your vehicle garage.

#### Admin

- `/addveh [model] [playerId] [type]` – Adds a vehicle to the database and the target player's garage.
- `/deleteveh [plate]` _(alias: `/delveh`)_ – Removes a vehicle from the database and the owner's garage.
- `/admincar [model] [type]` _(alias: `/acar`)_ – Spawns a vehicle, saves it to the database, and sets it as owned.
- `/alist [playerId]` _(alias: `/avg`)_ – Lists a target player's owned vehicles.

`type` is optional and defaults to `automobile`. Use `bike`, `boat`, `heli`, `plane`, `submarine`, `trailer` or `train` for other models.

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

- `getPlayerVehicles(license: string): Promise<Vehicle[]>` - Returns all vehicles owned by the given license identifier.

```lua
local vehicles = exports['fivem-parking']:getPlayerVehicles(license)
```

- `setVehicleStatus(plate: string, status: 'stored' | 'outside' | 'impound'): Promise<boolean>` - Sets the status of a vehicle by plate. Any value other than `stored`, `outside`, or `impound` is rejected and resolves to `false`. Setting `stored` or `impound` also removes the vehicle from the world if it is spawned.

```lua
local success = exports['fivem-parking']:setVehicleStatus(plate, 'stored')
```

- `isVehicleOutside(plate: string): Promise<boolean>` - Returns `true` if the vehicle is currently spawned in the world.

```lua
local outside = exports['fivem-parking']:isVehicleOutside(plate)
```

## Credits

- [BerkieB](https://github.com/BerkieBb) originally made this resource. I wanted it publicly available, so here it is.
