import { Temporal } from '@js-temporal/polyfill';
import { List, Set, Record, type RecordOf } from 'immutable';
import { makeWorldUpdates, type TimeNotification, type UpdateFnResult, type WorldUpdates } from '../state/world';
import type { ParticipantId } from '../participants';

namespace Voting {
    type Voter = ParticipantId | {secretId: string}
    type ElectionOption = {
        uuid: string;
        displayName: string;
    }
    type Ballot = {
        uuid: string;
        voter: Voter;
        selectionIds: List<string>;
    }

    type ElectionStatus = "open" | "run"
    type RankedChoiceElection = {
        uuid: string;
        ballots: List<Ballot>;
        options: List<ElectionOption>;
        status: ElectionStatus;
    }
    const rankedChoiceElectionDefaults: RankedChoiceElection = {
        uuid: 'nouuidset',
        ballots: List(),
        options: List(),
        status: "open",
    }
    const rankedChoiceFactory: Record.Factory<RankedChoiceElection> = Record(rankedChoiceElectionDefaults)
}
