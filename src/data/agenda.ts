import { Temporal } from "@js-temporal/polyfill"
import { Map, List, Set, Record, type RecordOf, OrderedSet } from "immutable"
import type { Voting } from "./voting"
import type { ParticipantId } from "./participants"
import { noOpDelete, type StateContainerSerialization } from "../state/world"
import { Commands } from "../state/commands"

export namespace Agenda {
    const stateKey = "agendas"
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
        additionalMetadata: Map<string, string>,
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
        additionalMetadata: Map(),
    }
    export const makeItem: Record.Factory<Item> = Record(itemDefaults)
    function itemFromJSONObject(obj: any): RecordOf<Item> {
        return makeItem({
            ...obj,
            proposedOn: Temporal.Instant.from(obj.proposedOn),
            upVotes: Set(obj.upVotes),
            expectedDuration: Temporal.Duration.from(obj.expectedDuration),
            timesDiscussed: List(obj.timesDiscussed.map((o: any) => Temporal.Instant.from(o))),
            additionalMetadata: Map(obj.additionalMetadata),
        })
    }

    export type Agenda = {
        uuid: string;
        stateKey: string;
        currentItemIndex: number;
        desiredItems: List<RecordOf<Item>>;
    }
    const agendaDefaults: Agenda = {
        uuid: "nouuidset",
        stateKey: stateKey,
        currentItemIndex: 0,
        desiredItems: List(),
    }
    export const makeAgenda: Record.Factory<Agenda> = Record(agendaDefaults)

    export const serializer: StateContainerSerialization<Agenda> = {
        stateKey: stateKey,
        toRecord: function (obj: any): RecordOf<Agenda> {
            return makeAgenda({
                ...obj,
                desiredItems: List(obj.desiredItems.map(itemFromJSONObject))
            })
        }
    }

    export function createAgenda(
        uuid: string = crypto.randomUUID(), 
        items: Set<RecordOf<Item>>, 
        desiredDuration: Temporal.Duration,
    ): RecordOf<Agenda> {
        const itemsByPriority = items.groupBy(i => i.priority)
        var includeItems: List<RecordOf<Item>> = List()
        var budgetLeft = desiredDuration
        function addWhileBudgetRemains(items: OrderedSet<RecordOf<Item>>) {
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
    Commands.registerCreateCommand(
        createAgenda,
        "agenda_create",
        json => [
            Set(json.items.map(itemFromJSONObject)),
            Temporal.Duration.from(json.desiredDuration)
        ],
        stateKey
    )
    Commands.registerDeleteCommand(
        noOpDelete,
        "agenda_delete",
        json => [],
        stateKey,
    )
}