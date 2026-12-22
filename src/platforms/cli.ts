import { type RecordOf, List, Map } from "immutable";
import { InMemAccess, type AccessSystem } from "../state/access";
import { FileStorage, InMemoryStore, type PersistenceStore } from "../state/backup";
import { AccessObserver, BroadcastObserver, LoggerObserver, StorageObserver, type Broadcast, type Logger, type StateContainer, type World, type WorldUpdateObserver, type WorldUpdates } from "../state/world";
import '../immutable/voting'
import { $ } from "bun";
import { Commands } from "../state/commands";
import { createParticipant, type Participant } from "../immutable/participants";
import { parseArgs } from "util";
import { Voting } from "../immutable/voting";

class TermBroadcast implements Broadcast {
    async send(json: string): Promise<void> {
        if (process.send === undefined) {
            throw new Error("process.send is undefined")
        }
        console.log(`broadcast sending back ${json}`)
        process.send(json)
    }
}

class TerminalLogger implements Logger {
    log(msg: string): void {
        console.log(msg)
    }
}

const defaultPersistenceFile = "src/platforms/filebackup.json"
class HostCliWorld implements World {
    constructor() {
        this.broadcast = new TermBroadcast()
        this.observers = [
            new AccessObserver(this.access),
            new LoggerObserver(this.logger),
            new StorageObserver(this.storage),
            new BroadcastObserver(this.broadcast),
        ]
    }
    state: Map<string, StateContainer<any>> = Map()
    storage: PersistenceStore = new FileStorage(defaultPersistenceFile);
    access: AccessSystem = new InMemAccess();
    broadcast: TermBroadcast;
    logger: TerminalLogger = new TerminalLogger;
    observers: WorldUpdateObserver[];

    serializers = List([Voting.serializer])
    async setUp(): Promise<void> {
        this.state = await this.storage.restore(this.serializers)
    }

    applyUpdate(updates: RecordOf<WorldUpdates>): void {
        for (const t of updates.startTimers) {
            $`sleep ${t.duration.total("seconds")}; echo ${t.result}`
        }
    }
}

class ClientCliWorld implements World {
    constructor() {
        const rejectAllAccess = new InMemAccess()
        rejectAllAccess.check = (p: Participant, requestFn: string): boolean => {
            console.log("Clients shouldn't be receiving traffic")
            return false
        }
        this.observers = [
            new AccessObserver(rejectAllAccess),
        ]
    }
    state: Map<string, StateContainer<any>> = Map()
    serializers = List([Voting.serializer])
    async setUp() {
        this.state = await (new InMemoryStore()).restore(this.serializers)
    }
    observers: WorldUpdateObserver[];
    applyUpdate(updates: RecordOf<WorldUpdates>): void {
        throw new Error("Method not implemented.");
    }

    syncState(stateJSON: any) {
        var state = Map<string, StateContainer<any>>().asMutable()
        for (const serializer of this.serializers) {
            const stateEntries = stateJSON[serializer.stateKey] ?? {}
            var stateElement = Map<string, RecordOf<any>>().asMutable()
            for (const key in stateEntries) {
                const element = stateEntries[key];
                stateElement = stateElement.set(key, serializer.toRecord(element))
            }
            state = state.set(serializer.stateKey, stateElement)
        }
        this.state = state.asImmutable()
    }
}

const { values, positionals } = parseArgs({
  args: Bun.argv,
  options: {
    runAs: {
      type: "string",
      default: "client",
    },
  },
  strict: true,
  allowPositionals: true,
});

async function main() {
    const adminActor = createParticipant("admin")
    const prompt = "> ";
    if (values.runAs === "client") {
        var world = new ClientCliWorld()
        await world.setUp()
        
        const childProc = Bun.spawn(["bun", positionals[1]!, "--runAs", "host"], {
            ipc(message, childProc) {
                const msg = JSON.parse(message)
                const status = msg["result"]
                if (status) {
                    if (msg["command"] === "sync_state") {
                        world.syncState(msg["data"])
                    }
                    console.log(msg)
                    process.stdout.write(prompt);
                    return
                }
                const operation = msg["operation"]
                if (operation) {
                    const container = world.state.get(msg["stateKey"])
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
                            world.state = world.state.set(msg["stateKey"], container.set(id, obj))
                            break;
                        case "delete":
                            world.state = world.state.set(msg["stateKey"], container.delete(id))
                            break;
                        case "create":
                            world.state = world.state.set(msg["stateKey"], container.set(id, obj))
                            break;
                        default:
                            console.log(`${operation} not recognized`)
                            break;
                    }
                }
            }
        })

        childProc.send(JSON.stringify({
            command: 'sync_state',
        }))

        process.stdout.write(prompt);

        for await (const line of console) {
            const input = line.trim();

            if (input === "exit" || input === "quit") {
                childProc.kill()
                break;
            }
            if (input === "display") {
                console.log(world.state.toJS())
                process.stdout.write(prompt);
                continue;
            }
            const splitStr = input.split(' ', 3)
            if (splitStr.length !== 3) {
                process.stdout.write("Must be exactly of form 'command' 'actOnId' 'argsJSON'");
                continue;
            }

            const payload: Commands.Payload = {
                command: splitStr[0]!,
                actOnId: splitStr[1]!,
                args: splitStr[2]!,
            }
            childProc.send(JSON.stringify(payload))

            process.stdout.write(prompt);
        }
    } else {
        const world = new HostCliWorld()
        await world.setUp()
        world.access.check = (p: Participant, request: any) => {
            return true
        }
        process.on("message", async message => {
            if (typeof message !== "string") {
                console.log("received non JSON message to host")
                return
            }
            try {
                const payload: Commands.Payload = JSON.parse(message)
                const result = await Commands.execute(world, adminActor, payload)
                process.send(result)
            } catch (e) {
                console.log(e)
            }
        })
    }
}
main()