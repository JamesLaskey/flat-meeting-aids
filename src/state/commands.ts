import type { RecordOf } from "immutable";
import type { Participant } from "../participants";
import { worldObjectUpdate, type updateFn } from "./state";
import type { World, StateHolder, WorldObject } from "./world";
import type Immutable from "immutable";

export namespace Commands {
    const registry = new Map<string, (world: World, actor: Participant, objectId: string, argsJSON: string) => string>()

    type StateMapKey<T extends WorldObject> = {
        [K in keyof StateHolder]-?: [StateHolder[K]] extends [Immutable.Map<string, RecordOf<T>>] 
            ? [Immutable.Map<string, RecordOf<T>>] extends [StateHolder[K]] ? K : never 
            : never;
    }[keyof StateHolder]
    export function registerUpdateCommand<T extends WorldObject>(
        fn: updateFn<T>,
        commandName: string,
        jsonToArgs: (json: string) => Array<any>,
        stateKey: StateMapKey<T>,
    ) {
        registry.set(
            commandName,
            (world: World, actor: Participant, objectId: string, argsJSON: string) => {
                const objMap = world.state[stateKey] as unknown as Immutable.Map<string, RecordOf<T>>
                const initialObj = objMap.get(objectId)
                if (!initialObj) {
                    throw new Error(`${objectId} not found`)
                }
                const args = jsonToArgs(argsJSON)
                const result = worldObjectUpdate(world, actor, initialObj, fn, args);
                (world.state as unknown as Record<typeof stateKey, Immutable.Map<string, RecordOf<T>>>)[stateKey] = 
                    objMap.set(objectId, result)
                return JSON.stringify(result.toJSON())
            }
        )
    }

    type Payload = {
        command: string;
        actOnId: string;
        args: string;
    }

    export function execute(world: World, authenticatedAs: Participant, json: string): string {
        const payload = JSON.parse(json) as Payload
        const commandFn = registry.get(payload.command)
        if (!commandFn) {
            throw new Error(`${payload.command} not registered`)
        }
        try {
            return JSON.stringify({
                result: "success",
                id: payload.actOnId,
                newObj: commandFn(world, authenticatedAs, payload.actOnId, payload.args)
            })
        } catch (e) {
            console.log(e)
            return JSON.stringify({result: "error", error: e})
        }
    }
}
