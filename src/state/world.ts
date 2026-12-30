import { Temporal } from "@js-temporal/polyfill";
import { Map, type RecordOf } from "immutable";
import { Record, List, Set } from 'immutable';
import type { AccessSystem } from "./access";
import type { PersistenceStore } from "./backup";
import type { Participant, ParticipantId } from "../immutable/participants";

export type UpdateFnResult<T extends Object> = [RecordOf<T>, RecordOf<WorldUpdates>] 
export function updateResultAsResult<T extends Object>(res: UpdateFnResult<T>): [RecordOf<T>, RecordOf<WorldUpdates>] {
    return res as [RecordOf<T>, RecordOf<WorldUpdates>]
}
export interface WorldObject {
    uuid: string;
    stateKey: string;
}

export interface StateContainerSerialization<T extends WorldObject> {
    stateKey: string;
    toRecord(obj: any): RecordOf<T>;
}

export type StateContainer<T extends WorldObject> = Map<string, RecordOf<T>>;

export interface Signal {
    command: string,
    id: string,
    argsJSON: string,
    actAs: ParticipantId,
}
const signalDefaults: Signal = {
    command: "",
    id: "",
    argsJSON: "{}",
    actAs: "",
}
export const makeSignal: Record.Factory<Signal> = Record(signalDefaults)

export interface Schedule {
    uuid: string,
    advanceEvery: Temporal.Duration;
    startingPoint: Temporal.Instant;
    signal: RecordOf<Signal>;
}
const scheduleDefaults: Schedule = {
    uuid: "nouuidset",
    advanceEvery: Temporal.Duration.from({days: 7}),
    startingPoint: Temporal.Instant.fromEpochMilliseconds(100),
    signal: makeSignal(),
}
export const makeSchedule: Record.Factory<Schedule> = Record(scheduleDefaults)

export type TimerUUID = string
export type NotificationAction = "none" | "closeDiscussion" | "voteNow" | "warning"
export type NotificationResult = {
    message: String;
    action: NotificationAction;
}
const notificationResultDefaults: NotificationResult = {message: "", action: "none"}
export const makeNotificationResult: Record.Factory<NotificationResult> = Record(notificationResultDefaults)

export type TimeNotification = {
    uuid: TimerUUID;
    stateKey: string;
    start: Temporal.Instant | undefined;
    duration: Temporal.Duration;
    result: NotificationResult;
}
const timeNotificationDefaults: TimeNotification = {
    uuid: "nouuidset",
    stateKey: "timers",
    start: undefined,
    duration: Temporal.Duration.from({minutes: 1}),
    result: notificationResultDefaults
}
export const makeTimeNotification: Record.Factory<TimeNotification> = Record(timeNotificationDefaults)

export type WorldUpdates = {
    startTimers: List<RecordOf<TimeNotification>>;
    endTimers: Set<TimerUUID>;
    signals: List<RecordOf<Signal>>;
    setSchedules: Set<Schedule>;
    deleteSchedules: Set<string>;
}
const worldUpdateDefaults: WorldUpdates = {
    startTimers: List(),
    endTimers: Set(),
    signals: List(),
    setSchedules: Set(),
    deleteSchedules: Set(),
}
export const makeWorldUpdates: Record.Factory<WorldUpdates> = Record(worldUpdateDefaults)

export function noOpDelete<T extends WorldObject>(_: RecordOf<T>): RecordOf<WorldUpdates> {
    return makeWorldUpdates()
}

export interface Broadcast {
    send(json: string): Promise<void>;
}

export interface Logger {
    log(msg: string): void;
}

export interface WorldUpdateObserver {
    onRequest(fn: any, actor: Participant): boolean
    onCreate(obj: WorldObject, json: string): Promise<void>
    onUpdate(obj: WorldObject, json: string): Promise<void>
    onDelete(obj: WorldObject): Promise<void>
}

export class AccessObserver implements WorldUpdateObserver {
    access: AccessSystem
    constructor(access: AccessSystem) {
        this.access = access
    }
    onRequest(fn: any, actor: Participant): boolean {
        return this.access.check(actor, fn)
    }
    async onCreate(obj: WorldObject, json: string): Promise<void> {
    }
    async onUpdate(obj: WorldObject, json: string): Promise<void> {
    }
    async onDelete(obj: WorldObject): Promise<void> {
    }
}

export class StorageObserver implements WorldUpdateObserver {
    storage: PersistenceStore
    constructor(storage: PersistenceStore) {
        this.storage = storage
    }
    onRequest(fn: any, actor: Participant): boolean {
        return true
    }
    onCreate(obj: WorldObject, json: string): Promise<void> {
        return this.storage.save(obj.uuid, obj.stateKey, json)
    }
    onUpdate(obj: WorldObject, json: string): Promise<void> {
        return this.storage.save(obj.uuid, obj.stateKey, json)
    }
    onDelete(obj: WorldObject): Promise<void> {
        return this.storage.delete(obj.uuid)
    }
}

export class BroadcastObserver implements WorldUpdateObserver {
    broadcaster: Broadcast
    constructor(broadcaster: Broadcast) {
        this.broadcaster = broadcaster
    }
    onRequest(fn: any, actor: Participant): boolean {
        return true
    }
    onCreate(obj: WorldObject, json: string): Promise<void> {
        return this.broadcaster.send(JSON.stringify({operation: "create", id: obj.uuid, stateKey: obj.stateKey, obj: obj}))
    }
    onUpdate(obj: WorldObject, json: string): Promise<void> {
        return this.broadcaster.send(JSON.stringify({operation: "update", id: obj.uuid, stateKey: obj.stateKey, obj: obj}))
    }
    onDelete(obj: WorldObject): Promise<void> {
        return this.broadcaster.send(JSON.stringify({operation: "delete", id: obj.uuid, stateKey: obj.stateKey}))
    }
}

export class LoggerObserver implements WorldUpdateObserver {
    logger: Logger
    constructor(logger: Logger) {
        this.logger = logger
    }
    onRequest(fn: any, actor: Participant): boolean {
        this.logger.log(`${actor.uuid} running command ${fn}`)
        return true
    }
    async onCreate(obj: WorldObject, json: string): Promise<void> {
        this.logger.log(`${obj.uuid} created`)
    }
    async onUpdate(obj: WorldObject, json: string): Promise<void> {
        this.logger.log(`${obj.uuid} updated`)
    }
    async onDelete(obj: WorldObject): Promise<void> {
        this.logger.log(`${obj.uuid} deleted`)
    }
}

export interface World {
    state: Map<string, StateContainer<any>>;
    observers: Array<WorldUpdateObserver>;

    applyUpdate(updates: RecordOf<WorldUpdates>): void;
}

export abstract class BaseWorld implements World {
    constructor(
        observers: Array<WorldUpdateObserver>,
        supportedSerializers: List<StateContainerSerialization<any>>
    ) {
        this.observers = observers
        this.serializers = supportedSerializers
    }
    state: Map<string, StateContainer<any>> = Map()
    observers: Array<WorldUpdateObserver>
    serializers: List<StateContainerSerialization<any>>

    setStateFromJSONObject(stateJSON: any) {
        var state = Map<string, StateContainer<any>>().asMutable()
        for (const serializer of this.serializers) {
            const stateEntries = stateJSON[serializer.stateKey] ?? {}
            var stateElement = Map<string, RecordOf<any>>().asMutable()
            for (const key in stateEntries) {
                const element = stateEntries[key];
                stateElement = stateElement.set(key, serializer.toRecord(element))
            }
            state = state.set(serializer.stateKey, stateElement.asImmutable())
        }
        this.state = state.asImmutable()
    }

    abstract applyUpdate(updates: RecordOf<WorldUpdates>): void
}
