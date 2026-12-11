import { List, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, noOpDelete, type UpdateFnResult } from '../state/world';
import type { Participant, ParticipantId } from '../participants';
import { hash } from 'es-toolkit/util/hash';
import { Commands } from '../state/commands';

export namespace Voting {
    // This should not be shared from host to clients, whoever controls this can fake votes and uncover secret ballots
    // This also needs special handling to save somewhere
    export interface Salter {
        getSalt(): string
    }
    export class DefaultSalter implements Salter {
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

    export type ElectionType = "rcv" | "optIn" | "optOut" | "majority"
    type ElectionStatus = "open" | List<ElectionOption>
    export type Election = {
        uuid: string;
        stateKey: string;
        ballots: List<Ballot>;
        options: List<ElectionOption>;
        status: ElectionStatus;
        type: ElectionType;
        areBallotsSecret: boolean;
        salter: Salter;
    }
    const electionDefaults: Election = {
        uuid: 'nouuidset',
        stateKey: 'elections',
        ballots: List(),
        options: List(),
        status: "open",
        areBallotsSecret: false,
        type: "majority",
        salter: new DefaultSalter(),
    }
    export const electionFactory: Record.Factory<Election> = Record(electionDefaults)

    export function createElection(
        uuid: string = crypto.randomUUID(), 
        type: ElectionType = "majority", 
        options: List<ElectionOption>, 
        areBallotsSecret: boolean = false,
        salter: Salter = new DefaultSalter(),
    ): RecordOf<Election> {
        return electionFactory({
            uuid: uuid,
            options: options,
            type: type,
            areBallotsSecret: areBallotsSecret,
            salter: salter,
        })
    }
    Commands.registerCreateCommand(
        createElection, 
        "election_create", 
        json => [
            crypto.randomUUID(), 
            json.type ?? "majority",
            List(json.options),
            json.areBallotsSecret ?? false,
            new DefaultSalter(),
        ],
        "elections",
    )

    Commands.registerDeleteCommand<Election>(
        noOpDelete<Election>,
        "election_delete",
        _ => Array(),
        "elections",
    )

    export function castVote(
        election: RecordOf<Election>,
        uuid: string = crypto.randomUUID(),
        selectionIds: List<string>, 
        actor: Participant,
    ): UpdateFnResult<Election> {
        if (election.status !== "open") {
            throw new Error(`election has already run: ${election.status}`)
        }
        if (!selectionIds.isSubset(election.options.map((o) => o.uuid))) {
            throw new Error(`${selectionIds} in vote not a subset of election options ${election.options}`)
        }
        const voter = (election.areBallotsSecret) ? {secretId: hash(actor.id + election.salter.getSalt())} : actor.id
        if (election.ballots.map((b) => b.voter).contains(voter)) {
            throw new Error(`${actor} has already voted`)
        }
        const ballot = {
            uuid: uuid,
            voter: voter,
            selectionIds: selectionIds,
        }
        return [election.update('ballots', (bl) => bl.push(ballot)), makeWorldUpdates()]
    }
    Commands.registerUpdateCommand(
        castVote,
        "election_castVote",
        json => [
            crypto.randomUUID(),
            List(json.selectionIds),
        ],
        "elections",
    )

    export function addOption(election: RecordOf<Election>, option: ElectionOption): UpdateFnResult<Election> {
        return [election.update('options', (ol) => ol.push(option)), makeWorldUpdates()]
    }
    Commands.registerUpdateCommand(
        addOption,
        "election_addOption",
        json => [
            json.option
        ],
        "elections"
    )

    export function runElection(election: RecordOf<Election>): UpdateFnResult<Election> {
        if (election.type === "majority") {
            const voteIds: List<string> = election.ballots.map(b => b.selectionIds.first()).filter(id => id !== undefined)
            const voteTotals = voteIds.countBy(i => i)
            const winnerId = voteTotals.reduce((best, v, k) => v > best.v ? {k: k, v: v} : best, {k: "reducebase", v: -1})
            const winner = election.options.find(o => o.uuid === winnerId.k)
            if (winner === undefined) {
                throw new Error(`failed to find majority election winner with id ${winnerId}`)
            }
            return [election.set('status', List([winner])), makeWorldUpdates()]
        }
        throw new Error(`${election.type} not implemented`)
    }
    Commands.registerUpdateCommand(
        runElection,
        "election_runElection",
        json => Array(),
        "elections"
    )
}
