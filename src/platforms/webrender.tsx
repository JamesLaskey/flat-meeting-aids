import type { StateContainer } from "../state/world"
import { Voting } from "../immutable/voting"
import type { Commands } from "../state/commands"
import { useState } from "react"
import type { ParticipantId } from "../immutable/participants"

export interface Updater {
    sendCommand(payload: Commands.Payload): Promise<void>
    actingAs(): ParticipantId
}

function ElectionOptionList(props: {election: Voting.Election, updates: Updater}) {
    const [voted, setVoted] = useState(props.election.ballots.map(b => b.voter).contains(props.updates.actingAs()))
    return <ul>
        { props.election.options.map(o => {
            return <li key={o.uuid}>
                <p>{o.displayName}</p>
                {voted ? null :
                    <button onClick={async () => {
                        await props.updates.sendCommand({
                            command: "election_castVote",
                            actOnId: props.election.uuid,
                            args: JSON.stringify({
                                selectionIds: [o.uuid]
                            })
                        })
                        setVoted(true)
                    }}>
                        Vote
                    </button>
                }
            </li>
        })}
    </ul>
}

function ElectionList(props: {state: StateContainer<any>, updates: Updater}) {
    const elections = (props.state as StateContainer<Voting.Election>)
    return <div>
        <h2>Elections</h2>
        <button onClick={async () => {
            await props.updates.sendCommand({
                command: "election_create",
                actOnId: "",
                args: JSON.stringify({
                    topic: "Topic asdf",
                    options: [{displayName: "option1"}, {displayName: "option2"}]
                })
            })
        }}>
            Start New Election
        </button>
        <div>
            { elections.valueSeq().sortBy(v => v.uuid).map(v => {
                return <div key={v.uuid}>
                    <h4>{v.topic}</h4>
                    <ElectionOptionList election={v} updates={props.updates} />
                </div>
            })}
        </div>
    </div>
}

export function StateRoot(props: {state: Immutable.Map<string, StateContainer<any>>, updates: Updater}) {
    return <div key="stateRoot">
        { props.state.map((v, k) => {
            if (k === Voting.serializer.stateKey) {
                return <ElectionList key={k} state={v} updates={props.updates}/>
            }
        }).toArray() }
    </div>
}