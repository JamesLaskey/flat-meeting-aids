import { Temporal } from '@js-temporal/polyfill';
import type { Participant, ParticipantId } from '../participants';
import { List, Map, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, type UpdateFnResult } from '../state/world';

export namespace Discussion {
    type SpeakerMetadata = {
        timeSpentTalking: Temporal.Duration;
        timesJoined: number;
    }
    type Topic = {
        uuid: string;
        initiator: ParticipantId;
        description: string;
        queue: List<ParticipantId>;
    }
    const topicDefaults: Topic = {
        uuid: 'nouuidset',
        initiator: '',
        description: '',
        queue: List()
    }
    const makeTopic: Record.Factory<Topic> = Record(topicDefaults)
    function createTopic(initiator: ParticipantId, description: string = "", uuid: string = crypto.randomUUID()): RecordOf<Topic> {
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
        stateKey: 'discussions',
        allParticipants: Map(),
        topics: List(),
    }
    export const makeDiscussionQueue: Record.Factory<DiscussionQueue> = Record(discussionQueueDefaults)

    function raiseTopic(queue: RecordOf<DiscussionQueue>, topic: RecordOf<Topic>): UpdateFnResult<DiscussionQueue> {
        return [
            queue.update('topics', tl => tl.push(topic)),
            makeWorldUpdates(),
        ]
    }

    function raiseHandForTopic(queue: RecordOf<DiscussionQueue>, topicId: string, handRaiser: ParticipantId): UpdateFnResult<DiscussionQueue> {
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

    function lowerHand(queue: RecordOf<DiscussionQueue>, topicId: string, handRaiser: ParticipantId): UpdateFnResult<DiscussionQueue> {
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

    function advance(queue: RecordOf<DiscussionQueue>): UpdateFnResult<DiscussionQueue> {
        if (queue.topics.isEmpty()) {
            return [queue, makeWorldUpdates()]
        }
        var topic = queue.topics.first()
        const speaker = topic?.queue.first()
        if (!speaker) {
            throw new Error(`${topic?.uuid} topic did not have a speaker`)
        }
        topic = topic?.set('queue', topic?.queue.rest())
        var topicsList = queue.topics
        if (topic?.queue.isEmpty()) {
            topicsList = topicsList.rest()
        }
        return [
            queue.withMutations(dq => {
                dq.set('speaker', {speaker: speaker, startTime: Temporal.Now.instant()})
                dq.set('topics', topicsList)
            }),
            makeWorldUpdates(),
        ]
    }
}