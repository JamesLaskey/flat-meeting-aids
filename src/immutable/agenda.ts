import { Temporal } from "@js-temporal/polyfill"
import { List, Set, Record } from "immutable"
import type { Voting } from "./voting"
import type { ParticipantId } from "../participants"

export namespace Agenda {
    interface Decision {
        decision: List<string>,
        method: DecisionMethod,
    }
    type DecisionMethod = "consensus" | Voting.ElectionType
    type Priority = "mustInclude" | "urgent" | "normal" | "ifTimeAvailable"

    interface Item {
        uuid: string,
        proposedOn: Temporal.Instant,
        proposedBy: string,
        upVotes: Set<ParticipantId>,
        priority: Priority,
        expectedDuration: Temporal.Duration,
        goal: string | Decision,
        timesDiscussed: List<Temporal.Instant>,
        title: string,
        contentId: string | undefined,
    }
    const itemDefaults: Item = {
        uuid: "nouuidset",
        proposedOn: Temporal.Instant.fromEpochMilliseconds(0),
        proposedBy: "",
        upVotes: Set(),
        priority: "normal",
        goal: "discussion",
        expectedDuration: Temporal.Duration.from({ minutes: 15 }),
        title: "",
        timesDiscussed: List(),
        contentId: undefined,
    }
    export const makeItem: Record.Factory<Item> = Record(itemDefaults) 

    interface Agenda {
        currentItemIndex: number;
        desiredItems: List<Item>;
        extraItems: List<Item>;
    }
    const agendaDefaults: Agenda = {
        currentItemIndex: 0,
        desiredItems: List(),
        extraItems: List(),
    }
    export const makeAgenda: Record.Factory<Agenda> = Record(agendaDefaults)
}