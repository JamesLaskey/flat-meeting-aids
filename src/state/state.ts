import type { Map, RecordOf } from "immutable"
import type { TimeNotification, UpdateFnResult, World, WorldObject } from "../state/world"
import type { Participant } from "../participants"
import { isError } from "es-toolkit"
import type { Voting } from "../immutable/voting"

export type updateFn<T extends Object> = (i: RecordOf<T>, ...args: Array<any>) => UpdateFnResult<T>

export function worldUpdate<T extends WorldObject>(
    world: World,
    actor: Participant,
    obj: RecordOf<T>,
    updateFn: updateFn<T>,
    args: Array<any> = []): RecordOf<T> {
    if (!world.access.check(actor, updateFn)) {
        throw new Error("${actor} not allowed to call ${updateFn}")
    }
    args.push(actor)
    const [resultObj, updates] = updateFn(obj, ...args)
    world.applyUpdate(updates)
    const json = JSON.stringify(resultObj.toJSON())
    world.storage.save(resultObj.uuid, json)
    world.broadcast.send(resultObj.uuid, json)
    return resultObj
}