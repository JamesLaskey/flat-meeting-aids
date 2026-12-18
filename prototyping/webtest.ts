import type { DataConnection } from "peerjs"
import { clientSend, globalWorld, runClient, runHost } from "../src/platforms/web"

console.log("script started")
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
    conn = await runClient(hostId) 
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

document.getElementById("display-world")?.addEventListener("click", ev => {
    const list = document.getElementById("state-display-list") as HTMLUListElement
    console.log(list)
    list.replaceChildren()
    if (!globalWorld) {
        console.log("no world exists yet")
        return
    }
    globalWorld.state.map((c, k) => {
        const li: HTMLLIElement = document.createElement('li')
        li.textContent = `${k}: ${c.keySeq().toArray()}`
        return li
    }).valueSeq().forEach(li => {
        list.appendChild(li)
    })
})