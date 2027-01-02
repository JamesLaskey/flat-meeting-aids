import { type RecordOf, List } from "immutable";
import { InMemAccess} from "../state/access";
import { BrowserPersistenceStore, InMemoryStore} from "../state/backup";
import { AccessObserver, BaseWorld, BroadcastObserver, LoggerObserver, StorageObserver, type Broadcast, type Logger, type WorldUpdates } from "../state/world";
import '../data/voting'
import { Commands } from "../state/commands";
import { participantSerializer, type Participant } from "../data/participants";
import { Voting } from "../data/voting";
import "../data/participantcommands"
import Peer, { DataConnection } from "peerjs";

class PeerJsBroadcast implements Broadcast {
    conns: DataConnection[] = []

    addConn(conn: DataConnection) {
        this.conns.push(conn)
    }
    
    async send(json: string): Promise<void> {
        this.conns.forEach(conn => {
            console.log("broadcasting")
            conn.send(json)
        });
    }
}

class ConsoleLogger implements Logger {
    log(msg: string): void {
        console.log(msg)
    }
}

export var globalWorld: BaseWorld | undefined
const serializers = List([
    participantSerializer,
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

    onConnection(conn: DataConnection) {
        this.broadcast.addConn(conn)
    }

    applyUpdate(updates: RecordOf<WorldUpdates>): void {
        // TODO
    }
}

export class ClientWorld extends BaseWorld {
    stateChangeListeners: Array<(state: typeof this.state) => void> = []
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

    onStateUpdate() {
        for (const listener of this.stateChangeListeners) {
            listener(this.state)
        }
    }

    onBroadcast(msg: any) {
        const status = msg.result
        if (status) {
            if (msg.command === "sync_state") {
                this.setStateFromJSONObject(msg.data)
                this.onStateUpdate()
            }
            console.log(msg)
            return
        }
        const operation = msg.operation
        if (operation) {
            const container = this.state.get(msg.stateKey)
            if (!container) {
                console.log(`key ${msg.stateKey} not found in world state`)
                return
            }
            const id = msg.id
            if (!id) {
                console.log(`id field in operation response not set`)
                return
            }
            const obj = msg.obj
            if (!obj) {
                console.log(`obj field in operation response not set`)
                return
            }
            const record = this.serializers.find(s => s.stateKey === msg.stateKey)?.toRecord(obj)
            if (!record) {
                console.log(`could not be converted to record, from statekey ${msg.stateKey}`)
                return
            }
            switch (operation) {
                case "update":
                    this.state = this.state.set(msg.stateKey, container.set(id, record))
                    break;
                case "delete":
                    this.state = this.state.set(msg.stateKey, container.delete(id))
                    break;
                case "create":
                    this.state = this.state.set(msg.stateKey, container.set(id, record))
                    break;
                default:
                    console.log(`${operation} not recognized`)
                    break;
            }
            this.onStateUpdate()
        }
    }
}

export async function runHost(): Promise<string> {
    var peer = new Peer()
    const world = new HostWorld()
    await world.setUp()
    globalWorld = world
    world.access.check = (p: Participant, request: any) => {
        return true
    }
    const idPromise: Promise<string> = new Promise((resolve, reject) => {
        peer.on('open', id => {
            resolve(id)
        })
    })
    const id = await idPromise

    const authenticator = new Commands.Authenticator()
    peer.on('connection', (conn) => {
        console.log('incoming connection')
        console.log(conn)
        world.onConnection(conn)
        conn.on('error', (e) => console.log(e))
        conn.on("data", async (data) => {
            try {
                console.log(`Received ${data} from client`)
                const result = await Commands.onData(world, authenticator, conn.connectionId, data as Commands.Payload)
                conn.send(result)
            } catch (e) {
                console.log(e)
            }
        })
        conn.on("close", () => {
            authenticator.unclaimParticipant(conn.connectionId)
        })
    })
    
    console.log(`Peer id is ${id}`)
    return id
}

export async function runClient(hostId: string): Promise<DataConnection> {
    var peer = new Peer();
    const onOpen: Promise<string> = new Promise((resolve, reject) => {
        peer.on('open', id => {
            resolve(id)
        })
    })
    const id = await onOpen
    var world = new ClientWorld()
    await world.setUp()
    globalWorld = world

    const conn = peer.connect(hostId)
    conn.on("data", async (data) => {
        if (typeof data !== "string") {
            console.log("received non JSON message to client")
            return
        }
        const parsed = JSON.parse(data)
        world.onBroadcast(parsed)
        console.log(`received from host: ${data}`)
    })
    
    conn.on('error', (e) => console.log(`client: ${e}`))
   
    const syncRequested: Promise<void> = new Promise((resolve, reject) => {
        conn.on('open', () => {
            conn.send({
                command: 'sync_state',
            })
            resolve(undefined)
        })
    })
    await syncRequested
    console.log("sync request sent")
    return conn
}

export async function clientSend(conn: DataConnection, payload: {command: string, actOnId: string, args: string}): Promise<void> {
    return conn.send(payload)
}