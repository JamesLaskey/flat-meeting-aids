import type { DataConnection } from "peerjs"
import { clientSend, ClientWorld, globalWorld, runClient, runHost } from "../src/platforms/web"
import { createRoot } from "react-dom/client"
import type { StateContainer } from "../src/state/world"
import { Voting } from "../src/immutable/voting"

const reactRoot = createRoot(document.getElementById("root")!)

document.getElementById("host-button")?.addEventListener("click", async ev => {
    const id = await runHost()
    console.log(id)
})

function ElectionList(props: {state: StateContainer<any>}) {
    const elections = (props.state as StateContainer<Voting.Election>)
    return <div>
        <h2>Elections</h2>
        <ul>
            { elections.valueSeq().sortBy(v => v.uuid).map(v => {
                return <li key={v.uuid}>{v.uuid}</li>
            })}
        </ul>
    </div>
}

function StateRoot(props: {state: Immutable.Map<string, StateContainer<any>>}) {
    return <div key="stateRoot">
        { props.state.map((v, k) => {
            if (k === Voting.serializer.stateKey) {
                return <ElectionList key={k} state={v} />
            }
        }).toArray() }
    </div>
}

var conn: DataConnection | undefined
document.getElementById("client-button")?.addEventListener("click", async ev => {
    const hostId = document.getElementById("host-peer-id")?.value
    if (!hostId) {
        console.log("no host id")
        return
    }
    console.log(`connecting to ${hostId}`)
    conn = await runClient(hostId);
    (globalWorld as ClientWorld).stateChangeListeners.push((s) => {
        reactRoot.render(<StateRoot state={s} />)
    })
})

document.getElementById("client-action")?.addEventListener("click", async ev => {
    if (!conn) {
        console.log("conn is undefined")
        return
    }
    console.log(conn)
    await clientSend(conn, {
        command: "election_create",
        actOnId: "",
        args: "{}",
    })
})
