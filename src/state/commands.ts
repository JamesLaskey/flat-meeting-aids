import type { RecordOf } from "immutable";
import type { Participant } from "../immutable/participants";
import { worldObjectCreate, worldObjectDelete, worldObjectUpdate, type CreateFn, type DeleteFn, type UpdateFn } from "./state";
import type { World, WorldObject } from "./world";
import Immutable from "immutable";

export namespace Commands {
    let registry = new Map<string, (world: World, actor: Participant, objectId: string, argsJSON: string) => Promise<object>>()
    registry.set(
        "sync_state",
        async (world: World, actor: Participant, objectId: string, argsJSON: string) => {
            return {data: world.state.toJSON()}
        }
    )

    export function registerUpdateCommand<T extends WorldObject>(
        fn: UpdateFn<T>,
        commandName: string,
        jsonToArgs: (json: any) => Array<any>,
        stateKey: string,
    ) {
        registry.set(
            commandName,
            async (world: World, actor: Participant, objectId: string, argsJSON: string) => {
                const objMap = world.state.get(stateKey) as Immutable.Map<string, RecordOf<T>>
                const initialObj = objMap.get(objectId)
                if (!initialObj) {
                    throw new Error(`${objectId} not found`)
                }
                const args = jsonToArgs(JSON.parse(argsJSON))
                const result = await worldObjectUpdate(world, actor, initialObj, fn, args);
                world.state = world.state.set(stateKey, objMap?.set(objectId, result) ?? Immutable.Map())
                return {id: objectId}
            }
        )
    }

    export function registerCreateCommand<T extends WorldObject>(
        fn: CreateFn<T>,
        commandName: string,
        jsonToArgs: (json: any) => Array<any>,
        stateKey: string,
    ) {
        registry.set(
            commandName,
            async (world: World, actor: Participant, objectId: string, argsJSON: string) => {
                const args = jsonToArgs(JSON.parse(argsJSON))
                const result = await worldObjectCreate(world, actor, fn, args);
                world.state = world.state.set(stateKey, world.state.get(stateKey)?.set(result.uuid, result) ?? Immutable.Map())
                return {id: result.uuid}
            }
        )
    }

    export function registerDeleteCommand<T extends WorldObject>(
        fn: DeleteFn<T>,
        commandName: string,
        jsonToArgs: (json: any) => Array<any>,
        stateKey: string,
    ) {
        registry.set(
            commandName,
            async (world: World, actor: Participant, objectId: string, argsJSON: string) => {
                const objMap = world.state.get(stateKey) as Immutable.Map<string, RecordOf<T>>
                const obj = objMap.get(objectId)
                if (!obj) {
                    throw new Error(`${objectId} not found`)
                }
                const args = jsonToArgs(JSON.parse(argsJSON))
                await worldObjectDelete(world, actor, obj, fn, args);
                world.state = world.state.set(stateKey, objMap.delete(objectId))
                return {id: objectId}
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
            const obj = await commandFn(world, authenticatedAs, payload.actOnId, payload.args)
            return JSON.stringify({
                result: "success",
                command: payload.command,
                ...obj,
            })
        } catch (e) {
            console.log(e)
            return JSON.stringify({result: "error", error: e})
        }
    }
}
