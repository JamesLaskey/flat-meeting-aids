import { expect, test } from 'vitest'
import { Commands } from './commands'
import { FakeAccessSystem, FakeBroadcast, FakePersistenceStore, FakeWorld } from './testhelpers'
import { createParticipant } from '../immutable/participants'
import { Voting } from '../immutable/voting'

test("command_createElection_uuidsDifferent", async () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const fakePersist = new FakePersistenceStore()
    const fakeAccess = new FakeAccessSystem()
    const fakeBroadcast = new FakeBroadcast()
    const testWorld = new FakeWorld(fakeAccess, fakePersist, fakeBroadcast)
    const alice = createParticipant("Alice", [])

    const payload: Commands.Payload = {
        command: 'election_create',
        actOnId: '',
        args: JSON.stringify({
            options: [{uuid: "uuid1", displayName: "option1"}]
        })
    }
    const resultJSON1 = await Commands.execute(testWorld, alice, JSON.stringify(payload))
    const [id1, json1] = fakePersist.saved
    const resultJSON2 = await Commands.execute(testWorld, alice, JSON.stringify(payload))
    const [id2, json2] = fakePersist.saved

    const result1 = JSON.parse(resultJSON1)
    const result2 = JSON.parse(resultJSON2)
    expect(result1.result).toBe("success")
    expect(result2.result).toBe("success")
    expect(id1 === id2).toBe(false)
})

test("command_castVote_electionUpdates", async () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const fakePersist = new FakePersistenceStore()
    const fakeAccess = new FakeAccessSystem()
    const fakeBroadcast = new FakeBroadcast()
    const testWorld = new FakeWorld(fakeAccess, fakePersist, fakeBroadcast)
    const alice = createParticipant("Alice", [])
    const createPayload: Commands.Payload = {
        command: 'election_create',
        actOnId: '',
        args: JSON.stringify({
            options: [{uuid: "uuid1", displayName: "option1"}, {uuid: "uuid2", displayName: "option2"}]
        })
    }
    const createResultJSON = await Commands.execute(testWorld, alice, JSON.stringify(createPayload))
    const electionId = JSON.parse(createResultJSON).id

    const updatePayload: Commands.Payload = {
        command: 'election_castVote',
        actOnId: electionId,
        args: JSON.stringify({
            selectionIds: ["uuid1"]
        })
    }
    const voteResultJSON = await Commands.execute(testWorld, alice, JSON.stringify(updatePayload))
    const [savedId, saved] = fakePersist.saved

    expect(JSON.parse(voteResultJSON).result).toBe("success")
    expect(savedId).toEqual(electionId)
    const savedObj = JSON.parse(saved!)
    expect(savedObj.ballots[0].voter).toEqual(alice.uuid)
})

test("command_deleteElection_deleted", async () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const fakePersist = new FakePersistenceStore()
    const fakeAccess = new FakeAccessSystem()
    const fakeBroadcast = new FakeBroadcast()
    const testWorld = new FakeWorld(fakeAccess, fakePersist, fakeBroadcast)
    const alice = createParticipant("Alice", [])
    const createPayload: Commands.Payload = {
        command: 'election_create',
        actOnId: '',
        args: JSON.stringify({
            options: [{uuid: "uuid1", displayName: "option1"}, {uuid: "uuid2", displayName: "option2"}]
        })
    }
    const createResultJSON = await Commands.execute(testWorld, alice, JSON.stringify(createPayload))
    const electionId = JSON.parse(createResultJSON).id

    const updatePayload: Commands.Payload = {
        command: 'election_delete',
        actOnId: electionId,
        args: '',
    }
    const deleteResultJSON = await Commands.execute(testWorld, alice, JSON.stringify(updatePayload))
    const deletedId = fakePersist.deleted

    expect(JSON.parse(deleteResultJSON).result).toBe("success")
    expect(deletedId).toEqual(electionId)
    expect(testWorld.state.get("elections")?.isEmpty()).toBe(true)
})