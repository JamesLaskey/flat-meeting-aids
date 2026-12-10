import { Temporal } from "@js-temporal/polyfill"
import { List, Set, Record, type RecordOf, OrderedSet } from "immutable"
import type { Voting } from "./voting"
import type { ParticipantId } from "../participants"

export namespace Agenda {
    interface Decision {
        decision: List<string>,
        method: DecisionMethod,
    }
    type DecisionMethod = "consensus" | Voting.ElectionType
    type Priority = "mustInclude" | "urgent" | "normal" | "ifTimeAvailable"

    type Item = {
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

    export type Agenda = {
        uuid: string;
        stateKey: string;
        currentItemIndex: number;
        desiredItems: List<Item>;
    }
    const agendaDefaults: Agenda = {
        uuid: "nouuidset",
        stateKey: "agendas",
        currentItemIndex: 0,
        desiredItems: List(),
    }
    export const makeAgenda: Record.Factory<Agenda> = Record(agendaDefaults)

    export function createAgenda(
        uuid: string = crypto.randomUUID(), 
        items: Set<Item>, 
        desiredDuration: Temporal.Duration,
    ): RecordOf<Agenda> {
        const itemsByPriority = items.groupBy(i => i.priority)
        var includeItems: List<Item> = List()
        var budgetLeft = desiredDuration
        function addWhileBudgetRemains(items: OrderedSet<Item>) {
            includeItems = includeItems.concat(items.takeWhile(i => {
                budgetLeft = budgetLeft.subtract(i.expectedDuration)
                return budgetLeft.sign >= 0
            }))
        }
        addWhileBudgetRemains(itemsByPriority.get("mustInclude")?.sort((a, b) => b.upVotes.size - a.upVotes.size) ?? OrderedSet())
        addWhileBudgetRemains(itemsByPriority.get("urgent")?.sort((a, b) => b.upVotes.size - a.upVotes.size) ?? OrderedSet())
        addWhileBudgetRemains(itemsByPriority.get("normal")?.sort((a, b) => b.upVotes.size - a.upVotes.size) ?? OrderedSet())
        addWhileBudgetRemains(itemsByPriority.get("ifTimeAvailable")?.sort((a, b) => b.upVotes.size - a.upVotes.size) ?? OrderedSet())
        return makeAgenda({
            uuid: uuid,
            desiredItems: includeItems,
        })
    }
}