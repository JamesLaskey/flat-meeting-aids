import { type RecordOf, List } from "immutable";
import { InMemAccess} from "../state/access";
import { BrowserPersistenceStore, InMemoryStore} from "../state/backup";
import { AccessObserver, BaseWorld, BroadcastObserver, LoggerObserver, StorageObserver, type Broadcast, type Logger, type WorldUpdates } from "../state/world";
import '../immutable/voting'
import { Commands } from "../state/commands";
import { createParticipant, type Participant } from "../immutable/participants";
import { Voting } from "../immutable/voting";
import Peer, { DataConnection } from "peerjs";

class PeerJsBroadcast implements Broadcast {
    async send(json: string): Promise<void> {
    }
}

class ConsoleLogger implements Logger {
    log(msg: string): void {
        console.log(msg)
    }
}

const serializers = List([
    Voting.serializer
])
class HostWorld extends BaseWorld {
    constructor() {
        const access = new InMemAccess()
        const broadcast = new PeerJsBroadcast()
        const storage = new BrowserPersistenceStore();
        const observers = [
            new AccessObserver(access),
            new LoggerObserver(new ConsoleLogger()),
            new StorageObserver(storage),
            new BroadcastObserver(broadcast),
        ]
        super(observers, serializers)
        this.broadcast = broadcast
        this.storage = storage
        this.access = access
    }
    access: InMemAccess
    storage: BrowserPersistenceStore
    broadcast: PeerJsBroadcast

    async setUp(): Promise<void> {
        this.state = await this.storage.restore(this.serializers)
    }

    applyUpdate(updates: RecordOf<WorldUpdates>): void {
        // TODO
    }
}

class ClientWorld extends BaseWorld {
    constructor() {
        const rejectAllAccess = new InMemAccess()
        rejectAllAccess.check = (p: Participant, requestFn: string): boolean => {
            console.log("Clients shouldn't be receiving traffic")
            return false
        }
        super([new AccessObserver(rejectAllAccess)], serializers)
    }

    async setUp() {
        this.state = await (new InMemoryStore()).restore(this.serializers)
    }
    
    applyUpdate(updates: RecordOf<WorldUpdates>): void {
    }

    onBroadcast(message: string) {
        const msg = JSON.parse(message)
        const status = msg["result"]
        if (status) {
            if (msg["command"] === "sync_state") {
                this.setStateFromJSONObject(msg["data"])
            }
            console.log(msg)
            return
        }
        const operation = msg["operation"]
        if (operation) {
            const container = this.state.get(msg["stateKey"])
            if (!container) {
                console.log(`key ${msg['stateKey']} not found in world state`)
                return
            }
            const id = msg["id"]
            if (!id) {
                console.log(`id field in operation response not set`)
                return
            }
            const obj = msg["obj"]
            if (!obj) {
                console.log(`obj field in operation response not set`)
                return
            }
            switch (operation) {
                case "update":
                    this.state = this.state.set(msg["stateKey"], container.set(id, obj))
                    break;
                case "delete":
                    this.state = this.state.set(msg["stateKey"], container.delete(id))
                    break;
                case "create":
                    this.state = this.state.set(msg["stateKey"], container.set(id, obj))
                    break;
                default:
                    console.log(`${operation} not recognized`)
                    break;
            }
        }
    }
}

async function runHost(): Promise<string> {
    var peer = new Peer();
    console.log(`Peer id is ${peer.id}`)
    const adminActor = createParticipant("admin")
    const world = new HostWorld()
    await world.setUp()
    world.access.check = (p: Participant, request: any) => {
        return true
    }
    peer.on('connection', function (conn) {
        conn.on("open", function () {
            conn.on("data", async function (data) {
                if (typeof data !== "string") {
                    console.log("received non JSON message to host")
                    return
                }
                try {
                    const result = await Commands.execute(world, adminActor, data)
                    conn.send(result)
                } catch (e) {
                    console.log(e)
                }
            })
        })
    })
    return peer.id
}

async function runClient(hostId: string): Promise<DataConnection> {
    var peer = new Peer();
    var world = new ClientWorld()
    await world.setUp()

    const conn = peer.connect(hostId)
    conn.on("data", async function (data) {
        if (typeof data !== "string") {
            console.log("received non JSON message to client")
            return
        }
        world.onBroadcast(data)
    })
    conn.on("open", function() {
        conn.send(JSON.stringify({
            command: 'sync_state',
        }))
    })
    return conn
}