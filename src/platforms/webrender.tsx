import type { StateContainer } from "../state/world"
import { Voting } from "../immutable/voting"
import type { Commands } from "../state/commands"
import { useId, useState } from "react"
import { participantSerializer, type Participant, type ParticipantId } from "../immutable/participants"
import Immutable, { isImmutable, List, Map } from "immutable"

export interface Updater {
    sendCommand(payload: Commands.Payload): Promise<void>
    id: ParticipantId
}

function ElectionOptionList(props: {election: Voting.Election, updates: Updater}) {
    const [voted, setVoted] = useState(props.election.ballots.map(b => b.voter).contains(props.updates.id))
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

function ElectionOutcome(props: {election: Voting.Election, updates: Updater}) {
    const result = props.election.status
    if (result === "open") {
        return <div>Election running
            <button onClick={async () => await props.updates.sendCommand({
                command: "election_runElection",
                actOnId: props.election.uuid,
                args: "{}"
            })}>Close and Tally Votes</button>
        </div>
    }
    if (result === "inconclusive") {
        return <div>Election was inconclusive</div>
    }
    return <div>
        <div>
            Selected options
        </div>
        <ul>
            {result.map(o => <li key={o.uuid}>{o.displayName}</li>)}
        </ul>
    </div>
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
                    <ElectionOutcome election={v} updates={props.updates}/>
                    <ElectionOptionList election={v} updates={props.updates} />
                </div>
            })}
        </div>
    </div>
}

function ParticipantInfo(props: {p: Participant}) {
    return <div>
        <h3>{props.p.displayName}</h3>
    </div>
}

function ParticipantListItem(props: {p: Participant, onClick?: React.MouseEventHandler<HTMLButtonElement>}) {
    return <li>
        <ParticipantInfo p={props.p} />
        {props.onClick === undefined ? null : <button onClick={props.onClick}>Claim</button>}
    </li>
}
function ParticipantList(props: {state: StateContainer<Participant>, updates: Updater}) {
    const [active, setActive] = useState(props.state.get(props.updates.id))
    const newParticipantNameId = useId()

    let activeInfo = null
    if (active !== undefined) {
        activeInfo = <ParticipantInfo p={active} />
    }
    const list = props.state.map((v, k) => {
        if (k === active?.uuid) {
            return <ParticipantListItem p={v} key={k} />
        }
        return <ParticipantListItem p={v} key={k} onClick={async () => {
            // TODO figure out how to handle error and the claim never goes through
            await props.updates.sendCommand({
                command: "participant_claim",
                actOnId: k,
                args: "{}"
            })
            props.updates.id = k
            setActive(props.state.get(k))
        }} />
    }).valueSeq().toArray()
    const result =  <div id="participant-list">
        {activeInfo}
        <ul>
            {list}
        </ul>
        <label>
            Name: 
            <input type="text" id={newParticipantNameId} />
        </label>
        <button onClick={ async () => {
            const newName = (document.getElementById(newParticipantNameId)! as HTMLInputElement).value
            await props.updates.sendCommand({
                command: "participant_create",
                actOnId: "",
                args: JSON.stringify({name: newName})
            })
        }}>New Participant</button>
    </div>

    return result
}

export function StateRoot(props: {state: Immutable.Map<string, StateContainer<any>>, updates: Updater}) {
    return <div key="stateRoot">
        { props.state.map((v, k) => {
            if (k === participantSerializer.stateKey) {
                return <ParticipantList key={k} state={v as StateContainer<Participant>} updates={props.updates}/>
            }
            if (k === Voting.serializer.stateKey) {
                return <ElectionList key={k} state={v} updates={props.updates}/>
            }
            return null
        }).toList() }
    </div>
}