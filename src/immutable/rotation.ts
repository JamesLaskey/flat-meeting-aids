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
        previous: ParticipantId;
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
        previous: '',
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
        const previous = members.last() ?? ''
        return rotationFactory({
            uuid: uuid,
            members: members,
            upNext: upNext,
            previous: previous,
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
        const previous = rotation.upNext
        const upNext = rotation.members.get((rotation.members.findIndex(m => m === rotation.upNext) + 1) % rotation.members.size)
        if (!upNext) {
            throw new Error(`could not get next participant after ${previous} in rotation ${rotation.uuid}`)
        }
        return [rotation.merge({
            previous: previous,
            upNext: upNext,
            lastRotation: Temporal.Now.instant(),
        }), worldUpdates]
    }
}