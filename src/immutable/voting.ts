import { Temporal } from '@js-temporal/polyfill';
import { List, Set, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, type TimeNotification, type UpdateFnResult, type WorldUpdates } from '../state/world';
import type { Participant, ParticipantId } from '../participants';
import { random } from 'es-toolkit';
import { hash } from 'es-toolkit/util/hash';

namespace Voting {
    // This should not be shared from host to clients, whoever controls this can fake votes and uncover secret ballots
    // This also needs special handling to save somewhere
    export interface Salter {
        getSalt(): string
    }
    class DefaultSalter implements Salter {
        salt: string
        constructor() {
            this.salt = crypto.randomUUID()
        }
        getSalt(): string {
            return this.salt
        }
    }
    export type Voter = ParticipantId | {secretId: string}
    export type ElectionOption = {
        uuid: string;
        displayName: string;
    }
    type Ballot = {
        uuid: string;
        voter: Voter;
        selectionIds: List<string>;
    }

    type ElectionType = "rcv" | "optIn" | "optOut" | "majority"
    type ElectionStatus = "open" | List<ElectionOption>
    type Election = {
        uuid: string;
        ballots: List<Ballot>;
        options: List<ElectionOption>;
        status: ElectionStatus;
        type: ElectionType;
        areBallotsSecret: boolean;
        salter: Salter;
    }
    const electionDefaults: Election = {
        uuid: 'nouuidset',
        ballots: List(),
        options: List(),
        status: "open",
        areBallotsSecret: false,
        type: "majority",
        salter: new DefaultSalter(),
    }
    const rankedChoiceFactory: Record.Factory<Election> = Record(electionDefaults)

    export function createElection(
        uuid: string = crypto.randomUUID(), 
        type: ElectionType = "majority", 
        options: List<ElectionOption>, 
        areBallotsSecret: boolean = false,
        salter: Salter = new DefaultSalter(),
    ): RecordOf<Election> {
        return rankedChoiceFactory({
            uuid: uuid,
            options: options,
            type: type,
            areBallotsSecret: areBallotsSecret,
            salter: salter,
        })
    }

    export function castVote(
        election: RecordOf<Election>,
        uuid: string = crypto.randomUUID(),
        selectionIds: List<string>, 
        actor: Participant,
    ): UpdateFnResult<Election> {
        if (!selectionIds.isSubset(election.options.map((o) => o.uuid))) {
            return new Error(`${selectionIds} in vote not a subset of election options ${election.options}`)
        }
        const voter = (election.areBallotsSecret) ? {secretId: hash(actor.id + election.salter.getSalt())} : actor.id
        if (election.ballots.map((b) => b.voter).contains(voter)) {
            return new Error(`${actor} has already voted`)
        }
        const ballot = {
            uuid: uuid,
            voter: voter,
            selectionIds: selectionIds,
        }
        return [election.update('ballots', (bl) => bl.push(ballot)), makeWorldUpdates()]
    }
}
