import { Set, List, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, noOpDelete, type StateContainerSerialization, type UpdateFnResult } from '../state/world';
import type { Participant, ParticipantId } from './participants';
import { hash } from 'es-toolkit/util/hash';
import { Commands } from '../state/commands';
import seedrandom from 'seedrandom';
import { tabulate, type Ranking } from 'rcv-engine';

export namespace Voting {
    const stateKey = "elections"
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
        candidateParticipantId?: string;
    }
    const electionOptionDefaults: ElectionOption = {uuid: 'nouuidset', displayName: ''}
    export const electionOptionFactory: Record.Factory<ElectionOption> = Record(electionOptionDefaults)
    type Ballot = {
        uuid: string;
        voter: Voter;
        selectionIds: List<string>;
    }
    const ballotDefaults: Ballot = {uuid: 'nouuidset', voter: '', selectionIds: List()}
    export const ballotFactory: Record.Factory<Ballot> = Record(ballotDefaults)

    export type ElectionType = "rcv" | "optIn" | "optOut" | "majority"
    type ElectionStatus = "open" | "inconclusive" | List<RecordOf<ElectionOption>>
    export type Election = {
        uuid: string;
        stateKey: string;
        topic: string;
        ballots: List<RecordOf<Ballot>>;
        options: List<RecordOf<ElectionOption>>;
        status: ElectionStatus;
        type: ElectionType;
        areBallotsSecret: boolean;
        salter: Salter;
    }
    const electionDefaults: Election = {
        uuid: 'nouuidset',
        stateKey: stateKey,
        topic: "",
        ballots: List(),
        options: List(),
        status: "open",
        areBallotsSecret: false,
        type: "majority",
        salter: new DefaultSalter(),
    }
    export const electionFactory: Record.Factory<Election> = Record(electionDefaults)

    export const serializer: StateContainerSerialization<Election> = {
        stateKey: stateKey,
        toRecord: function (obj: any): RecordOf<Election> {
            return electionFactory({
                ...obj,
                ballots: List((obj.ballots ?? []).map(ballotFactory)),
                options: List((obj.options ?? []).map(electionOptionFactory)),
                status: typeof obj.status === "string" ? obj.status : List(obj.status.map(electionOptionFactory))
            })
        }
    }

    export function createElection(
        uuid: string = crypto.randomUUID(), 
        type: ElectionType = "majority",
        topic: string = "",
        options: List<RecordOf<ElectionOption>>, 
        areBallotsSecret: boolean = false,
        salter: Salter = new DefaultSalter(),
    ): RecordOf<Election> {
        if (areBallotsSecret && (type === "optIn" || type === "optOut")) {
            throw new Error(`Ballots cannot be secret if election type is ${type}`)
        }
        return electionFactory({
            uuid: uuid,
            topic: topic,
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
            json.topic ?? "",
            List((json.options ?? []).map((o: any) => electionOptionFactory({uuid: crypto.randomUUID(), ...o}))),
            json.areBallotsSecret ?? false,
            new DefaultSalter(),
        ],
        stateKey,
    )

    Commands.registerDeleteCommand<Election>(
        noOpDelete<Election>,
        "election_delete",
        _ => Array(),
        stateKey,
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
        const voter = (election.areBallotsSecret) ? {secretId: hash(actor.uuid + election.salter.getSalt())} : actor.uuid
        if (election.ballots.map((b) => b.voter).contains(voter)) {
            throw new Error(`${actor} has already voted`)
        }
        const ballot = ballotFactory({
            uuid: uuid,
            voter: voter,
            selectionIds: selectionIds,
        })
        return [election.update('ballots', (bl) => bl.push(ballot)), makeWorldUpdates()]
    }
    Commands.registerUpdateCommand(
        castVote,
        "election_castVote",
        json => [
            crypto.randomUUID(),
            List(json.selectionIds),
        ],
        stateKey,
    )

    export function addOption(election: RecordOf<Election>, option: RecordOf<ElectionOption>): UpdateFnResult<Election> {
        return [election.update('options', (ol) => ol.push(option)), makeWorldUpdates()]
    }
    Commands.registerUpdateCommand(
        addOption,
        "election_addOption",
        json => [
            electionOptionFactory(json.option)
        ],
        stateKey 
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
        } else if (election.type === "optIn") {
            const participantIds = election.ballots.map(b => b.voter).filter(v => typeof v === "string")
            var rng = seedrandom(election.salter.getSalt())
            const selectedIndex = Math.floor(rng() * (participantIds.size + 1));
            const result = participantIds.get(selectedIndex)
            return [
                election.set('status', List([electionOptionFactory({
                    uuid: crypto.randomUUID(),
                    candidateParticipantId: result
                })])),
                makeWorldUpdates()
            ]
        } else if (election.type === "optOut") {
            const optOutIds = Set(election.ballots.map(b => b.voter).filter(v => typeof v === "string"))
            const remainingOptions = election.options.filter(o => !optOutIds.contains(o.candidateParticipantId ?? ''))
            var rng = seedrandom(election.salter.getSalt())
            const selectedIndex = Math.floor(rng() * (remainingOptions.size + 1));
            const result = remainingOptions.get(selectedIndex)
            if (!result) {
                return [election.set('status', 'inconclusive'), makeWorldUpdates()]
            }
            return [
                election.set('status', List([result])),
                makeWorldUpdates()
            ]
        } else if (election.type === "rcv") {
            const result = tabulate({
                schemaVersion: 1,
                candidates: election.options.map(o => {return {id: o.uuid, name: o.displayName}}).toArray(),
                ballots: election.ballots
                    .map(b => { return { 
                        id: b.uuid, 
                        rankings: b.selectionIds.map(
                            (i: string): Ranking => {return { type: 'candidate', id: i }}
                        ).toArray() 
                    } }).toArray(),
                options: {
                    method: 'irv',
                    seats: 1,
                    tieBreak: {
                        strategy: 'random',
                        seed: election.salter.getSalt() 
                    },
                    quotaMode: 'static',
                    writeInsAllowed: false
                }
            })
            return [
                election.set('status', List(result.winners.map(
                    w => electionOptionFactory({uuid: w.candidateId, displayName: w.candidateName})
                ))),
                makeWorldUpdates()
            ]
        }
        throw new Error(`${election.type} not implemented`)
    }
    Commands.registerUpdateCommand(
        runElection,
        "election_runElection",
        json => Array(),
        stateKey
    )
}
