import { expect, test } from 'vitest'
import { makeSignal, makeWorldUpdates, updateResultAsResult } from '../state/world'
import { Temporal } from '@js-temporal/polyfill'
import { List, Map } from 'immutable'
import { isError } from 'es-toolkit'
import { createParticipant } from '../participants'
import { Rotation } from './rotation'

test("rotation_createRotation", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const alice = createParticipant("alice", [])
    const beatrice = createParticipant("beatrice", [])
    const candice = createParticipant("candice", [])

    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice.id, beatrice.id, candice.id])
    )

    expect(rotation).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([alice.id, beatrice.id, candice.id]),
        upNext: alice.id,
        current: candice.id,
        lastRotation: now,
    }))
})

test("rotation_advance_noSignals", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    const later = Temporal.Instant.fromEpochMilliseconds(100)
    Temporal.Now.instant = () => now 
    const alice = createParticipant("alice", [])
    const beatrice = createParticipant("beatrice", [])
    const candice = createParticipant("candice", [])
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice.id, beatrice.id, candice.id]),
    )
    Temporal.Now.instant = () => later

    const result = Rotation.advance(rotation)

    expect(isError(result)).toBe(false)
    const [rotResult, updates] = updateResultAsResult(result)
    expect(rotResult).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([alice.id, beatrice.id, candice.id]),
        upNext: beatrice.id,
        current: alice.id,
        lastRotation: later,
    }))
    expect(updates).toEqual(makeWorldUpdates())
})

test("rotation_advance_signals", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    const later = Temporal.Instant.fromEpochMilliseconds(100)
    Temporal.Now.instant = () => now 
    const alice = createParticipant("alice", [])
    const beatrice = createParticipant("beatrice", [])
    const candice = createParticipant("candice", [])
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice.id, beatrice.id, candice.id]),
        undefined,
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice.id,
        }),
        makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice.id,
        })
    )
    Temporal.Now.instant = () => later

    const result = Rotation.advance(rotation)

    expect(isError(result)).toBe(false)
    const [rotResult, updates] = updateResultAsResult(result)
    expect(rotResult).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([alice.id, beatrice.id, candice.id]),
        upNext: beatrice.id,
        current: alice.id,
        lastRotation: later,
        onActiveSignal: makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice.id,
        }),
        onInActiveSignal: makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice.id,
        }),
    }))
    expect(updates).toEqual(makeWorldUpdates({
        signals: List([makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map([['active', candice.id]]),
            actAs: alice.id,
        }),
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map([['active', alice.id]]),
            actAs: alice.id,
        })])
    }))
})

test("rotation_changeMembership_currentActiveInNewMembership", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    const later = Temporal.Instant.fromEpochMilliseconds(100)
    Temporal.Now.instant = () => now 
    const alice = createParticipant("alice", [])
    const beatrice = createParticipant("beatrice", [])
    const candice = createParticipant("candice", [])
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice.id, beatrice.id, candice.id]),
        undefined,
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice.id,
        }),
        makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice.id,
        })
    )
    Temporal.Now.instant = () => later

    const result = Rotation.updateMembers(rotation, List([candice.id, beatrice.id]), beatrice.id)

    expect(isError(result)).toBe(false)
    const [rotResult, updates] = updateResultAsResult(result)
    expect(rotResult).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([candice.id, beatrice.id]),
        upNext: beatrice.id,
        current: candice.id,
        lastRotation: now,
        onActiveSignal: makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice.id,
        }),
        onInActiveSignal: makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice.id,
        })
    }))
    expect(updates).toEqual(makeWorldUpdates())
})

test("rotation_changeMembership_currentActiveNotInNewMembership", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    const later = Temporal.Instant.fromEpochMilliseconds(100)
    Temporal.Now.instant = () => now 
    const alice = createParticipant("alice", [])
    const beatrice = createParticipant("beatrice", [])
    const candice = createParticipant("candice", [])
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice.id, beatrice.id, candice.id]),
        undefined,
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice.id,
        }),
        makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice.id,
        })
    )
    Temporal.Now.instant = () => later

    const result = Rotation.updateMembers(rotation, List([alice.id, beatrice.id]), beatrice.id)

    expect(isError(result)).toBe(false)
    const [rotResult, updates] = updateResultAsResult(result)
    expect(rotResult).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([alice.id, beatrice.id]),
        upNext: alice.id,
        current: beatrice.id,
        lastRotation: later,
        onActiveSignal: makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice.id,
        }),
        onInActiveSignal: makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice.id,
        })
    }))
    expect(updates).toEqual(makeWorldUpdates({
        signals: List([makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map([['active', candice.id]]),
            actAs: alice.id,
        }),
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map([['active', beatrice.id]]),
            actAs: alice.id,
        })])
    }))
})