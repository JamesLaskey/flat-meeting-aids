import type { RecordOf } from "immutable"
import type { UpdateFnResult, World, WorldObject, WorldUpdates } from "../state/world"
import type { Participant } from "../immutable/participants"

export type UpdateFn<T extends Object> = (i: RecordOf<T>, ...args: Array<any>) => UpdateFnResult<T>
export type CreateFn<T extends Object> = (...args: Array<any>) => RecordOf<T>
export type DeleteFn = (...args: Array<any>) => RecordOf<WorldUpdates>

export async function worldObjectUpdate<T extends WorldObject>(
    world: World,
    actor: Participant,
    obj: RecordOf<T>,
    updateFn: UpdateFn<T>,
    args: Array<any> = []
): Promise<RecordOf<T>> {
    if (!world.access.check(actor, updateFn)) {
        throw new Error(`${actor} not allowed to call ${updateFn}`)
    }
    args.push(actor)
    const [resultObj, updates] = updateFn(obj, ...args)
    world.applyUpdate(updates)
    const json = JSON.stringify(resultObj.toJSON())
    await world.storage.save(resultObj.uuid, resultObj.stateKey, json)
    world.broadcast.send(JSON.stringify({operation: "update", id: resultObj.uuid, obj: resultObj}))
    return resultObj
}

export async function worldObjectCreate<T extends WorldObject>(
    world: World,
    actor: Participant,
    createFn: CreateFn<T>,
    args: Array<any> = [],
): Promise<RecordOf<T>> {
    if (!world.access.check(actor, createFn)) {
        throw new Error(`${actor} not allowed to call create`)
    }
    args.push(actor)
    const resultObj = createFn(...args)
    const json = JSON.stringify(resultObj.toJSON())
    await world.storage.save(resultObj.uuid, resultObj.stateKey, json)
    world.broadcast.send(JSON.stringify({operation: "create", id: resultObj.uuid, obj: resultObj}))
    return resultObj
}

export async function worldObjectDelete<T extends WorldObject>(
    world: World,
    actor: Participant,
    obj: RecordOf<T>,
    deleteFn: DeleteFn,
    args: Array<any> = [],
): Promise<void> {
    if (!world.access.check(actor, deleteFn)) {
        throw new Error(`${actor} not allowed to call delete on ${obj.uuid}`)
    }
    args.push(actor)
    const updates = deleteFn(obj, ...args)
    world.applyUpdate(updates)
    await world.storage.delete(obj.uuid)
    world.broadcast.send(JSON.stringify({operation: "delete", id: obj.uuid}))
}