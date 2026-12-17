import { expect, test } from 'vitest'
import { makeSignal, makeWorldUpdates, updateResultAsResult } from '../state/world'
import { Temporal } from '@js-temporal/polyfill'
import { List, Map } from 'immutable'
import { isError } from 'es-toolkit'
import { createParticipant } from './participants'
import { Rotation } from './rotation'

const alice = "aliceId" 
const beatrice = "beatriceId" 
const candice = "candiceId"

test("rotation_createRotation", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    Temporal.Now.instant = () => now 
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice, beatrice, candice])
    )

    expect(rotation).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([alice, beatrice, candice]),
        upNext: alice,
        current: candice,
        lastRotation: now,
    }))
})

test("rotation_advance_noSignals", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    const later = Temporal.Instant.fromEpochMilliseconds(100)
    Temporal.Now.instant = () => now 
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice, beatrice, candice]),
    )
    Temporal.Now.instant = () => later

    const result = Rotation.advance(rotation)

    expect(isError(result)).toBe(false)
    const [rotResult, updates] = updateResultAsResult(result)
    expect(rotResult).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([alice, beatrice, candice]),
        upNext: beatrice,
        current: alice,
        lastRotation: later,
    }))
    expect(updates).toEqual(makeWorldUpdates())
})

test("rotation_advance_signals", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    const later = Temporal.Instant.fromEpochMilliseconds(100)
    Temporal.Now.instant = () => now 
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice, beatrice, candice]),
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice,
        }),
        makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice,
        })
    )
    Temporal.Now.instant = () => later

    const result = Rotation.advance(rotation)

    expect(isError(result)).toBe(false)
    const [rotResult, updates] = updateResultAsResult(result)
    expect(rotResult).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([alice, beatrice, candice]),
        upNext: beatrice,
        current: alice,
        lastRotation: later,
        onActiveSignal: makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice,
        }),
        onInActiveSignal: makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice,
        }),
    }))
    expect(updates).toEqual(makeWorldUpdates({
        signals: List([makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map([['active', candice]]),
            actAs: alice,
        }),
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map([['active', alice]]),
            actAs: alice,
        })])
    }))
})

test("rotation_changeMembership_currentActiveInNewMembership", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    const later = Temporal.Instant.fromEpochMilliseconds(100)
    Temporal.Now.instant = () => now 
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice, beatrice, candice]),
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice,
        }),
        makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice,
        })
    )
    Temporal.Now.instant = () => later

    const result = Rotation.updateMembers(rotation, List([candice, beatrice]), beatrice)

    expect(isError(result)).toBe(false)
    const [rotResult, updates] = updateResultAsResult(result)
    expect(rotResult).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([candice, beatrice]),
        upNext: beatrice,
        current: candice,
        lastRotation: now,
        onActiveSignal: makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice,
        }),
        onInActiveSignal: makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice,
        })
    }))
    expect(updates).toEqual(makeWorldUpdates())
})

test("rotation_changeMembership_currentActiveNotInNewMembership", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(10)
    const later = Temporal.Instant.fromEpochMilliseconds(100)
    Temporal.Now.instant = () => now 
    const rotation = Rotation.createRotation(
        "uuid1",
        List([alice, beatrice, candice]),
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice,
        }),
        makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice,
        })
    )
    Temporal.Now.instant = () => later

    const result = Rotation.updateMembers(rotation, List([alice, beatrice]), beatrice)

    expect(isError(result)).toBe(false)
    const [rotResult, updates] = updateResultAsResult(result)
    expect(rotResult).toEqual(Rotation.rotationFactory({
        uuid: "uuid1",
        members: List([alice, beatrice]),
        upNext: alice,
        current: beatrice,
        lastRotation: later,
        onActiveSignal: makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map(),
            actAs: alice,
        }),
        onInActiveSignal: makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map(),
            actAs: alice,
        })
    }))
    expect(updates).toEqual(makeWorldUpdates({
        signals: List([makeSignal({
            command: "com2",
            id: "uuidCom2",
            args: Map([['active', candice]]),
            actAs: alice,
        }),
        makeSignal({
            command: "com1",
            id: "uuidCom1",
            args: Map([['active', beatrice]]),
            actAs: alice,
        })])
    }))
})