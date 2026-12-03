import type { Map, RecordOf } from "immutable"
import type { TimeNotification, UpdateFnResult, World, WorldObject } from "../state/world"
import type { Participant } from "../participants"
import { isError } from "es-toolkit"
import type { Voting } from "../immutable/voting"

type Result<T> = T | Error

export type updateFn<T extends Object> = (i: RecordOf<T>, ...args: Array<any>) => UpdateFnResult<T>

export function worldUpdate<T extends WorldObject>(
    world: World,
    actor: Participant,
    obj: RecordOf<T>,
    updateFn: updateFn<T>,
    args: Array<any> = []): Result<RecordOf<T>> {
    if (!world.access.check(actor, updateFn)) {
        return new Error("${actor} not allowed to call ${updateFn}")
    }
    args.push(actor)
    const resultOrErr = updateFn(obj, ...args)
    if (isError(resultOrErr)) {
        return resultOrErr
    }
    const [resultObj, updates] = resultOrErr
    const worldUpdateErr = world.applyUpdate(updates)
    if (worldUpdateErr) {
        return worldUpdateErr
    }
    const json = JSON.stringify(resultObj.toJSON())
    const storeErr = world.storage.save(resultObj.uuid, json)
    if (isError(storeErr)) {
        return storeErr
    }
    const broadcastErr = world.broadcast.send(resultObj.uuid, json)
    if (isError(broadcastErr)) {
        return broadcastErr
    }
    return resultObj
}