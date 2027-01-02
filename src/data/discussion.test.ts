import { expect, test } from 'vitest'
import { createParticipant } from './participants'
import { Discussion } from './discussion'
import D = Discussion

const alice = createParticipant("Alice", []).uuid
const barb = createParticipant("Barbara", []).uuid
const clarissa = createParticipant("Clarissa", []).uuid
const dana = createParticipant("Dana", []).uuid
const elena = createParticipant("Elena", []).uuid

test("DiscussionQueue_raiseTopic_advanceIsTopicRaiser", () => {
    var dq = D.makeDiscussionQueue()

    var [dq, w] = D.raiseTopic(dq, D.createTopic(alice, undefined, "topic1id"))
    var [dq, w] = D.advance(dq)

    expect(dq.speaker?.speaker).toBe(alice)
})

test("DiscussionQueue_raiseTopic_proceedThroughTopics", () => {
    var dq = D.makeDiscussionQueue()

    var [dq, w] = D.raiseTopic(dq, D.createTopic(alice, undefined, "topic1id"))
    var [dq, w] = D.raiseTopic(dq, D.createTopic(clarissa, undefined, "topic1id"))
    var [dq, w] = D.raiseTopic(dq, D.createTopic(barb, undefined, "topic1id"))

    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(alice)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(clarissa)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(barb)
})

test("DiscussionQueue_raiseHand_advancesThroughQueue", () => {
    var dq = D.makeDiscussionQueue()

    var [dq, w] = D.raiseTopic(dq, D.createTopic(alice, undefined, "topic1id"))
    var [dq, w] = D.raiseHandForTopic(dq, "topic1id", barb)
    var [dq, w] = D.raiseHandForTopic(dq, "topic1id", clarissa)
    var [dq, w] = D.raiseHandForTopic(dq, "topic1id", dana)
    
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(alice)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(barb)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(clarissa)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(dana)
})

test("DiscussionQueue_addToTopic_goThroughEachTopicQueuesBeforeTopics", () => {
    var dq = D.makeDiscussionQueue()

    var [dq, w] = D.raiseTopic(dq, D.createTopic(alice, undefined, "topic1id"))
    var [dq, w] = D.raiseTopic(dq, D.createTopic(barb, undefined, "topic2id"))
    var [dq, w] = D.raiseHandForTopic(dq, "topic1id", clarissa)
    var [dq, w] = D.raiseHandForTopic(dq, "topic2id", clarissa)

    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(alice)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(clarissa)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(barb)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(clarissa)
})

test("DiscussionQueue_removeFromTopicQueue_notPartOfQueueIsNoOp", () => {
    var dq = D.makeDiscussionQueue()

    var [dq, w] = D.raiseTopic(dq, D.createTopic(alice, undefined, "topic1id"))
    var [dq, w] = D.raiseHandForTopic(dq, "topic1id", clarissa)
    var [dq, w] = D.lowerHand(dq, "topic1id", clarissa)

    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(alice)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker).toBeUndefined()
})

test("DiscussionQueue_removeFromTopicQueue_ifQueueEmptyTopicIsClosed", () => {
    var dq = D.makeDiscussionQueue()

    var [dq, w] = D.raiseTopic(dq, D.createTopic(alice, undefined, "topic1id"))
    var [dq, w] = D.raiseTopic(dq, D.createTopic(alice, undefined, "topic2id"))
    var [dq, w] = D.lowerHand(dq, "topic2id", alice)

    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(alice)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker).toBeUndefined()
})

test("DiscussionQueue_closeTopic_topicSkipped", () => {
        var dq = D.makeDiscussionQueue()

    var [dq, w] = D.raiseTopic(dq, D.createTopic(alice, undefined, "topic1id"))
    var [dq, w] = D.raiseTopic(dq, D.createTopic(barb, undefined, "topic2id"))
    var [dq, w] = D.raiseTopic(dq, D.createTopic(clarissa, undefined, "topic3id"))
    var [dq, w] = D.closeTopic(dq, "topic2id")

    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(alice)
    var [dq, w] = D.advance(dq)
    expect(dq.speaker?.speaker).toBe(clarissa)
})
