import { Temporal } from "@js-temporal/polyfill";
import { Map, type RecordOf } from "immutable";
import { Record, List, Set } from 'immutable';
import type { AccessSystem } from "./access";
import type { PersistenceStore } from "./backup";
import type { Voting } from "../immutable/voting";
import type { ParticipantId } from "../immutable/participants";
import type { Timekeeping } from "../immutable/timekeeping";
import type { Discussion } from "../immutable/discussion";
import type { Rotation } from "../immutable/rotation";
import type { Agenda } from "../immutable/agenda";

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
    args: Map<string, any>,
    actAs: ParticipantId,
}
const signalDefaults: Signal = {
    command: "",
    id: "",
    args: Map(),
    actAs: "",
}
export const makeSignal: Record.Factory<Signal> = Record(signalDefaults)

export interface Schedule {
    uuid: string,
    advanceEvery: Temporal.Duration;
    startingPoint: Temporal.Instant;
    signal: RecordOf<Signal>;
}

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
}
const worldUpdateDefaults: WorldUpdates = {
    startTimers: List(),
    endTimers: Set(),
    signals: List(),
    setSchedules: Set(),
}
export const makeWorldUpdates: Record.Factory<WorldUpdates> = Record(worldUpdateDefaults)

export function noOpDelete<T extends WorldObject>(_: RecordOf<T>): RecordOf<WorldUpdates> {
    return makeWorldUpdates()
}

export interface Broadcast {
    send(json: string): void;
}

export interface Logger {
    log(msg: string): void;
}

export interface World {
    state: Map<string, StateContainer<any>>;
    access: AccessSystem;
    storage: PersistenceStore;
    broadcast: Broadcast;
    logger: Logger;

    applyUpdate(updates: RecordOf<WorldUpdates>): void;
}
