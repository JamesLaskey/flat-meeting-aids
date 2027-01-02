import type { RecordOf } from "immutable";
import { participantSerializer, type Participant, type ParticipantId } from "../immutable/participants";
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

    export async function execute(world: World, authenticatedAs: Participant, payload: Payload): Promise<string> {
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

    export async function onData(world: World, authenticator: Authenticator, actorId: string, payload: Payload): Promise<string> {
        const actAs = authenticator.resolveToParticipant(world, actorId)
        if (!actAs) {
            return JSON.stringify({result: "error", error: "not authenticated"})
        }
        if (payload.command === "participant_claim") {
            try {
                authenticator.claimParticipant(payload.actOnId, actorId)
                return JSON.stringify({ result: "success", command: payload.command })
            } catch (e) {
                return JSON.stringify({ result: "error", error: e })
            }
        }
        if (payload.command === "participant_unclaim") {
            authenticator.unclaimParticipant(actorId)
            return JSON.stringify({result: "success", command: payload.command})
        }
        return execute(world, actAs, payload)
    }

    export class Authenticator {
        idToParticipant = new Map<string, ParticipantId>()
        claimParticipant(participantId: ParticipantId, id: string) {
            if (this.idToParticipant.has(id)) {
                throw new Error(`already have a claim, unclaim first`)
            }
            if (this.idToParticipant.values().find(p => p === participantId)) {
                throw new Error(`${participantId} already claimed, unclaim first`)
            }
            this.idToParticipant.set(id, participantId)
        }

        unclaimParticipant(id: string) {
            this.idToParticipant.delete(id)
        }

        resolveToParticipant(world: World, id: string): Participant | undefined {
            const participantId = this.idToParticipant.get(id)
            if (!participantId) {
                return undefined
            }
            return world.state.get(participantSerializer.stateKey)?.get(participantId) as Participant | undefined
        }
    }
}
