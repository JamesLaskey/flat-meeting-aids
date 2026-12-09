import { expect, test } from 'vitest'
import { FakeAccessSystem, FakeBroadcast, FakePersistenceStore, FakeWorld } from './testhelpers'
import { worldObjectUpdate } from './state'
import { createParticipant } from '../participants'
import { Timekeeping } from '../immutable/timekeeping'
import { Temporal } from '@js-temporal/polyfill'
import { makeTimeNotification } from '../state/world'
import { List } from 'immutable'
import { isError } from 'es-toolkit'
import { Voting } from '../immutable/voting'

test("update_startmeetingtimersuccess_allSideEffects", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const fakePersist = new FakePersistenceStore()
    const fakeAccess = new FakeAccessSystem()
    const fakeBroadcast = new FakeBroadcast()
    const testWorld = new FakeWorld(fakeAccess, fakePersist, fakeBroadcast)
    const alice = createParticipant("Alice", [])
    const meetingTimerChain = Timekeeping.MeetingTimerChain.create(
        "uuid100",
        Temporal.Duration.from({minutes: 45}),
        List([makeTimeNotification({uuid: "uuid1"})]),
        List([makeTimeNotification({uuid: "uuid2"}), makeTimeNotification({uuid: "uuid3"})]),
    )

    const result = worldObjectUpdate(testWorld, alice, meetingTimerChain, Timekeeping.MeetingTimerChain.start)
    
    expect(isError(result)).toBe(false)
    const expectedResult = Timekeeping.MeetingTimerChain.factory({
        uuid: "uuid100",
        notifications: List([makeTimeNotification({uuid: "uuid2", start: now}), makeTimeNotification({uuid: "uuid3", start: now})]),
        itemTimers: List([makeTimeNotification({uuid: "uuid1"})]),
        currentItemTimer: makeTimeNotification({uuid: "uuid1", start: now}),
        intendedDuration: Temporal.Duration.from({minutes: 45}),
        runningBudget: Temporal.Duration.from({minutes: 44}),
    })
    expect(result).toEqual(expectedResult)
    expect(fakeBroadcast.broadcast).toEqual(JSON.stringify({operation: "update", id: "uuid100", obj: expectedResult}))
    expect(fakePersist.saved).toEqual(["uuid100", JSON.stringify(expectedResult.toJSON())])
})

test("update_addSecretBallot", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const fakePersist = new FakePersistenceStore()
    const fakeAccess = new FakeAccessSystem()
    const fakeBroadcast = new FakeBroadcast()
    const testWorld = new FakeWorld(fakeAccess, fakePersist, fakeBroadcast)
    const alice = createParticipant("Alice", [])
    alice.id = "aliceId"
    const salter = {
        getSalt() { return "salt" }
    }
    const election = Voting.createElection(
        "uuid1", 
        "majority", 
        List([
            {uuid: "uuid10", displayName: "option1"},
            {uuid: "uuid11", displayName: "option2"},
        ]), 
        true, 
        salter
    )

    const result = worldObjectUpdate(testWorld, alice, election, Voting.castVote, ["uuid100", List(["uuid11"])])
    
    expect(isError(result)).toBe(false)
    const expectedResult = Voting.electionFactory({
        uuid: "uuid1",
        ballots: List([
            {
                uuid: "uuid100",
                voter: { secretId: "RntK8y1h-d-HOGhg_ZEbhXa-Zq4fIyjdP_n7IBSep7I" },
                selectionIds: List(["uuid11"])
            }
        ]),
        options: List([
            {uuid: "uuid10", displayName: "option1"},
            {uuid: "uuid11", displayName: "option2"},
        ]),
        status: "open",
        areBallotsSecret: true,
        type: "majority",
        salter: salter,
    })
    expect(result).toEqual(expectedResult)
    expect(fakeBroadcast.broadcast).toEqual(JSON.stringify({operation: "update", id: "uuid1", obj: expectedResult}))
    expect(fakePersist.saved).toEqual(["uuid1", JSON.stringify(expectedResult.toJSON())])
})