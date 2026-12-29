import type { DataConnection } from "peerjs"
import { clientSend, ClientWorld, globalWorld, runClient, runHost } from "../src/platforms/web"
import { createRoot } from "react-dom/client"
import { StateRoot, type Updater } from "../src/platforms/webrender"
import type { Commands } from "../src/state/commands"

const reactRoot = createRoot(document.getElementById("root")!)

document.getElementById("host-button")?.addEventListener("click", async ev => {
    const id = await runHost()
    console.log(id)
})

var conn: DataConnection | undefined
document.getElementById("client-button")?.addEventListener("click", async ev => {
    const hostId = document.getElementById("host-peer-id")?.value
    if (!hostId) {
        console.log("no host id")
        return
    }
    console.log(`connecting to ${hostId}`)
    conn = await runClient(hostId);
    if (!conn) {
        return
    }
    const updater: Updater = {
        sendCommand: async function (payload: Commands.Payload): Promise<void> {
            return clientSend(conn!, payload)
        }
    };
    (globalWorld as ClientWorld).stateChangeListeners.push((s) => {
        reactRoot.render(<StateRoot state={s} updates={updater} />)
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

document.getElementById("clear-world")?.addEventListener("click", ev => {
    window.localStorage.clear()
})
