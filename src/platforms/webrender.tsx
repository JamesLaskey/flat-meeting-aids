import type { StateContainer } from "../state/world"
import { Voting } from "../immutable/voting"
import type { Commands } from "../state/commands"
import { useId, useState } from "react"
import type { ParticipantId } from "../immutable/participants"
import { List } from "immutable"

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

function CreateElection(props: {updates: Updater}) {
    const topicId = useId()
    const optionInputId = useId()
    const optionsListId = useId()

    const [options, setOptions] = useState(List<string>())

    async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
        e.preventDefault()

        const form = e.target
        const formData = new FormData(form)

        await props.updates.sendCommand({
            command: "election_create",
            actOnId: "",
            args: JSON.stringify({
                topic: formData.get("topic"),
                options: options.map(o => { return {displayName: o} })
            })
        })
    }

    function handleAddOptionClick(e: React.MouseEvent<HTMLButtonElement>) {
        e.preventDefault()
        const input = document.getElementById(optionInputId) as HTMLInputElement
        const newOption = input.value
        if (options.find(o => o === newOption)) {
            return
        }
        setOptions(options.push(newOption))
    }

    return <form method="post" onSubmit={handleSubmit}>
        <label>Topic
            <input id={topicId} name="topic" type="text" required />
        </label>
        <label>Options
            <ul id={optionsListId}>
                {options.map(o => <li key={o}>{o}</li>)}
            </ul>
            <input id={optionInputId} type="text" />
            <button type="button" onClick={handleAddOptionClick}>Add Option</button>
        </label>
        <button type="submit">
            Start New Election
        </button>
    </form>
}

function ElectionList(props: {state: StateContainer<any>, updates: Updater}) {
    const elections = (props.state as StateContainer<Voting.Election>)
    return <div>
        <h2>Elections</h2>
        <CreateElection updates={props.updates} />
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