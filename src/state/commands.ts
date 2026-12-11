import type { RecordOf } from "immutable";
import type { Participant } from "../participants";
import { worldObjectCreate, worldObjectDelete, worldObjectUpdate, type CreateFn, type DeleteFn, type UpdateFn } from "./state";
import type { World, StateHolder, WorldObject } from "./world";
import type Immutable from "immutable";

export namespace Commands {
    let registry = new Map<string, (world: World, actor: Participant, objectId: string, argsJSON: string) => Promise<string>>()

    type StateMapKey<T extends WorldObject> = {
        [K in keyof StateHolder]-?: [StateHolder[K]] extends [Immutable.Map<string, RecordOf<T>>] 
            ? [Immutable.Map<string, RecordOf<T>>] extends [StateHolder[K]] ? K : never 
            : never;
    }[keyof StateHolder]
    export function registerUpdateCommand<T extends WorldObject>(
        fn: UpdateFn<T>,
        commandName: string,
        jsonToArgs: (json: any) => Array<any>,
        stateKey: StateMapKey<T>,
    ) {
        registry.set(
            commandName,
            async (world: World, actor: Participant, objectId: string, argsJSON: string) => {
                const objMap = world.state[stateKey] as unknown as Immutable.Map<string, RecordOf<T>>
                const initialObj = objMap.get(objectId)
                if (!initialObj) {
                    throw new Error(`${objectId} not found`)
                }
                const args = jsonToArgs(JSON.parse(argsJSON))
                const result = worldObjectUpdate(world, actor, initialObj, fn, args);
                world.state = world.state.update(stateKey, m => m.set(objectId, result))
                return objectId
            }
        )
    }

    export function registerCreateCommand<T extends WorldObject>(
        fn: CreateFn<T>,
        commandName: string,
        jsonToArgs: (json: any) => Array<any>,
        stateKey: StateMapKey<T>,
    ) {
        registry.set(
            commandName,
            async (world: World, actor: Participant, objectId: string, argsJSON: string) => {
                const args = jsonToArgs(JSON.parse(argsJSON))
                const result = await worldObjectCreate(world, actor, fn, args);
                world.state = world.state.update(stateKey, m => m.set(result.uuid, result))
                return result.uuid
            }
        )
    }

    export function registerDeleteCommand<T extends WorldObject>(
        fn: DeleteFn,
        commandName: string,
        jsonToArgs: (json: any) => Array<any>,
        stateKey: StateMapKey<T>,
    ) {
        registry.set(
            commandName,
            async (world: World, actor: Participant, objectId: string, argsJSON: string) => {
                const objMap = world.state[stateKey] as unknown as Immutable.Map<string, RecordOf<T>>
                const obj = objMap.get(objectId)
                if (!obj) {
                    throw new Error(`${objectId} not found`)
                }
                const args = jsonToArgs(JSON.parse(argsJSON))
                await worldObjectDelete(world, actor, obj, fn, args);
                world.state = world.state.update(stateKey, m => m.delete(objectId))
                return objectId
            }
        )
    }

    export type Payload = {
        command: string;
        actOnId: string;
        args: string;
    }

    export async function execute(world: World, authenticatedAs: Participant, json: string): Promise<string> {
        const payload = JSON.parse(json) as Payload
        const commandFn = registry.get(payload.command)
        if (!commandFn) {
            throw new Error(`${payload.command} not registered`)
        }
        if (payload.args === '') {
            payload.args = "{}"
        }
        try {
            const id = await commandFn(world, authenticatedAs, payload.actOnId, payload.args)
            return JSON.stringify({
                result: "success",
                id: id,
            })
        } catch (e) {
            console.log(e)
            return JSON.stringify({result: "error", error: e})
        }
    }
}
