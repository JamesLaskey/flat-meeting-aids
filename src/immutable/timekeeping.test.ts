import { expect, test } from 'vitest'
import { Timekeeping } from './timekeeping'
import { Temporal } from '@js-temporal/polyfill'
import { List } from 'immutable'
import { makeTimeNotification, makeWorldUpdates, updateResultAsResult } from '../state/world'
import { isError } from 'es-toolkit'

test('MeetingTimerChain_start', () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const meetingTimerChain = Timekeeping.MeetingTimerChain.create(
        "uuid100",
        Temporal.Duration.from({minutes: 45}),
        List([makeTimeNotification({uuid: "uuid1"})]),
        List([makeTimeNotification({uuid: "uuid2"}), makeTimeNotification({uuid: "uuid3"})]),
    )

    const resultOrErr = Timekeeping.MeetingTimerChain.start(meetingTimerChain)

    expect(isError(resultOrErr)).toBe(false)
    const [result, updates] = updateResultAsResult(resultOrErr)
    expect(result).toEqual(Timekeeping.MeetingTimerChain.factory({
        uuid: "uuid100",
        notifications: List([makeTimeNotification({uuid: "uuid2", start: now}), makeTimeNotification({uuid: "uuid3", start: now})]),
        itemTimers: List([makeTimeNotification({uuid: "uuid1"})]),
        currentItemTimer: makeTimeNotification({uuid: "uuid1", start: now}),
        intendedDuration: Temporal.Duration.from({minutes: 45}),
        runningBudget: Temporal.Duration.from({minutes: 44}),
    }))
    expect(updates).toEqual(makeWorldUpdates({
        startTimers: List([makeTimeNotification({uuid: "uuid1", start: now}), makeTimeNotification({uuid: "uuid2", start: now}), makeTimeNotification({uuid: "uuid3", start: now})]),
    }))
})