import type { RecordOf } from "immutable"
import type { UpdateFnResult, World, WorldObject, WorldUpdates } from "../state/world"
import type { Participant } from "../immutable/participants"

export type UpdateFn<T extends WorldObject> = (i: RecordOf<T>, ...args: Array<any>) => UpdateFnResult<T>
export type CreateFn<T extends WorldObject> = (...args: Array<any>) => RecordOf<T>
export type DeleteFn<T extends WorldObject> = (i: RecordOf<T>, ...args: Array<any>) => RecordOf<WorldUpdates>

export async function worldObjectUpdate<T extends WorldObject>(
    world: World,
    actor: Participant,
    obj: RecordOf<T>,
    updateFn: UpdateFn<T>,
    args: Array<any> = []
): Promise<RecordOf<T>> {
    const onRequestFalse = world.observers.map(o => o.onRequest(updateFn, actor)).find(b => b === false)
    if (onRequestFalse) {
        throw new Error(`${actor} not allowed to call ${updateFn}`)
    }
    args.push(actor)
    const [resultObj, updates] = updateFn(obj, ...args)
    world.applyUpdate(updates)
    const json = JSON.stringify(resultObj.toJSON())
    await Promise.all(world.observers.map(o => o.onUpdate(resultObj, json)))
    return resultObj
}

export async function worldObjectCreate<T extends WorldObject>(
    world: World,
    actor: Participant,
    createFn: CreateFn<T>,
    args: Array<any> = [],
): Promise<RecordOf<T>> {
    const onRequestFalse = world.observers.map(o => o.onRequest(createFn, actor)).find(b => b === false)
    if (onRequestFalse) {
        throw new Error(`${actor} not allowed to call ${createFn}`)
    }
    args.push(actor)
    const resultObj = createFn(...args)
    const json = JSON.stringify(resultObj.toJSON())
    await Promise.all(world.observers.map(o => o.onCreate(resultObj, json)))
    return resultObj
}

export async function worldObjectDelete<T extends WorldObject>(
    world: World,
    actor: Participant,
    obj: RecordOf<T>,
    deleteFn: DeleteFn<T>,
    args: Array<any> = [],
): Promise<void> {
    const onRequestFalse = world.observers.map(o => o.onRequest(deleteFn, actor)).find(b => b === false)
    if (onRequestFalse) {
        throw new Error(`${actor} not allowed to call ${deleteFn}`)
    }
    args.push(actor)
    const updates = deleteFn(obj, ...args)
    world.applyUpdate(updates)
    await Promise.all(world.observers.map(o => o.onDelete(obj)))
}