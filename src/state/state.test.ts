import { expect, test } from 'vitest'
import { FakeAccessSystem, FakeBroadcast, FakePersistenceStore, FakeWorld } from './testhelpers'
import { worldObjectUpdate } from './state'
import { createParticipant } from '../data/participants'
import { Timekeeping } from '../data/timekeeping'
import { Temporal } from '@js-temporal/polyfill'
import { makeTimeNotification } from '../state/world'
import { List } from 'immutable'
import { isError } from 'es-toolkit'
import { Voting } from '../data/voting'

test("update_startmeetingtimersuccess_allSideEffects", async () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const fakePersist = new FakePersistenceStore()
    const fakeAccess = new FakeAccessSystem()
    const fakeBroadcast = new FakeBroadcast()
    const testWorld = new FakeWorld(fakeAccess, fakePersist, fakeBroadcast)
    const alice = createParticipant("Alice", [])
    const meetingTimerChain = Timekeeping.Meeting.create(
        "uuid100",
        Temporal.Duration.from({minutes: 45}),
        List([makeTimeNotification({uuid: "uuid1"})]),
        List([makeTimeNotification({uuid: "uuid2"}), makeTimeNotification({uuid: "uuid3"})]),
    )

    const result = await worldObjectUpdate(testWorld, alice, meetingTimerChain, Timekeeping.Meeting.start)
    
    expect(isError(result)).toBe(false)
    const expectedResult = Timekeeping.Meeting.factory({
        uuid: "uuid100",
        notifications: List([makeTimeNotification({uuid: "uuid2", start: now}), makeTimeNotification({uuid: "uuid3", start: now})]),
        itemTimers: List([makeTimeNotification({uuid: "uuid1"})]),
        currentItemTimer: makeTimeNotification({uuid: "uuid1", start: now}),
        intendedDuration: Temporal.Duration.from({minutes: 45}),
        runningBudget: Temporal.Duration.from({minutes: 44}),
    })
    expect(result).toEqual(expectedResult)
    expect(fakeBroadcast.broadcast).toEqual(JSON.stringify({operation: "update", id: "uuid100", stateKey: "meetingChains", obj: expectedResult}))
    expect(fakePersist.saved).toEqual(["uuid100", JSON.stringify(expectedResult.toJSON())])
})

test("update_addSecretBallot", async () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const fakePersist = new FakePersistenceStore()
    const fakeAccess = new FakeAccessSystem()
    const fakeBroadcast = new FakeBroadcast()
    const testWorld = new FakeWorld(fakeAccess, fakePersist, fakeBroadcast)
    const alice = createParticipant("Alice", []).set("uuid", "aliceId")
    const salter = {
        getSalt() { return "salt" }
    }
    const election = Voting.createElection(
        "uuid1", 
        "majority",
        "topic",
        List([
            Voting.electionOptionFactory({uuid: "uuid10", displayName: "option1"}),
            Voting.electionOptionFactory({uuid: "uuid11", displayName: "option2"}),
        ]), 
        true, 
        salter
    )

    const result = await worldObjectUpdate(testWorld, alice, election, Voting.castVote, ["uuid100", List(["uuid11"])])
    
    expect(isError(result)).toBe(false)
    const expectedResult = Voting.electionFactory({
        uuid: "uuid1",
        ballots: List([
            Voting.ballotFactory({
                uuid: "uuid100",
                voter: { secretId: "RntK8y1h-d-HOGhg_ZEbhXa-Zq4fIyjdP_n7IBSep7I" },
                selectionIds: List(["uuid11"])
            })
        ]),
        topic: "topic",
        options: List([
            Voting.electionOptionFactory({uuid: "uuid10", displayName: "option1"}),
            Voting.electionOptionFactory({uuid: "uuid11", displayName: "option2"}),
        ]),
        status: "open",
        areBallotsSecret: true,
        type: "majority",
        salter: salter,
    })
    expect(result).toEqual(expectedResult)
    expect(fakeBroadcast.broadcast).toEqual(JSON.stringify({operation: "update", id: "uuid1", stateKey: "elections", obj: expectedResult}))
    expect(fakePersist.saved).toEqual(["uuid1", JSON.stringify(expectedResult.toJSON())])
})