import { expect, test } from 'vitest'
import { Commands } from './commands'
import { FakeAccessSystem, FakeBroadcast, FakePersistenceStore, FakeWorld } from './testhelpers'
import { createParticipant } from '../participants'
import {} from '../immutable/voting'

test("command_createElection_uuidsDifferent", () => {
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
    const resultJSON1 = Commands.execute(testWorld, alice, JSON.stringify(payload))
    const [id1, json1] = fakePersist.saved
    const resultJSON2 = Commands.execute(testWorld, alice, JSON.stringify(payload))
    const [id2, json2] = fakePersist.saved

    const result1 = JSON.parse(resultJSON1)
    const result2 = JSON.parse(resultJSON2)
    expect(result1.result).toBe("success")
    expect(result2.result).toBe("success")
    expect(id1 === id2).toBe(false)
})