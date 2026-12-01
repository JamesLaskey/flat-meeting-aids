import { expect, test } from 'vitest'
import { FakeAccessSystem, FakeBroadcast, FakePersistenceStore, FakeWorld } from './testhelpers'
import { worldUpdate } from './state'
import { createParticipant } from '../participants'
import { MeetingTimerChain } from '../immutable/timekeeping'
import { Temporal } from '@js-temporal/polyfill'
import { makeTimeNotification, makeWorldUpdates } from '../state/world'
import { List } from 'immutable'
import { isError } from 'es-toolkit'

test("update_startmeetingtimersuccess_allSideEffects", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const fakePersist = new FakePersistenceStore()
    const fakeAccess = new FakeAccessSystem()
    const fakeBroadcast = new FakeBroadcast()
    const testWorld = new FakeWorld(fakeAccess, fakePersist, fakeBroadcast)
    const alice = createParticipant("Alice", [])
    const meetingTimerChain = MeetingTimerChain.create(
        "uuid100",
        Temporal.Duration.from({minutes: 45}),
        List([makeTimeNotification({uuid: "uuid1"})]),
        List([makeTimeNotification({uuid: "uuid2"}), makeTimeNotification({uuid: "uuid3"})]),
    )

    const result = worldUpdate(testWorld, alice, meetingTimerChain, MeetingTimerChain.start)
    
    expect(isError(result)).toBe(false)
    const expectedResult = MeetingTimerChain.factory({
        uuid: "uuid100",
        notifications: List([makeTimeNotification({uuid: "uuid2", start: now}), makeTimeNotification({uuid: "uuid3", start: now})]),
        itemTimers: List([makeTimeNotification({uuid: "uuid1"})]),
        currentItemTimer: makeTimeNotification({uuid: "uuid1", start: now}),
        intendedDuration: Temporal.Duration.from({minutes: 45}),
        runningBudget: Temporal.Duration.from({minutes: 44}),
    })
    expect(result).toEqual(expectedResult)
    expect(fakeBroadcast.broadcast).toEqual(["uuid100", JSON.stringify(expectedResult.toJSON())])
    expect(fakePersist.saved).toEqual(["uuid100", JSON.stringify(expectedResult.toJSON())])
})