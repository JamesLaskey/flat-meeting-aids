import { List, Set, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, type Schedule, type Signal, type UpdateFnResult, type WorldUpdates } from '../state/world';
import type { ParticipantId } from '../participants';
import { Temporal } from '@js-temporal/polyfill';

export namespace Rotation { 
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
        stateKey: 'rotations',
        members: List(),
        upNext: '',
        current: '',
        lastRotation: Temporal.Instant.fromEpochMilliseconds(100),
        schedule: undefined,
        onActiveSignal: undefined,
        onInActiveSignal: undefined
    }
    export const rotationFactory: Record.Factory<Rotation> = Record(rotationDefaults)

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

    export function advance(rotation: RecordOf<Rotation>): UpdateFnResult<Rotation> {
        const worldUpdates = makeWorldUpdates({
            signals: List([
                rotation.onInActiveSignal?.update('args', a => a.set('active', rotation.current)),
                rotation.onActiveSignal?.update('args', a => a.set('active', rotation.upNext)),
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

    export function setSchedule(rotation: RecordOf<Rotation>, schedule: RecordOf<Schedule>): UpdateFnResult<Rotation> {
        return [
            rotation.set('schedule', schedule.uuid),
            makeWorldUpdates({
                
            })
        ]
    }
}