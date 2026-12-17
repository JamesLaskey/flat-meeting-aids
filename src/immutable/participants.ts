import { Record, type RecordOf } from "immutable"
import { Access } from "../state/access"
import type { StateContainerSerialization } from "../state/world"

// Identifier which maps to a set of privileges
export type Role = string
export type ParticipantId = string
const stateKey = "participants"

export interface Participant {
    uuid: ParticipantId,
    stateKey: string,
    displayName: string,
}
const participantDefaults: Participant = {
    uuid: "nouuidset",
    stateKey: stateKey,
    displayName: ""
}
const participantFactory: Record.Factory<Participant> = Record(participantDefaults)

export const participantSerializer: StateContainerSerialization<Participant> = {
    stateKey: stateKey,
    toRecord: function (obj: any): RecordOf<Participant> {
        return participantFactory(obj)
    }
}

export function createParticipant(name: string, roles: Array<Role> = []): RecordOf<Participant> {
    const p = participantFactory({
        uuid: crypto.randomUUID(),
        displayName: name,
    })
    Access.addParticipant(p)
    roles.forEach((r) => {
        Access.giveRole(p, r)
    })
    return p
}