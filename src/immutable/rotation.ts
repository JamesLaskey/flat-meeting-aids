import { List, Set, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, type UpdateFnResult, type WorldUpdates } from '../state/world';
import type { ParticipantId } from '../participants';
import { Temporal } from '@js-temporal/polyfill';

export namespace Rotation {
    interface Signal {
        command: string,
        id: string,
        argsJSON: string,
    }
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
        onActiveSignal: undefined,
        onInActiveSignal: undefined
    }
    export const rotationFactory: Record.Factory<Rotation> = Record(rotationDefaults)

    export function createRotation(
        uuid: string = crypto.randomUUID(),
        members: List<ParticipantId>,
        schedule: Schedule | undefined = undefined,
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
            onActiveSignal: onActive,
            onInActiveSignal: onInActive,
        })
    }
}