import type { RecordOf } from "immutable"
import type { UpdateFnResult, World, WorldObject } from "../state/world"
import type { Participant } from "../participants"

export type UpdateFn<T extends Object> = (i: RecordOf<T>, ...args: Array<any>) => UpdateFnResult<T>
export type CreateFn<T extends Object> = (...args: Array<any>) => UpdateFnResult<T>
export type DeleteFn<T extends Object> = (...args: Array<any>) => UpdateFnResult<T>

export function worldObjectUpdate<T extends WorldObject>(
    world: World,
    actor: Participant,
    obj: RecordOf<T>,
    updateFn: UpdateFn<T>,
    args: Array<any> = []
): RecordOf<T> {
    if (!world.access.check(actor, updateFn)) {
        throw new Error(`${actor} not allowed to call ${updateFn}`)
    }
    args.push(actor)
    const [resultObj, updates] = updateFn(obj, ...args)
    world.applyUpdate(updates)
    const json = JSON.stringify(resultObj.toJSON())
    world.storage.save(resultObj.uuid, json)
    world.broadcast.send(JSON.stringify({operation: "update", id: resultObj.uuid, obj: resultObj}))
    return resultObj
}

export function worldObjectCreate<T extends WorldObject>(
    world: World,
    actor: Participant,
    createFn: CreateFn<T>,
    args: Array<any> = [],
): RecordOf<T> {
    if (!world.access.check(actor, createFn)) {
        throw new Error(`${actor} not allowed to call create`)
    }
    args.push(actor)
    const [resultObj, updates] = createFn(...args)
    world.applyUpdate(updates)
    const json = JSON.stringify(resultObj.toJSON())
    world.storage.save(resultObj.uuid, json)
    world.broadcast.send(JSON.stringify({operation: "create", id: resultObj.uuid, obj: resultObj}))
    return resultObj
}

export function worldObjectDelete<T extends WorldObject>(
    world: World,
    actor: Participant,
    obj: RecordOf<T>,
    deleteFn: DeleteFn<T>,
    args: Array<any> = [],
): void {
    if (!world.access.check(actor, deleteFn)) {
        throw new Error(`${actor} not allowed to call delete on ${obj.uuid}`)
    }
    args.push(actor)
    const [_, updates] = deleteFn(...args)
    world.applyUpdate(updates)
    world.storage.delete(obj.uuid)
    world.broadcast.send(JSON.stringify({operation: "delete", id: obj.uuid}))
}