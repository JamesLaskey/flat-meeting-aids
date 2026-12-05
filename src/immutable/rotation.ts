import { List, Set, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, type Signal, type UpdateFnResult, type WorldUpdates } from '../state/world';
import type { ParticipantId } from '../participants';
import { Temporal } from '@js-temporal/polyfill';

export namespace Rotation { 
    interface Schedule {
        advanceEvery: Temporal.Duration;
        startingPoint: Temporal.Instant;
    }
    export type Rotation = {
        uuid: string;
        members: List<ParticipantId>;
        upNext: ParticipantId;
        current: ParticipantId;
        lastRotation: Temporal.Instant;
        schedule: Schedule | undefined;
        signalActAs: ParticipantId | undefined;
        onActiveSignal: Signal | undefined;
        onInActiveSignal: Signal | undefined;
    }
    const rotationDefaults: Rotation = {
        uuid: 'nouuidset',
        members: List(),
        upNext: '',
        current: '',
        lastRotation: Temporal.Instant.fromEpochMilliseconds(100),
        schedule: undefined,
        signalActAs: undefined,
        onActiveSignal: undefined,
        onInActiveSignal: undefined
    }
    export const rotationFactory: Record.Factory<Rotation> = Record(rotationDefaults)

    export function createRotation(
        uuid: string = crypto.randomUUID(),
        members: List<ParticipantId>,
        schedule: Schedule | undefined = undefined,
        signalActAs: ParticipantId | undefined,
        onActive: Signal | undefined = undefined,
        onInActive: Signal | undefined = undefined,
    ): RecordOf<Rotation> {
        const upNext = members.first() ?? ''
        const current = members.last() ?? ''
        return rotationFactory({
            uuid: uuid,
            members: members,
            upNext: upNext,
            current: current,
            lastRotation: Temporal.Now.instant(),
            schedule: schedule,
            signalActAs: signalActAs,
            onActiveSignal: onActive,
            onInActiveSignal: onInActive,
        })
    }

    export function advance(rotation: RecordOf<Rotation>): UpdateFnResult<Rotation> {
        const worldUpdates = makeWorldUpdates({
            signals: List([
                rotation.onInActiveSignal,
                rotation.onActiveSignal,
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
}