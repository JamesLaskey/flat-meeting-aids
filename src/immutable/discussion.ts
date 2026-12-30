import { Temporal } from '@js-temporal/polyfill';
import type { Participant, ParticipantId } from './participants';
import { List, Map, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, noOpDelete, type StateContainerSerialization, type UpdateFnResult } from '../state/world';
import { json } from 'zod';
import { Commands } from '../state/commands';

export namespace Discussion {
    const stateKey = 'discussions'
    type SpeakerMetadata = {
        timeSpentTalking: Temporal.Duration;
        timesJoined: number;
    }
    type Topic = {
        uuid: string;
        initiator: ParticipantId;
        description: string;
        queue: List<ParticipantId>;
        motionsToTable: List<ParticipantId>;
    }
    const topicDefaults: Topic = {
        uuid: 'nouuidset',
        initiator: '',
        description: '',
        queue: List(),
        motionsToTable: List(),
    }
    const makeTopic: Record.Factory<Topic> = Record(topicDefaults)
    export function createTopic(initiator: ParticipantId, description: string = "", uuid: string = crypto.randomUUID()): RecordOf<Topic> {
        return makeTopic({
            uuid: uuid,
            initiator: initiator,
            description: description,
            queue: List([initiator]),
        })
    }
    export type DiscussionQueue = {
        uuid: string;
        stateKey: string;
        allParticipants: Map<ParticipantId, SpeakerMetadata>;
        topics: List<RecordOf<Topic>>;
        speaker?: { speaker: ParticipantId, startTime: Temporal.Instant };
    }
    const discussionQueueDefaults: DiscussionQueue = {
        uuid: 'nouuidset',
        stateKey: stateKey,
        allParticipants: Map(),
        topics: List(),
        speaker: undefined,
    }
    export const makeDiscussionQueue: Record.Factory<DiscussionQueue> = Record(discussionQueueDefaults)

    export const serializer: StateContainerSerialization<DiscussionQueue> = {
        stateKey: stateKey,
        toRecord: function (obj: any): RecordOf<DiscussionQueue> {
            return makeDiscussionQueue({
                ...obj,
                allParticipants: Map(obj.allParticipants),
                topics: List(obj.topics.map((t: any) => makeTopic({
                    ...t, 
                    queue: List(t.queue),
                    motionsToTable: List(t.motionsToTable),
                }))),
                speaker: obj.speaker ? {speaker: obj.speaker.speaker, startTime: Temporal.Instant.from(obj.speaker.startTime)} : undefined
            })
        }
    }

    export function createDiscussion(
        uuid: string = crypto.randomUUID(), 
    ): RecordOf<DiscussionQueue> {
        return makeDiscussionQueue({
            uuid: uuid,
        })
    }
    Commands.registerCreateCommand(
        createDiscussion,
        "discussion_create",
        json => [
            crypto.randomUUID()
        ],
        stateKey
    )
    Commands.registerDeleteCommand(
        noOpDelete,
        "discussion_delete",
        json => [],
        stateKey
    )

    export function raiseTopic(queue: RecordOf<DiscussionQueue>, topic: RecordOf<Topic>): UpdateFnResult<DiscussionQueue> {
        return [
            queue.update('topics', tl => tl.push(topic)),
            makeWorldUpdates(),
        ]
    }
    Commands.registerUpdateCommand(
        raiseTopic,
        "discussion_raiseTopic",
        json => [
            makeTopic({
                uuid: crypto.randomUUID(),
                initiator: json.initiator,
                description: json.description ?? ""
            })
        ],
        stateKey
    )

    export function voteToTableTopic(queue: RecordOf<DiscussionQueue>, topicId: string, voter: Participant): UpdateFnResult<DiscussionQueue> {
        return [
            queue.update('topics', tl => {
                const index = tl.findIndex(t => t.uuid === topicId)
                if (index < 0) {
                    throw new Error(`${topicId} topicId not found in queue with id ${queue.uuid}`)
                }
                return tl.set(index, tl.get(index)!.update('motionsToTable', m => m.push(voter.uuid)))
            }),
            makeWorldUpdates()
        ]
    }
    Commands.registerUpdateCommand(
        voteToTableTopic,
        "discussion_voteToTableTopic",
        json => [
            json.topicId,
        ],
        stateKey
    )

    export function closeTopic(queue: RecordOf<DiscussionQueue>, topicId: string): UpdateFnResult<DiscussionQueue> {
        if (queue.topics.first()?.uuid === topicId) {
            queue = queue.set('topics', queue.topics.rest())
            return advance(queue)
        }
        return [
            queue.update('topics', tl => tl.filter(t => t.uuid !== topicId)),
            makeWorldUpdates()
        ]
    }
    Commands.registerUpdateCommand(
        closeTopic,
        "discussion_closeTopic",
        json => [
            json.topicId
        ],
        stateKey
    )

    export function raiseHandForTopic(queue: RecordOf<DiscussionQueue>, topicId: string, handRaiser: ParticipantId): UpdateFnResult<DiscussionQueue> {
        return [
            queue.update('topics', tl => {
                const index = tl.findIndex(t => t.uuid === topicId)
                if (index < 0) {
                    throw new Error(`${topicId} topicId not found in queue with id ${queue.uuid}`)
                }
                return tl.set(index, tl.get(index)?.update('queue', q => q.push(handRaiser)) ?? makeTopic())
            }),
            makeWorldUpdates(),
        ]
    }
    Commands.registerUpdateCommand(
        raiseHandForTopic,
        "discussion_raiseHandForTopic",
        json => [
            json.topicId,
            json.handRaiser
        ],
        stateKey
    )

    export function lowerHand(queue: RecordOf<DiscussionQueue>, topicId: string, handRaiser: ParticipantId): UpdateFnResult<DiscussionQueue> {
        return [
            queue.update('topics', tl => {
                const topicIndex = tl.findIndex(t => t.uuid === topicId)
                if (topicIndex < 0) {
                    throw new Error(`${topicId} topicId not found in queue with id ${queue.uuid}`)
                }
                const topic = tl.get(topicIndex)
                const filteredTopic = topic?.update('queue', q => q.filter(pId => pId !== handRaiser)) ?? makeTopic()
                if (filteredTopic.queue.isEmpty()) {
                    return tl.remove(topicIndex)
                }
                return tl.set(topicIndex, filteredTopic)
            }),
            makeWorldUpdates(),
        ]
    }
    Commands.registerUpdateCommand(
        lowerHand,
        "discussion_lowerHand",
        json => [
            json.topicId,
            json.handRaiser
        ],
        stateKey
    )

    export function advance(queue: RecordOf<DiscussionQueue>): UpdateFnResult<DiscussionQueue> {
        if (queue.topics.isEmpty()) {
            return [queue.set('speaker', undefined), makeWorldUpdates()]
        }
        var topic = queue.topics.first()!
        const speaker = topic.queue.first()
        if (!speaker) {
            throw new Error(`${topic.uuid} topic did not have a speaker`)
        }
        topic = topic.set('queue', topic.queue.rest())
        var topicsList = queue.topics
        if (topic.queue.isEmpty()) {
            topicsList = topicsList.rest()
        } else {
            topicsList = topicsList.set(0, topic)
        }
        return [
            queue.withMutations(dq => {
                if (queue.speaker) {
                    let speakerMetadata = dq.allParticipants.get(queue.speaker.speaker) ?? 
                        { timesJoined: 0, timeSpentTalking: Temporal.Duration.from({ seconds: 0 }) }
                    speakerMetadata.timesJoined += 1
                    speakerMetadata.timeSpentTalking = speakerMetadata.timeSpentTalking.add(
                        Temporal.Now.instant().since(queue.speaker.startTime))
                    dq.set('allParticipants', dq.allParticipants.set(queue.speaker.speaker, speakerMetadata))
                }
                dq.set('speaker', {speaker: speaker, startTime: Temporal.Now.instant()})
                dq.set('topics', topicsList)
            }),
            makeWorldUpdates(),
        ]
    }
    Commands.registerUpdateCommand(
        advance,
        "discussion_advance",
        json => [],
        stateKey
    )
}