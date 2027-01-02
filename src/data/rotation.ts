import { Set, List, Record, type RecordOf } from 'immutable';
import { makeSchedule, makeSignal, makeWorldUpdates, noOpDelete, type Schedule, type Signal, type StateContainerSerialization, type UpdateFnResult, type WorldUpdates } from '../state/world';
import type { ParticipantId } from './participants';
import { Temporal } from '@js-temporal/polyfill';
import { Commands } from '../state/commands';

export namespace Rotation { 
    const stateKey = "rotations"
    export type Rotation = {
        uuid: string;
        stateKey: string;
        members: List<ParticipantId>;
        upNext: ParticipantId;
        current: ParticipantId;
        lastRotation: Temporal.Instant;
        schedule: string | undefined;
        onActiveSignal: RecordOf<Signal> | undefined;
        onInActiveSignal: RecordOf<Signal> | undefined;
    }
    const rotationDefaults: Rotation = {
        uuid: 'nouuidset',
        stateKey: stateKey,
        members: List(),
        upNext: '',
        current: '',
        lastRotation: Temporal.Instant.fromEpochMilliseconds(100),
        schedule: undefined,
        onActiveSignal: undefined,
        onInActiveSignal: undefined
    }
    export const rotationFactory: Record.Factory<Rotation> = Record(rotationDefaults)

    export const serializer: StateContainerSerialization<Rotation> = {
            stateKey: stateKey,
            toRecord: function (obj: any): RecordOf<Rotation> {
                return rotationFactory({
                    ...obj,
                    members: List(obj.members),
                    lastRotation: Temporal.Instant.from(obj.lastRotation),
                    onActiveSignal: obj.onActiveSignal ? makeSignal(obj.onActiveSignal) : undefined,
                    onInActiveSignal: obj.onInActiveSignal ? makeSignal(obj.onInActiveSignal) : undefined,
                })
            }
        }

    export function createRotation(
        uuid: string = crypto.randomUUID(),
        members: List<ParticipantId>,
        onActive?: RecordOf<Signal> | undefined,
        onInActive?: RecordOf<Signal> | undefined,
    ): RecordOf<Rotation> {
        const upNext = members.first() ?? ''
        const current = members.last() ?? ''
        return rotationFactory({
            uuid: uuid,
            members: members,
            upNext: upNext,
            current: current,
            lastRotation: Temporal.Now.instant(),
            onActiveSignal: onActive,
            onInActiveSignal: onInActive,
        })
    }
    Commands.registerCreateCommand(
        createRotation,
        "rotation_create",
        json => [
            crypto.randomUUID(),
            List(json.members),
            json.onActive ? makeSignal(json.onActive) : undefined,
            json.onInActive ? makeSignal(json.onInActive) : undefined,
        ],
        stateKey
    )

    export function deleteRotation(rot: RecordOf<Rotation>): RecordOf<WorldUpdates> {
        return makeWorldUpdates({
            deleteSchedules: rot.schedule ? Set([rot.schedule]) : Set()
        })
    }
    Commands.registerDeleteCommand(
        deleteRotation,
        "rotation_delete",
        json => [],
        stateKey
    )

    export function advance(rotation: RecordOf<Rotation>): UpdateFnResult<Rotation> {
        const worldUpdates = makeWorldUpdates({
            signals: List([
                rotation.onInActiveSignal?.set('argsJSON', JSON.stringify({active: rotation.current})),
                rotation.onActiveSignal?.set('argsJSON', JSON.stringify({active: rotation.upNext})),
            ]).filter(s => s !== undefined)
        })
        const current = rotation.upNext
        const upNext = rotation.members.get((rotation.members.findIndex(m => m === rotation.upNext) + 1) % rotation.members.size)
        if (!upNext) {
            throw new Error(`could not get next participant after ${current} in rotation ${rotation.uuid}`)
        }
        return [rotation.merge({
            current: current,
            upNext: upNext,
            lastRotation: Temporal.Now.instant(),
        }), worldUpdates]
    }
    Commands.registerUpdateCommand(
        advance,
        "rotation_advance",
        json => [],
        stateKey,
    )

    export function updateMembers(rotation: RecordOf<Rotation>, newMembers: List<ParticipantId>, upNext: ParticipantId): UpdateFnResult<Rotation> {
        if (!newMembers.contains(upNext)) {
            throw new Error(`${upNext} not a member of ${newMembers}`)
        }
        var newRot = rotation.merge({
            members: newMembers,
            upNext: upNext,
        })
        if (!newMembers.contains(rotation.current)) {
            return advance(newRot)
        }
        return [newRot, makeWorldUpdates()]
    }
    Commands.registerUpdateCommand(
        updateMembers,
        "rotation_updateMembers",
        json => [
            List(json.newMembers),
            json.upNext,
        ],
        stateKey,
    )

    export function setSchedule(rotation: RecordOf<Rotation>, schedule: RecordOf<Schedule>): UpdateFnResult<Rotation> {
        return [
            rotation.set('schedule', schedule.uuid),
            makeWorldUpdates({
                setSchedules: Set([schedule])    
            })
        ]
    }
    Commands.registerUpdateCommand(
        setSchedule,
        "rotation_setSchedule",
        json => [
            makeSchedule({...json.schedule, signal: makeSignal(json.schedule.signal)})
        ],
        stateKey,
    )
}