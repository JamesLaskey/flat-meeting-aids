import { expect, test } from 'vitest'
import { makeTimeNotification, makeWorldUpdates, updateResultAsResult } from '../state/world'
import { Voting } from './voting'
import { List } from 'immutable'
import { isError } from 'es-toolkit'
import { createParticipant } from '../participants'

test("voting_createElection", () => {
    const salter = {
        getSalt() { return "salt" }
    }

    const election = Voting.createElection("uuid1", "majority", List([{uuid: "uuid10", displayName: "option1"}]), false, salter)

    expect(election).toEqual(Voting.electionFactory({
        uuid: "uuid1",
        ballots: List(),
        options: List([{uuid: "uuid10", displayName: "option1"}]),
        status: "open",
        areBallotsSecret: false,
        type: "majority",
        salter: salter,
    }))
})

test("voting_addOption", () => {
    const salter = {
        getSalt() { return "salt" }
    }
    const election = Voting.createElection("uuid1", "majority", List([{uuid: "uuid10", displayName: "option1"}]), false, salter)

    const resultOrErr = Voting.addOption(election, {uuid: "uuid11", displayName: "option2"})

    expect(isError(resultOrErr)).toBe(false)
    const [result, updates] = updateResultAsResult(resultOrErr)
    expect(updates).toEqual(makeWorldUpdates())
    expect(result).toEqual(Voting.electionFactory({
        uuid: "uuid1",
        ballots: List(),
        options: List([
            {uuid: "uuid10", displayName: "option1"},
            {uuid: "uuid11", displayName: "option2"},
        ]),
        status: "open",
        areBallotsSecret: false,
        type: "majority",
        salter: salter,
    }))
})

test("voting_addBallot_secretIdSet", () => {
    const alice = createParticipant("alice", [])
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

    const [election2, w1] = updateResultAsResult(Voting.castVote(election, "uuid100", List(["uuid11"]), alice))

    expect(election2.ballots.first()).toEqual({
        uuid: "uuid100", 
        voter: {secretId: "RntK8y1h-d-HOGhg_ZEbhXa-Zq4fIyjdP_n7IBSep7I"},
        selectionIds: List(["uuid11"])
    })
})

test("voting_addBallot_cannotVoteTwice", () => {
    const alice = createParticipant("alice", [])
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
        false, 
        salter
    )

    const [election2, w1] = updateResultAsResult(Voting.castVote(election, "uuid100", List(["uuid11"]), alice))
    const resultOrErr = Voting.castVote(election2, "uuid101", List(["uuid10"]), alice)

    expect(isError(resultOrErr)).toBe(true)
})

test("voting_addBallot_cannotVoteForNonOption", () => {
    const alice = createParticipant("alice", [])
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
        false, 
        salter
    )

    const resultOrErr = Voting.castVote(election, "uuid101", List(["uuid13"]), alice)

    expect(isError(resultOrErr)).toBe(true)
})

test("voting_runElection_simpleMajority", () => {
    const alice = createParticipant("alice", [])
    const beatrice = createParticipant("beatrice", [])
    const candice = createParticipant("candice", [])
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
        false, 
        salter
    )

    const [election2, w1] = updateResultAsResult(Voting.castVote(election, "uuid100", List(["uuid11"]), alice))
    const [election3, w2] = updateResultAsResult(Voting.castVote(election2, "uuid101", List(["uuid10"]), beatrice))
    const [election4, w3] = updateResultAsResult(Voting.castVote(election3, "uuid102", List(["uuid10"]), candice))
    const resultOrErr = Voting.runElection(election4)

    expect(isError(resultOrErr)).toBe(false)
    const [result, updates] = updateResultAsResult(resultOrErr)
    expect(updates).toEqual(makeWorldUpdates())
    expect(result).toEqual(Voting.electionFactory({
        uuid: "uuid1",
        ballots: List([
            {uuid: "uuid100", voter: alice.id, selectionIds: List(["uuid11"])},
            {uuid: "uuid101", voter: beatrice.id, selectionIds: List(["uuid10"])},
            {uuid: "uuid102", voter: candice.id, selectionIds: List(["uuid10"])},
        ]),
        options: List([
            {uuid: "uuid10", displayName: "option1"},
            {uuid: "uuid11", displayName: "option2"},
        ]),
        status: List([{uuid: "uuid10", displayName: "option1"}]),
        areBallotsSecret: false,
        type: "majority",
        salter: salter,
    }))
})