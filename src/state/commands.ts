import type { RecordOf } from "immutable";
import type { CapabilityId } from "../access";
import type { Participant } from "../participants";
import { worldUpdate, type updateFn } from "./state";
import type { World, StateHolder, WorldObject } from "./world";
import { isError } from "es-toolkit";

export namespace Commands {
    const registry = new Map<string, (world: World, actor: Participant, objectId: string, argsJSON: string) => Error | [World, string]>()
    export function registerUpdateCommand<T extends WorldObject>(
        fn: updateFn<T>,
        commandName: string,
        jsonToArgs: (json: string) => Array<any> | Error,
        locator: (stateHolder: StateHolder) => Map<string, RecordOf<T>>,
    ) {
        registry.set(
            commandName,
            (world: World, actor: Participant, objectId: string, argsJSON: string) => {
                const objMap = locator(world.state)
                const initialObj = objMap.get(objectId)
                if (!initialObj) {
                    return new Error(`${objectId} not found`)
                }
                const args = jsonToArgs(argsJSON)
                if (isError(args)) {
                    return args
                }
                const result = worldUpdate(world, actor, initialObj, fn, args)
                if (isError(result)) {
                    return result
                }
                objMap.set(objectId, result)
                return [world, JSON.stringify(result.toJSON())]
            }
        )
    }
}
