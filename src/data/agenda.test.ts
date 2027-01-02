import { expect, test } from 'vitest'
import { Agenda } from './agenda'
import { List, Set } from 'immutable'
import { Temporal } from '@js-temporal/polyfill'
import { createParticipant } from './participants'

test("agenda_createAgenda_orderRespectsPriorities", () => {
    const mustItem = Agenda.makeItem({
        uuid: "uuid1",
        priority: "mustInclude",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const urgentItem = Agenda.makeItem({
        uuid: "uuid2",
        priority: "urgent",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const normalItem = Agenda.makeItem({
        uuid: "uuid3",
        priority: "normal",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const ifTimeItem = Agenda.makeItem({
        uuid: "uuid4",
        priority: "ifTimeAvailable",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })

    const agenda = Agenda.createAgenda("uuid5", Set([ifTimeItem, urgentItem, normalItem, mustItem]), Temporal.Duration.from({hours: 2}))

    expect(agenda).toEqual(Agenda.makeAgenda({
        uuid: "uuid5",
        desiredItems: List([mustItem, urgentItem, normalItem, ifTimeItem])
    }))
})

test("agenda_createAgenda_dropLowPriorityIfBeyondBudget", () => {
    const mustItem = Agenda.makeItem({
        uuid: "uuid1",
        priority: "mustInclude",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const urgentItem = Agenda.makeItem({
        uuid: "uuid2",
        priority: "urgent",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const normalItem = Agenda.makeItem({
        uuid: "uuid3",
        priority: "normal",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const ifTimeItem = Agenda.makeItem({
        uuid: "uuid4",
        priority: "ifTimeAvailable",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })

    const agenda = Agenda.createAgenda(
        "uuid5", 
        Set([ifTimeItem, urgentItem, normalItem, mustItem]), 
        Temporal.Duration.from({minutes: 10})
    )

    expect(agenda).toEqual(Agenda.makeAgenda({
        uuid: "uuid5",
        desiredItems: List([mustItem, urgentItem])
    }))
})


test("agenda_createAgenda_orderBasedOnVotes", () => {
    const alice = createParticipant("alice", [])
    const beatrice = createParticipant("beatrice", [])
    const candice = createParticipant("candice", [])
    const mustItem = Agenda.makeItem({
        uuid: "uuid1",
        priority: "mustInclude",
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const urgentItem = Agenda.makeItem({
        uuid: "uuid2",
        priority: "urgent",
        upVotes: Set([alice.uuid]),
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const urgentItem2 = Agenda.makeItem({
        uuid: "uuid3",
        priority: "urgent",
        upVotes: Set([alice.uuid, beatrice.uuid]),
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })
    const urgentItem3 = Agenda.makeItem({
        uuid: "uuid3",
        priority: "urgent",
        upVotes: Set([candice.uuid]),
        expectedDuration: Temporal.Duration.from({minutes: 5}),
    })

    const agenda = Agenda.createAgenda(
        "uuid5", 
        Set([urgentItem, mustItem, urgentItem2, urgentItem3]), 
        Temporal.Duration.from({minutes: 20})
    )

    expect(agenda).toEqual(Agenda.makeAgenda({
        uuid: "uuid5",
        desiredItems: List([mustItem, urgentItem2, urgentItem, urgentItem3])
    }))
})